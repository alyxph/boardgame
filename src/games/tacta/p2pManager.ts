import Peer, { type DataConnection } from 'peerjs';
import {
  RelayClientChannel,
  RelayHostChannel,
  type PeerLink,
} from '../../network/mqttRelay';
import { PEER_CONFIG, generateRoomCode, normalizeRoomCode } from '../../network/roomCode';
import type { ConnectionStatus } from '../../types/game';
import {
  addTactaBot,
  addTactaPlayer,
  applyPlaceCard,
  applyPlaceFreeArea,
  chooseBotMove,
  createWaitingTactaState,
  removeTactaPlayer,
  sanitizeTactaState,
  setPlayStyle,
  setShowLiveScore,
  setSuitCount,
  startTactaGame,
} from './gameEngine';
import {
  TACTA_PLAYER_COLORS,
  type PlaceCardAction,
  type PlaceFreeAreaAction,
  type PlayerColor,
  type TactaClientMessage,
  type TactaHostMessage,
  type TactaHostState,
  type TactaPlayStyle,
  type TactaSanitizedState,
  type TactaSuitCount,
} from './types';

const TCT_PEER_PREFIX = 'tacta-p2p-';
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

export function generateTactaRoomCode(): string {
  return generateRoomCode();
}

export function normalizeTactaRoomCode(raw: string): string {
  return normalizeRoomCode(raw);
}

export function tactaRoomCodeToPeerId(roomCode: string): string {
  return `${TCT_PEER_PREFIX}${normalizeTactaRoomCode(roomCode)}`;
}

export function buildTactaShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'tacta');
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
  onStateChange: (state: TactaSanitizedState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: TactaHostState) => void;
}

interface ClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onAssignedPlayerId: (playerId: string) => void;
  onStateChange: (state: TactaSanitizedState) => void;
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

export class TactaPeerHost {
  private callbacks: HostCallbacks;
  private state: TactaHostState | null = null;
  private hostPlayerId = '';
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;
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

  public startLocalBotMatch(
    hostPlayerId: string,
    hostName: string,
    totalPlayers = 2,
    showLiveScore = false,
  ): void {
    this.destroy(false);
    this.destroyed = false;
    this.isOfflineMode = true;
    this.hostPlayerId = hostPlayerId;

    let current = createWaitingTactaState(
      'MODE-BOT',
      hostPlayerId,
      hostName,
      showLiveScore,
    );
    const botCount = Math.max(1, Math.min(5, totalPlayers - 1));
    for (let i = 0; i < botCount; i++) {
      current = addTactaBot(current).state;
    }
    this.state = current;
    this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
    this.broadcastState();
  }

  public startP2P(
    hostPlayerId: string,
    hostName: string,
    showLiveScore = false,
  ): void {
    this.destroy(false);
    this.destroyed = false;
    this.isOfflineMode = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room Tacta...');

    const roomCode = generateTactaRoomCode();
    this.state = createWaitingTactaState(roomCode, hostPlayerId, hostName, showLiveScore);

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: TactaHostState): void {
    this.destroy(false);
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    const normalizeColor = (c: string, idx: number): PlayerColor =>
      (TACTA_PLAYER_COLORS as readonly string[]).includes(c)
        ? (c as PlayerColor)
        : TACTA_PLAYER_COLORS[idx % TACTA_PLAYER_COLORS.length];

    const hasHumanClients = savedState.players.some((p) => !p.isHost && !p.isBot);
    this.isOfflineMode =
      savedState.roomCode === 'MODE-BOT' ||
      (!hasHumanClients && savedState.phase !== 'waiting');

    this.state = {
      ...savedState,
      playStyle: savedState.playStyle ?? 'standard',
      suitCount: savedState.suitCount ?? 3,
      firstFinisherId: savedState.firstFinisherId ?? null,
      wonByTieBreaker: savedState.wonByTieBreaker ?? false,
      players: savedState.players.map((p, idx) => ({
        ...p,
        color: normalizeColor(p.color, idx),
        connected:
          this.isOfflineMode || p.isHost || p.isBot ? true : false,
      })),
    };

    if (this.isOfflineMode) {
      this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
      this.broadcastState();
      return;
    }

    this.callbacks.onStateChange(sanitizeTactaState(this.state, this.hostPlayerId));
    this.scheduleBotTurn();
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
    this.relay = new RelayHostChannel('tacta', roomCode, {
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
        this.handleClientMessage(entry, raw as TactaClientMessage);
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

    const peer = new Peer(tactaRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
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
        if (this.relay?.isReady) {
          this.activateRoomIfNeeded(roomCode);
          return;
        }
        this.callbacks.onStatusChange('connecting', 'Menghubungkan relay room...');
        return;
      }
      if (this.relay?.isReady) {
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
    if (!this.relay?.isReady) {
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
      this.handleClientMessage(entry, raw as TactaClientMessage);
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
        this.state = removeTactaPlayer(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: TactaHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: TactaClientMessage): void {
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
      const result = addTactaPlayer(this.state, playerId, name, false);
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
        state: sanitizeTactaState(this.state, playerId),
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

    if (msg.type === 'PLACE_CARD') {
      this.applyPlayerPlaceCard(playerId, msg.action, entry);
    } else if (msg.type === 'PLACE_FREE_AREA') {
      this.applyPlayerPlaceFreeArea(playerId, msg.action, entry);
    }
  }

  private broadcastState(): void {
    if (!this.state) return;
    this.callbacks.onStateChange(sanitizeTactaState(this.state, this.hostPlayerId));
    this.callbacks.onHostStatePersist?.(this.state);

    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, {
          type: 'STATE_UPDATE',
          state: sanitizeTactaState(this.state, entry.playerId),
        });
      }
    }

    this.scheduleBotTurn();
  }

  private scheduleBotTurn(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;

    if (this.state.playStyle === 'free_play') {
      const botWithCards = this.state.players.find(
        (p) => p.isBot && (this.state?.decks[p.id]?.length ?? 0) > 0,
      );
      if (!botWithCards) return;

      const botId = botWithCards.id;
      this.botTimer = setTimeout(() => {
        this.botTimer = null;
        if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
        const bot = this.state.players.find(
          (p) => p.id === botId && p.isBot && (this.state?.decks[p.id]?.length ?? 0) > 0,
        );
        if (!bot) return;

        const decision = chooseBotMove(this.state, bot.id);
        const result =
          decision.type === 'PLACE_CARD'
            ? applyPlaceCard(this.state, bot.id, decision.action)
            : applyPlaceFreeArea(this.state, bot.id, decision.action);

        if (!result.error) {
          this.state = result.state;
          this.broadcastState();
        }
      }, 1150);
      return;
    }

    const activePlayer = this.state.players[this.state.currentTurnIndex];
    if (!activePlayer || !activePlayer.isBot) return;

    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
      const current = this.state.players[this.state.currentTurnIndex];
      if (!current || !current.isBot) return;

      const decision = chooseBotMove(this.state, current.id);
      const result =
        decision.type === 'PLACE_CARD'
          ? applyPlaceCard(this.state, current.id, decision.action)
          : applyPlaceFreeArea(this.state, current.id, decision.action);

      if (!result.error) {
        this.state = result.state;
        this.broadcastState();
      }
    }, 650);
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
    if (this.relaySweepTimer) {
      clearInterval(this.relaySweepTimer);
      this.relaySweepTimer = null;
    }
    this.clearRebindTimers();
  }

  public addBot(): void {
    if (!this.state) return;
    const result = addTactaBot(this.state);
    if (result.error) {
      this.callbacks.onError(result.error);
      return;
    }
    this.state = result.state;
    this.broadcastState();
  }

  public removeBot(botId: string): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = removeTactaPlayer(this.state, botId);
    this.broadcastState();
  }

  public setShowLiveScore(enabled: boolean): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = setShowLiveScore(this.state, enabled);
    this.broadcastState();
  }

  public setPlayStyle(playStyle: TactaPlayStyle): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = setPlayStyle(this.state, playStyle);
    this.broadcastState();
  }

  public setSuitCount(suitCount: TactaSuitCount): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = setSuitCount(this.state, suitCount);
    this.broadcastState();
  }

  public startGame(): void {
    if (!this.state) return;
    const result = startTactaGame(this.state);
    if (result.error) {
      this.callbacks.onError(result.error);
      return;
    }
    this.state = result.state;
    this.broadcastState();
  }

  public playAgain(): void {
    if (!this.state) return;
    const result = startTactaGame(this.state);
    if (result.error) {
      this.callbacks.onError(result.error);
      return;
    }
    this.state = result.state;
    this.broadcastState();
  }

  public placeCard(action: PlaceCardAction): void {
    this.applyPlayerPlaceCard(this.hostPlayerId, action);
  }

  public placeFreeArea(action: PlaceFreeAreaAction): void {
    this.applyPlayerPlaceFreeArea(this.hostPlayerId, action);
  }

  private applyPlayerPlaceCard(
    playerId: string,
    action: PlaceCardAction,
    entry?: PeerEntry,
  ): void {
    if (!this.state) return;
    const result = applyPlaceCard(this.state, playerId, action);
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

  private applyPlayerPlaceFreeArea(
    playerId: string,
    action: PlaceFreeAreaAction,
    entry?: PeerEntry,
  ): void {
    if (!this.state) return;
    const result = applyPlaceFreeArea(this.state, playerId, action);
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
            reason: 'Host telah menutup room.',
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

export class TactaPeerClient {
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
    const roomCode = normalizeTactaRoomCode(rawRoomCode);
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
    const hostPeerId = tactaRoomCodeToPeerId(this.roomCode);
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
        this.handleMessage(raw as TactaHostMessage, false);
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

    const relay = new RelayClientChannel('tacta', this.roomCode, {
      onOpen: () => {
        if (this.destroyed || this.explicitClose) {
          relay.close();
          return;
        }
        this.lastPongAt = Date.now();
        const req: TactaClientMessage = {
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
        this.handleMessage(raw as TactaHostMessage, true);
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

  private handleMessage(msg: TactaHostMessage, viaRelay: boolean): void {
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

  private sendRaw(msg: TactaClientMessage): boolean {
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

  private send(msg: TactaClientMessage): void {
    if (!this.sendRaw(msg)) {
      this.callbacks.onActionError('Koneksi ke Host sedang menyambung ulang...');
      this.reconnectNow();
    }
  }

  public placeCard(action: PlaceCardAction): void {
    this.send({ type: 'PLACE_CARD', action });
  }

  public placeFreeArea(action: PlaceFreeAreaAction): void {
    this.send({ type: 'PLACE_FREE_AREA', action });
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
