import Peer, { type DataConnection } from 'peerjs';
import {
  RelayClientChannel,
  RelayHostChannel,
  type PeerLink,
} from '../../network/mqttRelay';
import { PEER_CONFIG, generateRoomCode, normalizeRoomCode } from '../../network/roomCode';
import type { ConnectionStatus } from '../../types/game';
import { chooseMonopolyBotAction } from './botAi';
import {
  DEFAULT_MONOPOLY_SETTINGS,
  addMonopolyBot,
  addMonopolyPlayer,
  buildHouse,
  buyCurrentProperty,
  cancelTrade,
  createWaitingMonopolyState,
  declareBankruptcy,
  declineCurrentProperty,
  declineTakeover,
  drawPendingCard,
  endTurn,
  mortgageProperty,
  passAuction,
  payJailFine,
  payPendingDebt,
  placeAuctionBid,
  proposeTrade,
  removeMonopolyPlayer,
  respondToTrade,
  rollDice,
  sanitizeMonopolyState,
  selectFestivalTile,
  sellHouse,
  skipFestival,
  skipUpgradeProperty,
  startMonopolyGame,
  takeoverCurrentProperty,
  unmortgageProperty,
  updateMonopolySettings,
  upgradeCurrentProperty,
  useJailFreeCard,
} from './rules';
import { BOARD_TILES } from './boardData';
import type {
  MonopolyClientMessage,
  MonopolyEmoteEvent,
  MonopolyHostMessage,
  MonopolyHostState,
  MonopolySanitizedState,
  MonopolySettings,
  TradeOffer,
} from './types';

const MNP_PEER_PREFIX = 'mnp-p2p-';
const HOST_REBIND_DELAYS_MS = [1500, 2500, 4000, 6000, 8000, 10000, 12000] as const;
const HOST_VERIFY_TIMEOUT_MS = 3500;
const RELAY_SWEEP_INTERVAL_MS = 10000;
const RELAY_PEER_TIMEOUT_MS = 18000;

const DIRECT_P2P_FALLBACK_MS = 4500;
const RELAY_JOIN_TIMEOUT_MS = 12000;
const HEARTBEAT_INTERVAL_MS = 5000;
const STALE_TIMEOUT_MS = 13000;
const WAKE_VERIFY_TIMEOUT_MS = 4000;
const RECONNECT_DELAYS_MS = [1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 12000] as const;

export function generateMonopolyRoomCode(): string {
  return generateRoomCode();
}

export function normalizeMonopolyRoomCode(raw: string): string {
  return normalizeRoomCode(raw);
}

export function monopolyRoomCodeToPeerId(roomCode: string): string {
  return `${MNP_PEER_PREFIX}${normalizeMonopolyRoomCode(roomCode)}`;
}

export function buildMonopolyShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'monopoly');
  url.searchParams.set('room', roomCode);
  return url.toString();
}

interface PeerEntry {
  link: PeerLink;
  playerId: string | null;
  lastSeenAt: number;
}

interface HostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: MonopolySanitizedState) => void;
  onEmote?: (event: MonopolyEmoteEvent) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: MonopolyHostState) => void;
}

interface ClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onAssignedPlayerId: (playerId: string) => void;
  onStateChange: (state: MonopolySanitizedState) => void;
  onEmote?: (event: MonopolyEmoteEvent) => void;
  onActionError: (message: string) => void;
  onHostClosed: (reason: string, canRetry?: boolean) => void;
}

function wrapDataConnection(conn: DataConnection): PeerLink {
  return {
    id: `p2p:${conn.peer}`,
    isRelay: false,
    get open() {
      return conn.open;
    },
    send(msg: unknown) {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // abaikan
        }
        return;
      }
      conn.once('open', () => {
        try {
          conn.send(msg);
        } catch {
          // abaikan
        }
      });
    },
    close() {
      try {
        conn.close();
      } catch {
        // abaikan
      }
    },
  };
}

export class MonopolyPeerHost {
  private callbacks: HostCallbacks;
  private state: MonopolyHostState | null = null;
  private hostPlayerId = '';
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private botEmoteTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;
  private isOfflineMode = false;
  private destroyed = false;
  private rebindAttempt = 0;
  private roomActivated = false;
  private lastScheduledRollSeq = 0;

  constructor(callbacks: HostCallbacks) {
    this.callbacks = callbacks;
  }

  public startSoloBotMatch(
    hostPlayerId: string,
    hostName: string,
    botCount = 1,
    settings?: Partial<MonopolySettings>,
  ): void {
    this.destroy(false);
    this.destroyed = false;
    this.isOfflineMode = true;
    this.hostPlayerId = hostPlayerId;
    this.lastScheduledRollSeq = 0;

    let current = createWaitingMonopolyState('MODE-BOT', hostPlayerId, hostName, settings);
    const totalBots = Math.max(1, Math.min(5, botCount));
    for (let i = 0; i < totalBots; i++) {
      current = addMonopolyBot(current).state;
    }

    this.state = current;
    this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
    this.broadcastState();
  }

  public startP2P(
    hostPlayerId: string,
    hostName: string,
    settings?: Partial<MonopolySettings>,
  ): void {
    this.destroy(false);
    this.destroyed = false;
    this.isOfflineMode = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.lastScheduledRollSeq = 0;
    this.callbacks.onStatusChange('connecting', 'Membuat room Monopoli...');

    const roomCode = generateMonopolyRoomCode();
    this.state = createWaitingMonopolyState(roomCode, hostPlayerId, hostName, settings);

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: MonopolyHostState): void {
    this.destroy(false);
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.lastScheduledRollSeq = savedState.lastActionSeq;

    const hasHumanClients = savedState.players.some((p) => !p.isHost && !p.isBot);
    this.isOfflineMode =
      savedState.roomCode === 'MODE-BOT' ||
      (!hasHumanClients && savedState.phase !== 'waiting');

    this.state = {
      ...savedState,
      pendingCardDeck: savedState.pendingCardDeck ?? null,
      pendingCardDiceTotal: savedState.pendingCardDiceTotal ?? 7,
      festivalTileIndex: savedState.festivalTileIndex ?? null,
      festivalMultiplier: savedState.festivalMultiplier ?? 1,
      winReason: savedState.winReason ?? null,
      settings: { ...DEFAULT_MONOPOLY_SETTINGS, ...savedState.settings },
      players: savedState.players.map((p) => ({
        ...p,
        connected: this.isOfflineMode || p.isHost || p.isBot ? true : false,
      })),
    };

    if (this.isOfflineMode) {
      this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
      this.broadcastState();
      return;
    }

    this.callbacks.onStateChange(sanitizeMonopolyState(this.state, this.hostPlayerId));
    this.scheduleBotStep();
    this.attachLifecycleListeners();
    this.startRelayChannel(savedState.roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(false);
  }

  public reconnectHostNow(): void {
    if (this.destroyed || !this.state || this.isOfflineMode) return;
    this.rebindAttempt = 0;
    this.clearRebindTimers();
    this.relay?.ensureConnected();
    this.bindPeerForExistingState(false);
  }

  private activateRoomIfNeeded(roomCode: string): void {
    if (this.destroyed || !this.state) return;
    this.callbacks.onStatusChange('connected', `Room ${roomCode} aktif`);
    if (!this.roomActivated) {
      this.roomActivated = true;
      this.broadcastState();
    }
  }

  private startRelayChannel(roomCode: string): void {
    if (this.relay) {
      this.relay.close();
      this.relay = null;
    }
    this.relay = new RelayHostChannel('monopoly', roomCode, {
      onReady: () => this.activateRoomIfNeeded(roomCode),
      onMessage: (link, raw) => {
        if (this.destroyed || !this.state || !raw || typeof raw !== 'object') return;
        let entry = this.peers.get(link.id);
        if (!entry) {
          entry = { link, playerId: null, lastSeenAt: Date.now() };
          this.peers.set(link.id, entry);
        }
        entry.link = link;
        entry.lastSeenAt = Date.now();
        this.handleClientMessage(entry, raw as MonopolyClientMessage);
      },
    });
  }

  private startRelaySweep(): void {
    if (this.relaySweepTimer) clearInterval(this.relaySweepTimer);
    this.relaySweepTimer = setInterval(() => {
      if (this.destroyed || !this.state || this.isOfflineMode) return;
      const now = Date.now();
      for (const [linkId, entry] of this.peers.entries()) {
        if (entry.link.isRelay && now - entry.lastSeenAt > RELAY_PEER_TIMEOUT_MS) {
          this.handlePeerDisconnect(linkId);
        }
      }
    }, RELAY_SWEEP_INTERVAL_MS);
  }

  private bindPeerForExistingState(isInitialBind: boolean): void {
    if (this.destroyed || !this.state || this.isOfflineMode) return;
    const roomCode = this.state.roomCode;

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // abaikan
      }
      this.peer = null;
    }

    const peer = new Peer(monopolyRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) {
        peer.destroy();
        return;
      }
      this.rebindAttempt = 0;
      this.activateRoomIfNeeded(roomCode);
    });

    peer.on('connection', (connection) => {
      this.attachConnection(connection);
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.isOfflineMode) return;
      this.scheduleHostRebind(isInitialBind, 'Koneksi Host terputus.');
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.isOfflineMode) return;
      const peerErr = err as { type?: string };
      if (peerErr?.type === 'unavailable-id') {
        if (this.relay?.isReady()) {
          this.activateRoomIfNeeded(roomCode);
          return;
        }
        this.callbacks.onStatusChange('connecting', 'Menghubungkan relay room...');
        return;
      }
      if (this.relay?.isReady()) {
        this.activateRoomIfNeeded(roomCode);
        return;
      }
      this.scheduleHostRebind(isInitialBind, 'Server signaling PeerJS terputus.');
    });
  }

  private scheduleHostRebind(isInitialBind: boolean, reason: string): void {
    if (this.destroyed || this.isOfflineMode) return;
    if (this.rebindTimer) return;

    const delay =
      HOST_REBIND_DELAYS_MS[Math.min(this.rebindAttempt, HOST_REBIND_DELAYS_MS.length - 1)];
    this.rebindAttempt += 1;
    if (!this.relay?.isReady()) {
      this.callbacks.onStatusChange(
        'connecting',
        `${reason} Menyambung ulang (${this.rebindAttempt})...`,
      );
    }

    this.rebindTimer = setTimeout(() => {
      this.rebindTimer = null;
      this.bindPeerForExistingState(isInitialBind);
    }, delay);
  }

  private verifyOrRebindPeer(): void {
    if (this.destroyed || !this.state || this.isOfflineMode) return;
    this.relay?.ensureConnected();

    if (!this.peer || this.peer.destroyed || this.peer.disconnected) {
      this.bindPeerForExistingState(false);
      return;
    }

    if (this.verifyTimer) clearTimeout(this.verifyTimer);
    this.verifyTimer = setTimeout(() => {
      this.verifyTimer = null;
      if (this.destroyed || this.isOfflineMode) return;
      if (!this.peer || this.peer.destroyed || this.peer.disconnected) {
        this.bindPeerForExistingState(false);
      }
    }, HOST_VERIFY_TIMEOUT_MS);
  }

  private handleLifecycleResume = (): void => {
    if (this.destroyed || !this.state || this.isOfflineMode) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    this.verifyOrRebindPeer();
  };

  private attachLifecycleListeners(): void {
    if (this.lifecycleAttached) return;
    this.lifecycleAttached = true;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleLifecycleResume);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleLifecycleResume);
      window.addEventListener('focus', this.handleLifecycleResume);
      window.addEventListener('pageshow', this.handleLifecycleResume);
    }
  }

  private detachLifecycleListeners(): void {
    if (!this.lifecycleAttached) return;
    this.lifecycleAttached = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleLifecycleResume);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleLifecycleResume);
      window.removeEventListener('focus', this.handleLifecycleResume);
      window.removeEventListener('pageshow', this.handleLifecycleResume);
    }
  }

  private attachConnection(connection: DataConnection): void {
    const link = wrapDataConnection(connection);
    const entry: PeerEntry = { link, playerId: null, lastSeenAt: Date.now() };
    this.peers.set(link.id, entry);

    connection.on('data', (raw) => {
      if (!this.state || !raw || typeof raw !== 'object') return;
      entry.lastSeenAt = Date.now();
      this.handleClientMessage(entry, raw as MonopolyClientMessage);
    });

    connection.on('close', () => this.handlePeerDisconnect(link.id));
    connection.on('error', () => this.handlePeerDisconnect(link.id));
  }

  private handlePeerDisconnect(linkId: string): void {
    const entry = this.peers.get(linkId);
    if (!entry) return;
    this.peers.delete(linkId);
    entry.link.close();

    if (entry.playerId && this.state) {
      const stillConnected = Array.from(this.peers.values()).some(
        (p) => p.playerId === entry.playerId && p.link.open,
      );
      if (!stillConnected) {
        this.state = removeMonopolyPlayer(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: MonopolyHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: MonopolyClientMessage): void {
    if (!this.state) return;

    if (msg.type === 'PING') {
      this.sendToEntry(entry, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const playerId =
        msg.playerId.trim() ||
        `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const name = msg.name.trim();
      const result = addMonopolyPlayer(this.state, playerId, name, false);
      if (result.error) {
        this.sendToEntry(entry, { type: 'JOIN_REJECTED', reason: result.error });
        setTimeout(() => entry.link.close(), 150);
        return;
      }

      for (const [oldId, oldEntry] of this.peers.entries()) {
        if (oldId !== entry.link.id && oldEntry.playerId === playerId) {
          this.peers.delete(oldId);
          oldEntry.link.close();
        }
      }

      entry.playerId = playerId;
      this.state = result.state;
      this.sendToEntry(entry, {
        type: 'JOIN_ACCEPTED',
        assignedPlayerId: playerId,
        state: sanitizeMonopolyState(this.state, playerId),
      });
      this.broadcastState();
      return;
    }

    const playerId = entry.playerId;
    if (!playerId) {
      this.sendToEntry(entry, {
        type: 'ACTION_ERROR',
        message: 'Belum terdaftar di room.',
      });
      return;
    }

    if (msg.type === 'LEAVE_ROOM') {
      this.handlePeerDisconnect(entry.link.id);
      return;
    }

    switch (msg.type) {
      case 'ROLL_DICE':
        this.applyResult(rollDice(this.state, playerId), entry);
        break;
      case 'DRAW_CARD':
        this.applyResult(drawPendingCard(this.state, playerId), entry);
        break;
      case 'BUY_PROPERTY':
        this.applyResult(buyCurrentProperty(this.state, playerId, msg.buildLevel ?? 0), entry);
        break;
      case 'DECLINE_PROPERTY':
        this.applyResult(declineCurrentProperty(this.state, playerId), entry);
        break;
      case 'UPGRADE_PROPERTY':
        this.applyResult(upgradeCurrentProperty(this.state, playerId, msg.targetLevel), entry);
        break;
      case 'SKIP_UPGRADE':
        this.applyResult(skipUpgradeProperty(this.state, playerId), entry);
        break;
      case 'TAKEOVER_PROPERTY':
        this.applyResult(takeoverCurrentProperty(this.state, playerId), entry);
        break;
      case 'DECLINE_TAKEOVER':
        this.applyResult(declineTakeover(this.state, playerId), entry);
        break;
      case 'SELECT_FESTIVAL':
        this.applyResult(selectFestivalTile(this.state, playerId, msg.tileIndex), entry);
        break;
      case 'SKIP_FESTIVAL':
        this.applyResult(skipFestival(this.state, playerId), entry);
        break;
      case 'PAY_JAIL_FINE':
        this.applyResult(payJailFine(this.state, playerId), entry);
        break;
      case 'USE_JAIL_CARD':
        this.applyResult(useJailFreeCard(this.state, playerId), entry);
        break;
      case 'BUILD_HOUSE':
        this.applyResult(buildHouse(this.state, playerId, msg.tileIndex), entry);
        break;
      case 'SELL_HOUSE':
        this.applyResult(sellHouse(this.state, playerId, msg.tileIndex), entry);
        break;
      case 'MORTGAGE_PROPERTY':
        this.applyResult(mortgageProperty(this.state, playerId, msg.tileIndex), entry);
        break;
      case 'UNMORTGAGE_PROPERTY':
        this.applyResult(unmortgageProperty(this.state, playerId, msg.tileIndex), entry);
        break;
      case 'PAY_DEBT':
        this.applyResult(payPendingDebt(this.state, playerId), entry);
        break;
      case 'DECLARE_BANKRUPTCY':
        this.applyResult(declareBankruptcy(this.state, playerId), entry);
        break;
      case 'END_TURN':
        this.applyResult(endTurn(this.state, playerId), entry);
        break;
      case 'AUCTION_BID':
        this.applyResult(placeAuctionBid(this.state, playerId, msg.amount), entry);
        break;
      case 'AUCTION_PASS':
        this.applyResult(passAuction(this.state, playerId), entry);
        break;
      case 'PROPOSE_TRADE':
        this.applyResult(proposeTrade(this.state, playerId, msg.offer), entry);
        break;
      case 'RESPOND_TRADE':
        this.applyResult(respondToTrade(this.state, playerId, msg.accept), entry);
        break;
      case 'CANCEL_TRADE':
        this.applyResult(cancelTrade(this.state, playerId), entry);
        break;
      case 'SEND_EMOTE':
        this.dispatchEmote(playerId, msg.emoji);
        break;
    }
  }

  private dispatchEmote(playerId: string, rawEmoji: string): void {
    if (!this.state) return;
    const player = this.state.players.find((p) => p.id === playerId);
    const emoji = rawEmoji.trim().slice(0, 8);
    if (!player || !emoji) return;
    const event: MonopolyEmoteEvent = {
      id: `em-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      playerId: player.id,
      playerName: player.name,
      emoji,
    };
    this.callbacks.onEmote?.(event);
    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, { type: 'EMOTE_EVENT', event });
      }
    }
  }

  private applyResult(
    result: { state: MonopolyHostState; error?: string },
    entry?: PeerEntry,
  ): void {
    if (result.error) {
      if (entry) {
        this.sendToEntry(entry, { type: 'ACTION_ERROR', message: result.error });
      } else {
        this.callbacks.onError(result.error);
      }
      return;
    }
    this.state = result.state;
    this.broadcastState();
  }

  private broadcastState(): void {
    if (!this.state) return;
    this.callbacks.onStateChange(sanitizeMonopolyState(this.state, this.hostPlayerId));
    this.callbacks.onHostStatePersist?.(this.state);

    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, {
          type: 'STATE_UPDATE',
          state: sanitizeMonopolyState(this.state, entry.playerId),
        });
      }
    }

    this.scheduleBotStep();
    this.scheduleBotReaction();
  }

  private scheduleBotReaction(): void {
    if (this.botEmoteTimer) {
      clearTimeout(this.botEmoteTimer);
      this.botEmoteTimer = null;
    }
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
    const last = this.state.logs[this.state.logs.length - 1];
    if (!last) return;

    const actor = last.playerId
      ? this.state.players.find((p) => p.id === last.playerId)
      : null;
    const actorTile = actor ? BOARD_TILES[actor.position] : null;
    const expensiveBuy = last.type === 'buy' && (actorTile?.price ?? 0) >= 260;
    const isDramatic =
      last.type === 'jail' ||
      last.type === 'rent' ||
      last.type === 'bankrupt' ||
      expensiveBuy;
    if (!isDramatic || Math.random() >= 0.55) return;

    const bots = this.state.players.filter(
      (p) => p.isBot && !p.bankrupt && p.id !== last.playerId,
    );
    if (bots.length === 0) return;
    const reactor = bots[Math.floor(Math.random() * bots.length)];
    const pool =
      last.type === 'jail' || last.type === 'bankrupt'
        ? ['😂', '😱', '🙏']
        : last.type === 'rent'
          ? ['💸', '😎', '😂']
          : ['🔥', '💸', '👏'];
    const emoji = pool[Math.floor(Math.random() * pool.length)];

    this.botEmoteTimer = setTimeout(() => {
      this.botEmoteTimer = null;
      if (this.destroyed || !this.state) return;
      this.dispatchEmote(reactor.id, emoji);
    }, 500);
  }

  private getPendingBotId(): string | null {
    if (!this.state || this.state.phase !== 'playing') return null;

    if (this.state.pendingTrade) {
      const tradeTarget = this.state.players.find(
        (p) => p.id === this.state?.pendingTrade?.toPlayerId,
      );
      if (tradeTarget?.isBot && !tradeTarget.bankrupt) return tradeTarget.id;
    }

    if (this.state.turnStage === 'auction' && this.state.auction) {
      const bidderId =
        this.state.auction.activeBidderIds[this.state.auction.turnBidderIndex];
      const bidder = this.state.players.find((p) => p.id === bidderId);
      if (bidder?.isBot && !bidder.bankrupt) return bidder.id;
      return null;
    }

    const active = this.state.players[this.state.currentTurnIndex];
    if (active?.isBot && !active.bankrupt) return active.id;
    return null;
  }

  private scheduleBotStep(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.botEmoteTimer) {
      clearTimeout(this.botEmoteTimer);
      this.botEmoteTimer = null;
    }
    const botId = this.getPendingBotId();
    if (this.destroyed || !this.state || !botId) return;

    const latestLog = this.state.logs[this.state.logs.length - 1];
    const latestRoll = [...this.state.logs].reverse().find((l) => l.type === 'roll');
    const diceSum = this.state.lastDice
      ? this.state.lastDice[0] + this.state.lastDice[1]
      : 6;
    const hasUnwaitedRoll = Boolean(
      latestRoll && latestRoll.seq > this.lastScheduledRollSeq,
    );
    if (hasUnwaitedRoll && latestRoll) {
      this.lastScheduledRollSeq = latestRoll.seq;
    }
    const delayMs = hasUnwaitedRoll
      ? Math.min(4200, 2000 + diceSum * 145)
      : latestLog &&
          ['rent', 'buy', 'build', 'card', 'jail', 'bankrupt'].includes(latestLog.type)
        ? 1850
        : 1350;

    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
      const action = chooseMonopolyBotAction(this.state, botId);
      if (!action) return;

      let res: { state: MonopolyHostState; error?: string } | null = null;
      switch (action.type) {
        case 'ROLL_DICE':
          res = rollDice(this.state, botId);
          break;
        case 'DRAW_CARD':
          res = drawPendingCard(this.state, botId);
          break;
        case 'BUY_PROPERTY':
          res = buyCurrentProperty(this.state, botId, action.buildLevel ?? 0);
          break;
        case 'DECLINE_PROPERTY':
          res = declineCurrentProperty(this.state, botId);
          break;
        case 'UPGRADE_PROPERTY':
          res = upgradeCurrentProperty(this.state, botId, action.targetLevel);
          break;
        case 'SKIP_UPGRADE':
          res = skipUpgradeProperty(this.state, botId);
          break;
        case 'TAKEOVER_PROPERTY':
          res = takeoverCurrentProperty(this.state, botId);
          break;
        case 'DECLINE_TAKEOVER':
          res = declineTakeover(this.state, botId);
          break;
        case 'SELECT_FESTIVAL':
          res = selectFestivalTile(this.state, botId, action.tileIndex);
          break;
        case 'SKIP_FESTIVAL':
          res = skipFestival(this.state, botId);
          break;
        case 'PAY_JAIL_FINE':
          res = payJailFine(this.state, botId);
          break;
        case 'USE_JAIL_CARD':
          res = useJailFreeCard(this.state, botId);
          break;
        case 'BUILD_HOUSE':
          res = buildHouse(this.state, botId, action.tileIndex);
          break;
        case 'SELL_HOUSE':
          res = sellHouse(this.state, botId, action.tileIndex);
          break;
        case 'MORTGAGE_PROPERTY':
          res = mortgageProperty(this.state, botId, action.tileIndex);
          break;
        case 'UNMORTGAGE_PROPERTY':
          res = unmortgageProperty(this.state, botId, action.tileIndex);
          break;
        case 'PAY_DEBT':
          res = payPendingDebt(this.state, botId);
          break;
        case 'DECLARE_BANKRUPTCY':
          res = declareBankruptcy(this.state, botId);
          break;
        case 'END_TURN':
          res = endTurn(this.state, botId);
          break;
        case 'AUCTION_BID':
          res = placeAuctionBid(this.state, botId, action.amount);
          break;
        case 'AUCTION_PASS':
          res = passAuction(this.state, botId);
          break;
        case 'RESPOND_TRADE':
          res = respondToTrade(this.state, botId, action.accept);
          break;
      }

      if (res && !res.error) {
        this.state = res.state;
        this.broadcastState();
      }
    }, delayMs);
  }

  private clearRebindTimers(): void {
    if (this.rebindTimer) {
      clearTimeout(this.rebindTimer);
      this.rebindTimer = null;
    }
    if (this.verifyTimer) {
      clearTimeout(this.verifyTimer);
      this.verifyTimer = null;
    }
  }

  private clearAllTimers(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.botEmoteTimer) {
      clearTimeout(this.botEmoteTimer);
      this.botEmoteTimer = null;
    }
    if (this.relaySweepTimer) {
      clearInterval(this.relaySweepTimer);
      this.relaySweepTimer = null;
    }
    this.clearRebindTimers();
  }

  // Host actions
  public addBot(): void {
    if (!this.state) return;
    this.applyResult(addMonopolyBot(this.state));
  }

  public removeBot(botId: string): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = removeMonopolyPlayer(this.state, botId);
    this.broadcastState();
  }

  public updateSettings(partial: Partial<MonopolySettings>): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = updateMonopolySettings(this.state, partial);
    this.broadcastState();
  }

  public startGame(): void {
    if (!this.state) return;
    this.lastScheduledRollSeq = 0;
    this.applyResult(startMonopolyGame(this.state));
  }

  public playAgain(): void {
    if (!this.state) return;
    this.lastScheduledRollSeq = 0;
    this.applyResult(startMonopolyGame(this.state));
  }

  public rollDice(): void {
    if (!this.state) return;
    this.applyResult(rollDice(this.state, this.hostPlayerId));
  }

  public drawCard(): void {
    if (!this.state) return;
    this.applyResult(drawPendingCard(this.state, this.hostPlayerId));
  }

  public buyProperty(buildLevel = 0): void {
    if (!this.state) return;
    this.applyResult(buyCurrentProperty(this.state, this.hostPlayerId, buildLevel));
  }

  public declineProperty(): void {
    if (!this.state) return;
    this.applyResult(declineCurrentProperty(this.state, this.hostPlayerId));
  }

  public upgradeProperty(targetLevel: number): void {
    if (!this.state) return;
    this.applyResult(upgradeCurrentProperty(this.state, this.hostPlayerId, targetLevel));
  }

  public skipUpgrade(): void {
    if (!this.state) return;
    this.applyResult(skipUpgradeProperty(this.state, this.hostPlayerId));
  }

  public takeoverProperty(): void {
    if (!this.state) return;
    this.applyResult(takeoverCurrentProperty(this.state, this.hostPlayerId));
  }

  public declineTakeover(): void {
    if (!this.state) return;
    this.applyResult(declineTakeover(this.state, this.hostPlayerId));
  }

  public selectFestival(tileIndex: number): void {
    if (!this.state) return;
    this.applyResult(selectFestivalTile(this.state, this.hostPlayerId, tileIndex));
  }

  public skipFestival(): void {
    if (!this.state) return;
    this.applyResult(skipFestival(this.state, this.hostPlayerId));
  }

  public payJailFine(): void {
    if (!this.state) return;
    this.applyResult(payJailFine(this.state, this.hostPlayerId));
  }

  public useJailCard(): void {
    if (!this.state) return;
    this.applyResult(useJailFreeCard(this.state, this.hostPlayerId));
  }

  public buildHouse(tileIndex: number): void {
    if (!this.state) return;
    this.applyResult(buildHouse(this.state, this.hostPlayerId, tileIndex));
  }

  public sellHouse(tileIndex: number): void {
    if (!this.state) return;
    this.applyResult(sellHouse(this.state, this.hostPlayerId, tileIndex));
  }

  public mortgageProperty(tileIndex: number): void {
    if (!this.state) return;
    this.applyResult(mortgageProperty(this.state, this.hostPlayerId, tileIndex));
  }

  public unmortgageProperty(tileIndex: number): void {
    if (!this.state) return;
    this.applyResult(unmortgageProperty(this.state, this.hostPlayerId, tileIndex));
  }

  public payDebt(): void {
    if (!this.state) return;
    this.applyResult(payPendingDebt(this.state, this.hostPlayerId));
  }

  public declareBankruptcy(): void {
    if (!this.state) return;
    this.applyResult(declareBankruptcy(this.state, this.hostPlayerId));
  }

  public endTurn(): void {
    if (!this.state) return;
    this.applyResult(endTurn(this.state, this.hostPlayerId));
  }

  public auctionBid(amount: number): void {
    if (!this.state) return;
    this.applyResult(placeAuctionBid(this.state, this.hostPlayerId, amount));
  }

  public auctionPass(): void {
    if (!this.state) return;
    this.applyResult(passAuction(this.state, this.hostPlayerId));
  }

  public proposeTrade(offer: Omit<TradeOffer, 'id' | 'fromPlayerId'>): void {
    if (!this.state) return;
    this.applyResult(proposeTrade(this.state, this.hostPlayerId, offer));
  }

  public respondTrade(accept: boolean): void {
    if (!this.state) return;
    this.applyResult(respondToTrade(this.state, this.hostPlayerId, accept));
  }

  public cancelTrade(): void {
    if (!this.state) return;
    this.applyResult(cancelTrade(this.state, this.hostPlayerId));
  }

  public sendEmote(emoji: string): void {
    this.dispatchEmote(this.hostPlayerId, emoji);
  }

  public suspendForUnload(): void {
    this.destroyed = true;
    this.clearAllTimers();
    this.detachLifecycleListeners();
    for (const entry of this.peers.values()) {
      entry.link.close();
    }
    this.peers.clear();
    if (this.relay) {
      this.relay.close();
      this.relay = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.state = null;
  }

  public destroy(notify = true): void {
    this.destroyed = true;
    this.clearAllTimers();
    this.detachLifecycleListeners();
    for (const entry of this.peers.values()) {
      if (notify) {
        try {
          this.sendToEntry(entry, {
            type: 'HOST_CLOSED',
            reason: 'Host telah menutup room Monopoli.',
          });
        } catch {
          // abaikan
        }
      }
      entry.link.close();
    }
    this.peers.clear();
    if (this.relay) {
      this.relay.close();
      this.relay = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.state = null;
  }
}

export class MonopolyPeerClient {
  private callbacks: ClientCallbacks;
  private peer: Peer | null = null;
  private connection: DataConnection | null = null;
  private relay: RelayClientChannel | null = null;

  private roomCode = '';
  private playerId = '';
  private playerName = '';
  private autoReconnectInitial = false;
  private preferRelay = false;

  private destroyed = false;
  private explicitClose = false;
  private hasEverJoined = false;
  private currentAttemptJoined = false;
  private reconnectAttempt = 0;
  private lastPongAt = 0;

  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private joinRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private wakeVerifyTimer: ReturnType<typeof setTimeout> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: ClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(
    rawRoomCode: string,
    playerId: string,
    name: string,
    options?: { autoReconnect?: boolean },
  ): void {
    const roomCode = normalizeMonopolyRoomCode(rawRoomCode);
    if (!roomCode) {
      this.callbacks.onStatusChange('error', 'Kode room tidak valid.');
      this.callbacks.onActionError('Masukkan kode room 4 angka yang valid (misal: 4821).');
      return;
    }

    this.roomCode = roomCode;
    this.playerId = playerId;
    this.playerName = name.trim().slice(0, 20);
    this.autoReconnectInitial = Boolean(options?.autoReconnect);
    this.preferRelay = false;

    this.destroyed = false;
    this.explicitClose = false;
    this.hasEverJoined = false;
    this.reconnectAttempt = 0;

    this.attachLifecycleListeners();
    this.attemptConnect();
  }

  public reconnectNow(): void {
    if (this.destroyed || !this.roomCode) return;
    this.explicitClose = false;
    this.reconnectAttempt = 0;
    this.clearReconnectTimer();
    this.attemptConnect();
  }

  private attemptConnect(): void {
    if (this.destroyed || this.explicitClose) return;
    this.cleanupConnectionOnly();
    this.currentAttemptJoined = false;

    if (this.preferRelay) {
      this.connectViaRelay();
      return;
    }
    this.connectDirectP2P();
  }

  private connectDirectP2P(): void {
    const hostPeerId = monopolyRoomCodeToPeerId(this.roomCode);
    const isRetrying = this.hasEverJoined || this.reconnectAttempt > 0;
    this.callbacks.onStatusChange(
      'connecting',
      isRetrying
        ? `Menyambung ulang ke ${this.roomCode}...`
        : `Menghubungkan ke ${this.roomCode}...`,
    );

    const peer = new Peer({ config: PEER_CONFIG });
    this.peer = peer;

    const fallbackToRelay = (statusText: string) => {
      if (this.destroyed || this.explicitClose || this.currentAttemptJoined) return;
      this.cleanupConnectionOnly();
      this.callbacks.onStatusChange('connecting', statusText);
      this.connectViaRelay();
    };

    this.connectTimer = setTimeout(() => {
      fallbackToRelay(`Jaringan berbeda — menyambung via Relay Online ke ${this.roomCode}...`);
    }, DIRECT_P2P_FALLBACK_MS);

    peer.on('open', () => {
      if (this.destroyed || this.explicitClose) {
        peer.destroy();
        return;
      }

      const conn = peer.connect(hostPeerId, {
        reliable: true,
        serialization: 'json',
      });
      this.connection = conn;

      conn.on('open', () => {
        if (this.destroyed || this.explicitClose) {
          conn.close();
          return;
        }
        this.lastPongAt = Date.now();
        this.sendRaw({
          type: 'JOIN_REQUEST',
          playerId: this.playerId,
          name: this.playerName,
        });
      });

      conn.on('data', (raw) => {
        if (this.destroyed || !raw || typeof raw !== 'object') return;
        this.lastPongAt = Date.now();
        this.clearWakeVerifyTimer();
        this.handleMessage(raw as MonopolyHostMessage, false);
      });

      conn.on('close', () => {
        this.clearConnectTimers();
        this.stopHeartbeat();
        if (this.destroyed || this.explicitClose) return;

        if (!this.currentAttemptJoined) {
          fallbackToRelay(`Menyambung via Relay Online ke ${this.roomCode}...`);
        } else {
          this.scheduleReconnect('Koneksi ke Host terputus.');
        }
      });

      conn.on('error', () => {
        this.clearConnectTimers();
        this.stopHeartbeat();
        if (this.destroyed || this.explicitClose) return;

        if (!this.currentAttemptJoined) {
          fallbackToRelay(`Menyambung via Relay Online ke ${this.roomCode}...`);
        } else {
          this.scheduleReconnect('Koneksi P2P terputus.');
        }
      });
    });

    peer.on('error', () => {
      if (this.destroyed || this.explicitClose) return;
      if (!this.currentAttemptJoined) {
        fallbackToRelay(`Menyambung via Relay Online ke ${this.roomCode}...`);
      } else {
        this.scheduleReconnect('Koneksi jaringan terputus.');
      }
    });
  }

  private connectViaRelay(): void {
    if (this.destroyed || this.explicitClose) return;
    this.cleanupConnectionOnly();
    this.currentAttemptJoined = false;

    const isRetrying = this.hasEverJoined || this.reconnectAttempt > 0;
    this.callbacks.onStatusChange(
      'connecting',
      isRetrying
        ? `Menyambung ulang via Relay Online (${this.roomCode})...`
        : `Menghubungkan via Relay Online ke ${this.roomCode}...`,
    );

    this.connectTimer = setTimeout(() => {
      if (!this.currentAttemptJoined && !this.destroyed && !this.explicitClose) {
        if (this.hasEverJoined || this.autoReconnectInitial) {
          this.scheduleReconnect(`Host ${this.roomCode} belum merespons.`);
        } else {
          this.explicitClose = true;
          this.callbacks.onStatusChange('error', 'Waktu koneksi habis.');
          this.callbacks.onActionError(
            `Tidak dapat terhubung ke room ${this.roomCode}. Pastikan kode benar dan Host masih aktif.`,
          );
          this.cleanupAll();
        }
      }
    }, RELAY_JOIN_TIMEOUT_MS);

    const relay = new RelayClientChannel('monopoly', this.roomCode, {
      onOpen: () => {
        if (this.destroyed || this.explicitClose) {
          relay.close();
          return;
        }
        this.lastPongAt = Date.now();
        const req: MonopolyClientMessage = {
          type: 'JOIN_REQUEST',
          playerId: this.playerId,
          name: this.playerName,
        };
        this.sendRaw(req);

        this.joinRetryTimer = setTimeout(() => {
          if (!this.currentAttemptJoined && !this.destroyed && !this.explicitClose) {
            this.sendRaw(req);
          }
        }, 2500);
      },
      onMessage: (raw) => {
        if (this.destroyed || !raw || typeof raw !== 'object') return;
        this.lastPongAt = Date.now();
        this.clearWakeVerifyTimer();
        this.handleMessage(raw as MonopolyHostMessage, true);
      },
      onClose: () => {
        this.clearConnectTimers();
        this.stopHeartbeat();
        if (this.destroyed || this.explicitClose) return;

        if (this.hasEverJoined || this.autoReconnectInitial) {
          this.scheduleReconnect('Koneksi Relay terputus.');
        } else {
          this.explicitClose = true;
          this.callbacks.onStatusChange('error', 'Koneksi terputus.');
          this.callbacks.onActionError(`Gagal bergabung ke room ${this.roomCode}.`);
          this.cleanupAll();
        }
      },
      onError: (reason) => {
        this.clearConnectTimers();
        this.stopHeartbeat();
        if (this.destroyed || this.explicitClose) return;

        if (this.hasEverJoined || this.autoReconnectInitial) {
          this.scheduleReconnect(reason);
        } else {
          this.explicitClose = true;
          this.callbacks.onStatusChange('error', 'Gagal terhubung.');
          this.callbacks.onActionError(
            `${reason} Periksa koneksi internet Anda dan pastikan Host aktif.`,
          );
          this.cleanupAll();
        }
      },
    });
    this.relay = relay;
  }

  private scheduleReconnect(reason: string): void {
    if (this.destroyed || this.explicitClose) return;
    if (this.reconnectTimer) return;

    this.cleanupConnectionOnly();

    if (this.reconnectAttempt >= RECONNECT_DELAYS_MS.length) {
      this.callbacks.onStatusChange('disconnected', 'Gagal menyambung ulang ke Host.');
      this.callbacks.onHostClosed(
        `${reason} Gagal menyambung ulang otomatis. Pastikan Host masih aktif lalu coba lagi.`,
        true,
      );
      return;
    }

    const delay = RECONNECT_DELAYS_MS[this.reconnectAttempt];
    this.reconnectAttempt += 1;

    this.callbacks.onStatusChange(
      'connecting',
      `${reason} Menyambung ulang (${this.reconnectAttempt}/${RECONNECT_DELAYS_MS.length})...`,
    );

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.attemptConnect();
    }, delay);
  }

  private hasActiveTransport(): boolean {
    return Boolean(this.connection?.open || this.relay?.open);
  }

  private handleMessage(msg: MonopolyHostMessage, viaRelay: boolean): void {
    if (msg.type === 'PONG') {
      return;
    }
    if (msg.type === 'JOIN_ACCEPTED') {
      this.clearConnectTimers();
      this.clearReconnectTimer();
      this.currentAttemptJoined = true;
      this.hasEverJoined = true;
      this.reconnectAttempt = 0;
      this.playerId = msg.assignedPlayerId;
      this.callbacks.onAssignedPlayerId(msg.assignedPlayerId);
      if (viaRelay) {
        this.preferRelay = true;
      }
      this.startHeartbeat();
      this.callbacks.onStatusChange(
        'connected',
        viaRelay
          ? `Terhubung ke ${msg.state.roomCode} (Relay)`
          : `Terhubung ke ${msg.state.roomCode}`,
      );
      this.callbacks.onStateChange(msg.state);
    } else if (msg.type === 'STATE_UPDATE') {
      this.callbacks.onStateChange(msg.state);
    } else if (msg.type === 'EMOTE_EVENT') {
      this.callbacks.onEmote?.(msg.event);
    } else if (msg.type === 'JOIN_REJECTED') {
      this.clearConnectTimers();
      this.explicitClose = true;
      this.callbacks.onStatusChange('error', msg.reason);
      this.callbacks.onActionError(msg.reason);
      this.cleanupAll();
    } else if (msg.type === 'ACTION_ERROR') {
      this.callbacks.onActionError(msg.message);
    } else if (msg.type === 'HOST_CLOSED') {
      this.clearConnectTimers();
      this.explicitClose = true;
      this.callbacks.onStatusChange('disconnected', msg.reason);
      this.callbacks.onHostClosed(msg.reason, false);
      this.cleanupAll();
    }
  }

  private sendRaw(msg: MonopolyClientMessage): boolean {
    if (this.relay && this.relay.open) {
      return this.relay.send(msg);
    }
    if (this.connection && this.connection.open) {
      try {
        this.connection.send(msg);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private send(msg: MonopolyClientMessage): void {
    if (!this.sendRaw(msg)) {
      this.callbacks.onActionError('Koneksi ke Host sedang menyambung ulang...');
      this.reconnectNow();
    }
  }

  public rollDice(): void {
    this.send({ type: 'ROLL_DICE' });
  }
  public drawCard(): void {
    this.send({ type: 'DRAW_CARD' });
  }
  public buyProperty(buildLevel = 0): void {
    this.send({ type: 'BUY_PROPERTY', buildLevel });
  }
  public declineProperty(): void {
    this.send({ type: 'DECLINE_PROPERTY' });
  }
  public upgradeProperty(targetLevel: number): void {
    this.send({ type: 'UPGRADE_PROPERTY', targetLevel });
  }
  public skipUpgrade(): void {
    this.send({ type: 'SKIP_UPGRADE' });
  }
  public takeoverProperty(): void {
    this.send({ type: 'TAKEOVER_PROPERTY' });
  }
  public declineTakeover(): void {
    this.send({ type: 'DECLINE_TAKEOVER' });
  }
  public selectFestival(tileIndex: number): void {
    this.send({ type: 'SELECT_FESTIVAL', tileIndex });
  }
  public skipFestival(): void {
    this.send({ type: 'SKIP_FESTIVAL' });
  }
  public payJailFine(): void {
    this.send({ type: 'PAY_JAIL_FINE' });
  }
  public useJailCard(): void {
    this.send({ type: 'USE_JAIL_CARD' });
  }
  public buildHouse(tileIndex: number): void {
    this.send({ type: 'BUILD_HOUSE', tileIndex });
  }
  public sellHouse(tileIndex: number): void {
    this.send({ type: 'SELL_HOUSE', tileIndex });
  }
  public mortgageProperty(tileIndex: number): void {
    this.send({ type: 'MORTGAGE_PROPERTY', tileIndex });
  }
  public unmortgageProperty(tileIndex: number): void {
    this.send({ type: 'UNMORTGAGE_PROPERTY', tileIndex });
  }
  public payDebt(): void {
    this.send({ type: 'PAY_DEBT' });
  }
  public declareBankruptcy(): void {
    this.send({ type: 'DECLARE_BANKRUPTCY' });
  }
  public endTurn(): void {
    this.send({ type: 'END_TURN' });
  }
  public auctionBid(amount: number): void {
    this.send({ type: 'AUCTION_BID', amount });
  }
  public auctionPass(): void {
    this.send({ type: 'AUCTION_PASS' });
  }
  public proposeTrade(offer: Omit<TradeOffer, 'id' | 'fromPlayerId'>): void {
    this.send({ type: 'PROPOSE_TRADE', offer });
  }
  public respondTrade(accept: boolean): void {
    this.send({ type: 'RESPOND_TRADE', accept });
  }
  public cancelTrade(): void {
    this.send({ type: 'CANCEL_TRADE' });
  }

  public sendEmote(emoji: string): void {
    this.send({ type: 'SEND_EMOTE', emoji });
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastPongAt = Date.now();
    this.heartbeatInterval = setInterval(() => {
      if (this.destroyed || this.explicitClose) return;
      if (!this.hasActiveTransport()) {
        this.scheduleReconnect('Koneksi terputus.');
        return;
      }
      if (Date.now() - this.lastPongAt > STALE_TIMEOUT_MS) {
        this.scheduleReconnect('Koneksi ke Host tidak merespons.');
        return;
      }
      this.sendRaw({ type: 'PING' });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    this.clearWakeVerifyTimer();
  }

  private handleLifecycleResume = (): void => {
    if (this.destroyed || this.explicitClose || !this.roomCode) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    if (this.reconnectTimer || !this.hasActiveTransport()) {
      this.reconnectNow();
      return;
    }

    this.sendRaw({ type: 'PING' });
    this.clearWakeVerifyTimer();
    const sentAt = Date.now();
    this.wakeVerifyTimer = setTimeout(() => {
      if (this.destroyed || this.explicitClose) return;
      if (this.lastPongAt < sentAt) {
        this.scheduleReconnect('Koneksi terputus saat layar terkunci.');
      }
    }, WAKE_VERIFY_TIMEOUT_MS);
  };

  private attachLifecycleListeners(): void {
    if (this.lifecycleAttached) return;
    this.lifecycleAttached = true;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleLifecycleResume);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleLifecycleResume);
      window.addEventListener('pageshow', this.handleLifecycleResume);
    }
  }

  private detachLifecycleListeners(): void {
    if (!this.lifecycleAttached) return;
    this.lifecycleAttached = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleLifecycleResume);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleLifecycleResume);
      window.removeEventListener('pageshow', this.handleLifecycleResume);
    }
  }

  private clearConnectTimers(): void {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.joinRetryTimer) {
      clearTimeout(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearWakeVerifyTimer(): void {
    if (this.wakeVerifyTimer) {
      clearTimeout(this.wakeVerifyTimer);
      this.wakeVerifyTimer = null;
    }
  }

  public suspendForUnload(): void {
    this.destroyed = true;
    this.explicitClose = true;
    this.cleanupAll();
  }

  public leaveRoom(sendLeave = true): void {
    this.destroyed = true;
    this.explicitClose = true;
    if (sendLeave) {
      this.sendRaw({ type: 'LEAVE_ROOM' });
    }
    this.cleanupAll();
  }

  private cleanupConnectionOnly(): void {
    this.clearConnectTimers();
    this.stopHeartbeat();
    if (this.relay) {
      this.relay.close();
      this.relay = null;
    }
    if (this.connection) {
      try {
        this.connection.close();
      } catch {
        // abaikan
      }
      this.connection = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // abaikan
      }
      this.peer = null;
    }
  }

  private cleanupAll(): void {
    this.clearReconnectTimer();
    this.detachLifecycleListeners();
    this.cleanupConnectionOnly();
  }
}
