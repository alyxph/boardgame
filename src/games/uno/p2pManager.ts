import Peer, { type DataConnection } from 'peerjs';
import {
  RelayClientChannel,
  RelayHostChannel,
  type PeerLink,
} from '../../network/mqttRelay';
import { PEER_CONFIG, generateRoomCode, normalizeRoomCode } from '../../network/roomCode';
import type { ConnectionStatus } from '../../types/game';
import { chooseUnoBotMove } from './botAi';
import {
  addUnoBot,
  addUnoPlayer,
  callUno,
  catchUno,
  createWaitingUnoState,
  drawUnoCard,
  passAfterDraw,
  playUnoCard,
  removeUnoPlayer,
  sanitizeUnoState,
  startNextUnoRound,
  startUnoGame,
  updateUnoSettings,
} from './rules';
import type {
  UnoClientMessage,
  UnoColor,
  UnoEmoteEvent,
  UnoHostMessage,
  UnoHostState,
  UnoSanitizedState,
  UnoSettings,
} from './types';

const UNO_PEER_PREFIX = 'uno-p2p-';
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

export function generateUnoRoomCode(): string {
  return generateRoomCode();
}

export function normalizeUnoRoomCode(raw: string): string {
  return normalizeRoomCode(raw);
}

export function unoRoomCodeToPeerId(roomCode: string): string {
  return `${UNO_PEER_PREFIX}${normalizeUnoRoomCode(roomCode)}`;
}

export function buildUnoShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'uno');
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
  onStateChange: (state: UnoSanitizedState) => void;
  onEmote?: (event: UnoEmoteEvent) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: UnoHostState) => void;
}

interface ClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onAssignedPlayerId: (playerId: string) => void;
  onStateChange: (state: UnoSanitizedState) => void;
  onEmote?: (event: UnoEmoteEvent) => void;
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

export class UnoPeerHost {
  private callbacks: HostCallbacks;
  private state: UnoHostState | null = null;
  private hostPlayerId = '';
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private catchTimer: ReturnType<typeof setTimeout> | null = null;
  private botEmoteTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;
  private isOfflineMode = false;
  private destroyed = false;
  private rebindAttempt = 0;
  private roomActivated = false;

  constructor(callbacks: HostCallbacks) {
    this.callbacks = callbacks;
  }

  public startSoloBotMatch(
    hostPlayerId: string,
    hostName: string,
    botCount = 1,
    settings?: Partial<UnoSettings>,
  ): void {
    this.destroy(false);
    this.destroyed = false;
    this.isOfflineMode = true;
    this.hostPlayerId = hostPlayerId;

    let current = createWaitingUnoState('MODE-BOT', hostPlayerId, hostName, settings);
    const totalBots = Math.max(1, Math.min(7, botCount));
    for (let i = 0; i < totalBots; i++) {
      current = addUnoBot(current).state;
    }

    this.state = current;
    this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
    this.broadcastState();
  }

  public startP2P(
    hostPlayerId: string,
    hostName: string,
    settings?: Partial<UnoSettings>,
  ): void {
    this.destroy(false);
    this.destroyed = false;
    this.isOfflineMode = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room UNO...');

    const roomCode = generateUnoRoomCode();
    this.state = createWaitingUnoState(roomCode, hostPlayerId, hostName, settings);

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: UnoHostState): void {
    this.destroy(false);
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    const hasHumanClients = savedState.players.some((p) => !p.isHost && !p.isBot);
    this.isOfflineMode =
      savedState.roomCode === 'MODE-BOT' ||
      (!hasHumanClients && savedState.phase !== 'waiting');

    this.state = {
      ...savedState,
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

    this.callbacks.onStateChange(sanitizeUnoState(this.state, this.hostPlayerId));
    this.scheduleBotTurn();
    this.scheduleBotCatchCheck();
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
    this.relay = new RelayHostChannel('uno', roomCode, {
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
        this.handleClientMessage(entry, raw as UnoClientMessage);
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

    const peer = new Peer(unoRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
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
      this.handleClientMessage(entry, raw as UnoClientMessage);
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
        this.state = removeUnoPlayer(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: UnoHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: UnoClientMessage): void {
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
      const result = addUnoPlayer(this.state, playerId, name, false);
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
        state: sanitizeUnoState(this.state, playerId),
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

    if (msg.type === 'PLAY_CARD') {
      this.applyResult(playUnoCard(this.state, playerId, msg.cardId, msg.chosenColor), entry);
    } else if (msg.type === 'DRAW_CARD') {
      this.applyResult(drawUnoCard(this.state, playerId), entry);
    } else if (msg.type === 'PASS_TURN') {
      this.applyResult(passAfterDraw(this.state, playerId), entry);
    } else if (msg.type === 'CALL_UNO') {
      this.applyResult(callUno(this.state, playerId), entry);
    } else if (msg.type === 'CATCH_UNO') {
      this.applyResult(catchUno(this.state, playerId), entry);
    } else if (msg.type === 'SEND_EMOTE') {
      this.dispatchEmote(playerId, msg.emoji);
    }
  }

  private dispatchEmote(playerId: string, rawEmoji: string): void {
    if (!this.state) return;
    const player = this.state.players.find((p) => p.id === playerId);
    const emoji = rawEmoji.trim().slice(0, 8);
    if (!player || !emoji) return;
    const event: UnoEmoteEvent = {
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
    result: { state: UnoHostState; error?: string },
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
    this.callbacks.onStateChange(sanitizeUnoState(this.state, this.hostPlayerId));
    this.callbacks.onHostStatePersist?.(this.state);

    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, {
          type: 'STATE_UPDATE',
          state: sanitizeUnoState(this.state, entry.playerId),
        });
      }
    }

    this.scheduleBotTurn();
    this.scheduleBotCatchCheck();
    this.scheduleBotReaction();
  }

  private scheduleBotReaction(): void {
    if (this.botEmoteTimer) {
      clearTimeout(this.botEmoteTimer);
      this.botEmoteTimer = null;
    }
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
    const last = this.state.lastAction;
    if (!last) return;

    const isDramatic =
      last.type === 'play_uno' ||
      last.type === 'catch_uno' ||
      last.card?.value === 'draw2' ||
      last.card?.value === 'wild4';
    if (!isDramatic || Math.random() >= 0.6) return;

    const bots = this.state.players.filter((p) => p.isBot && p.id !== last.playerId);
    if (bots.length === 0) return;
    const reactor = bots[Math.floor(Math.random() * bots.length)];
    const pool =
      last.type === 'catch_uno'
        ? ['😂', '😱', '👏']
        : last.card?.value === 'wild4' || last.card?.value === 'draw2'
          ? ['😱', '😤', '🔥']
          : ['👏', '🔥', '😎'];
    const emoji = pool[Math.floor(Math.random() * pool.length)];

    this.botEmoteTimer = setTimeout(() => {
      this.botEmoteTimer = null;
      if (this.destroyed || !this.state) return;
      this.dispatchEmote(reactor.id, emoji);
    }, 450);
  }

  private scheduleBotTurn(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;

    const activePlayer = this.state.players[this.state.currentTurnIndex];
    if (!activePlayer || !activePlayer.isBot) return;

    const botId = activePlayer.id;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
      const current = this.state.players[this.state.currentTurnIndex];
      if (!current || !current.isBot || current.id !== botId) return;

      let workingState = this.state;
      const move = chooseUnoBotMove(workingState, botId);

      if (move.type === 'PLAY_CARD') {
        if (move.callUnoFirst) {
          const called = callUno(workingState, botId);
          if (!called.error) workingState = called.state;
        }
        const played = playUnoCard(workingState, botId, move.cardId, move.chosenColor);
        if (!played.error) {
          this.state = played.state;
          this.broadcastState();
        }
      } else if (move.type === 'DRAW_CARD') {
        const drawn = drawUnoCard(workingState, botId);
        if (!drawn.error) {
          this.state = drawn.state;
          this.broadcastState();
        }
      } else if (move.type === 'PASS_TURN') {
        const passed = passAfterDraw(workingState, botId);
        if (!passed.error) {
          this.state = passed.state;
          this.broadcastState();
        }
      }
    }, 800);
  }

  private scheduleBotCatchCheck(): void {
    if (this.catchTimer) {
      clearTimeout(this.catchTimer);
      this.catchTimer = null;
    }
    if (this.botEmoteTimer) {
      clearTimeout(this.botEmoteTimer);
      this.botEmoteTimer = null;
    }
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;

    const vulnerableId = this.state.unoVulnerablePlayerId;
    if (!vulnerableId) return;

    const catcher = this.state.players.find((p) => p.isBot && p.id !== vulnerableId);
    if (!catcher) return;

    const catcherId = catcher.id;
    this.catchTimer = setTimeout(() => {
      this.catchTimer = null;
      if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
      if (this.state.unoVulnerablePlayerId !== vulnerableId) return;
      if (Math.random() >= 0.45) return;

      const res = catchUno(this.state, catcherId);
      if (!res.error) {
        this.state = res.state;
        this.broadcastState();
      }
    }, 1500);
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
    if (this.catchTimer) {
      clearTimeout(this.catchTimer);
      this.catchTimer = null;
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

  public addBot(): void {
    if (!this.state) return;
    this.applyResult(addUnoBot(this.state));
  }

  public removeBot(botId: string): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = removeUnoPlayer(this.state, botId);
    this.broadcastState();
  }

  public updateSettings(partial: Partial<UnoSettings>): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = updateUnoSettings(this.state, partial);
    this.broadcastState();
  }

  public startGame(): void {
    if (!this.state) return;
    this.applyResult(startUnoGame(this.state));
  }

  public startNextRound(): void {
    if (!this.state) return;
    this.applyResult(startNextUnoRound(this.state));
  }

  public playAgain(): void {
    if (!this.state) return;
    this.applyResult(startUnoGame(this.state));
  }

  public playCard(cardId: string, chosenColor?: UnoColor): void {
    if (!this.state) return;
    this.applyResult(playUnoCard(this.state, this.hostPlayerId, cardId, chosenColor));
  }

  public drawCard(): void {
    if (!this.state) return;
    this.applyResult(drawUnoCard(this.state, this.hostPlayerId));
  }

  public passTurn(): void {
    if (!this.state) return;
    this.applyResult(passAfterDraw(this.state, this.hostPlayerId));
  }

  public callUno(): void {
    if (!this.state) return;
    this.applyResult(callUno(this.state, this.hostPlayerId));
  }

  public catchUno(): void {
    if (!this.state) return;
    this.applyResult(catchUno(this.state, this.hostPlayerId));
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
            reason: 'Host telah menutup room UNO.',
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

export class UnoPeerClient {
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
    const roomCode = normalizeUnoRoomCode(rawRoomCode);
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
    const hostPeerId = unoRoomCodeToPeerId(this.roomCode);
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
        this.handleMessage(raw as UnoHostMessage, false);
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

    const relay = new RelayClientChannel('uno', this.roomCode, {
      onOpen: () => {
        if (this.destroyed || this.explicitClose) {
          relay.close();
          return;
        }
        this.lastPongAt = Date.now();
        const req: UnoClientMessage = {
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
        this.handleMessage(raw as UnoHostMessage, true);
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

  private handleMessage(msg: UnoHostMessage, viaRelay: boolean): void {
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

  private sendRaw(msg: UnoClientMessage): boolean {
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

  private send(msg: UnoClientMessage): void {
    if (!this.sendRaw(msg)) {
      this.callbacks.onActionError('Koneksi ke Host sedang menyambung ulang...');
      this.reconnectNow();
    }
  }

  public playCard(cardId: string, chosenColor?: UnoColor): void {
    this.send({ type: 'PLAY_CARD', cardId, chosenColor });
  }

  public drawCard(): void {
    this.send({ type: 'DRAW_CARD' });
  }

  public passTurn(): void {
    this.send({ type: 'PASS_TURN' });
  }

  public callUno(): void {
    this.send({ type: 'CALL_UNO' });
  }

  public catchUno(): void {
    this.send({ type: 'CATCH_UNO' });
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
