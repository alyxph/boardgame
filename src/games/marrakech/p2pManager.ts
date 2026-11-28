import Peer, { type DataConnection } from 'peerjs';
import type { ConnectionStatus } from '../../types/game';
import { RelayClientChannel, RelayHostChannel, type PeerLink } from '../../network/mqttRelay';
import { PEER_CONFIG, normalizeRoomCode } from '../../network/roomCode';
import { chooseBotDirection, chooseBotRugPlacement } from './botAi';
import {
  addMarrakechBot,
  applyChooseDirection,
  applyPlaceRug,
  applyRollDice,
  createInitialMarrakechState,
  joinMarrakechPlayer,
  markMarrakechPlayerDisconnected,
  removeMarrakechBot,
  resetMarrakechToWaiting,
  startMarrakechGame,
  updateMarrakechSettings,
} from './gameEngine';
import type {
  Coord,
  Direction,
  MarrakechClientMessage,
  MarrakechHostMessage,
  MarrakechState,
} from './types';

const MRK_PEER_PREFIX = 'marrakech-p2p-';
const HOST_REBIND_DELAYS_MS = [1500, 2500, 4000, 6000, 8000, 10000, 10000, 12000] as const;
const HOST_VERIFY_TIMEOUT_MS = 3500;
const RELAY_SWEEP_INTERVAL_MS = 10000;
const RELAY_PEER_TIMEOUT_MS = 18000;

const DIRECT_P2P_FALLBACK_MS = 4500;
const RELAY_JOIN_TIMEOUT_MS = 12000;
const HEARTBEAT_INTERVAL_MS = 5000;
const STALE_TIMEOUT_MS = 13000;
const WAKE_VERIFY_TIMEOUT_MS = 4000;
const RECONNECT_DELAYS_MS = [1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 10000, 12000] as const;

export function generateMRKRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `MRK-${num}`;
}

export function normalizeMRKRoomCode(raw: string): string {
  const cleaned = normalizeRoomCode(raw);
  if (cleaned.startsWith('SEQ-')) {
    return `MRK-${cleaned.slice(4)}`;
  }
  if (/^MRK\d{4}$/.test(cleaned)) {
    return `MRK-${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function mrkRoomCodeToPeerId(roomCode: string): string {
  return `${MRK_PEER_PREFIX}${normalizeMRKRoomCode(roomCode)}`;
}

export function buildMRKShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'marrakech');
  url.searchParams.set('room', roomCode);
  return url.toString();
}

interface PeerEntry {
  link: PeerLink;
  playerId: string | null;
  lastSeenAt: number;
}

export interface MarrakechHostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: MarrakechState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: MarrakechState) => void;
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

export class MarrakechPeerHost {
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private state: MarrakechState | null = null;
  private hostPlayerId = '';
  private callbacks: MarrakechHostCallbacks;
  private destroyed = false;
  private offlineOnly = false;
  private rebindAttempt = 0;
  private roomActivated = false;

  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: MarrakechHostCallbacks) {
    this.callbacks = callbacks;
  }

  public startQuickSoloVsBot(
    hostPlayerId: string,
    hostName: string,
    botCount: number,
    fastModeForTwo: boolean,
  ): void {
    this.destroyed = false;
    this.offlineOnly = true;
    this.hostPlayerId = hostPlayerId;

    const roomCode = generateMRKRoomCode();
    let current = createInitialMarrakechState(
      roomCode,
      hostPlayerId,
      hostName,
      fastModeForTwo,
    );
    const totalBots = Math.min(3, Math.max(1, botCount));
    for (let i = 0; i < totalBots; i++) {
      current = addMarrakechBot(current).state;
    }
    const started = startMarrakechGame(current);
    this.state = started.state;
    this.callbacks.onStatusChange('connected', `Mode Solo vs ${totalBots} Bot AI`);
    this.broadcastState();
  }

  public startP2P(
    hostPlayerId: string,
    hostName: string,
    fastModeForTwo: boolean,
  ): void {
    this.destroyed = false;
    this.offlineOnly = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room Marrakech...');

    const roomCode = generateMRKRoomCode();
    this.state = createInitialMarrakechState(
      roomCode,
      hostPlayerId,
      hostName,
      fastModeForTwo,
    );

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: MarrakechState): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    const hasHumanClients = savedState.players.some((p) => !p.isHost && !p.isBot);
    if (!hasHumanClients && savedState.phase !== 'waiting') {
      this.offlineOnly = true;
      this.state = savedState;
      this.callbacks.onStatusChange('connected', 'Mode Solo vs Bot AI');
      this.broadcastState();
      return;
    }

    this.offlineOnly = false;
    const normalizedPlayers = savedState.players.map((p) =>
      p.isHost || p.isBot ? { ...p, connected: true } : { ...p, connected: false },
    );
    this.state = {
      ...savedState,
      players: normalizedPlayers,
    };

    this.callbacks.onStateChange(this.state);
    this.scheduleBotIfNeeded();
    this.attachLifecycleListeners();
    this.startRelayChannel(savedState.roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(false);
  }

  public reconnectHostNow(): void {
    if (this.destroyed || !this.state || this.offlineOnly) return;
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

    this.relay = new RelayHostChannel('marrakech', roomCode, {
      onReady: () => {
        this.activateRoomIfNeeded(roomCode);
      },
      onMessage: (link, raw) => {
        if (this.destroyed || !this.state || !raw || typeof raw !== 'object') return;
        let entry = this.peers.get(link.id);
        if (!entry) {
          entry = { link, playerId: null, lastSeenAt: Date.now() };
          this.peers.set(link.id, entry);
        } else {
          entry.lastSeenAt = Date.now();
        }
        this.handleClientMessage(entry, raw as MarrakechClientMessage);
      },
    });
  }

  private startRelaySweep(): void {
    if (this.relaySweepTimer) clearInterval(this.relaySweepTimer);
    this.relaySweepTimer = setInterval(() => {
      if (this.destroyed || !this.state) return;
      const now = Date.now();
      for (const [linkId, entry] of this.peers.entries()) {
        if (entry.link.isRelay && now - entry.lastSeenAt > RELAY_PEER_TIMEOUT_MS) {
          this.handlePeerDisconnect(linkId);
        }
      }
    }, RELAY_SWEEP_INTERVAL_MS);
  }

  private bindPeerForExistingState(isInitialStart: boolean): void {
    if (this.destroyed || !this.state || this.offlineOnly) return;
    this.clearRebindTimers();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // abaikan
      }
      this.peer = null;
    }

    const roomCode = this.state.roomCode;
    if (!this.relay?.isReady()) {
      this.callbacks.onStatusChange(
        'connecting',
        this.rebindAttempt > 0
          ? `Menyambung ulang room ${roomCode} (${this.rebindAttempt}/${HOST_REBIND_DELAYS_MS.length})...`
          : isInitialStart
            ? `Membuka room ${roomCode}...`
            : `Menyambung ke server room ${roomCode}...`,
      );
    }

    const peer = new Peer(mrkRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) {
        peer.destroy();
        return;
      }
      this.rebindAttempt = 0;
      this.clearRebindTimers();
      this.activateRoomIfNeeded(roomCode);
    });

    this.attachPeerListeners(peer);
  }

  private schedulePeerRebind(reason: string): void {
    if (this.destroyed || !this.state || this.offlineOnly) return;
    if (this.rebindTimer) return;

    if (this.relay?.isReady()) {
      this.callbacks.onStatusChange('connected', `Room ${this.state.roomCode} aktif (Relay)`);
      return;
    }

    if (this.rebindAttempt >= HOST_REBIND_DELAYS_MS.length) {
      this.callbacks.onStatusChange(
        'disconnected',
        `${reason} Ketuk "Sambung Sekarang" untuk mengaktifkan room kembali.`,
      );
      return;
    }

    const delay = HOST_REBIND_DELAYS_MS[this.rebindAttempt];
    this.rebindAttempt += 1;
    this.callbacks.onStatusChange(
      'connecting',
      `${reason} (${this.rebindAttempt}/${HOST_REBIND_DELAYS_MS.length})...`,
    );

    this.rebindTimer = setTimeout(() => {
      this.rebindTimer = null;
      this.bindPeerForExistingState(false);
    }, delay);
  }

  private verifyOrRebindPeer(): void {
    if (this.destroyed || !this.state || this.offlineOnly) return;
    this.relay?.ensureConnected();

    if (!this.peer || this.peer.destroyed) {
      this.reconnectHostNow();
      return;
    }
    if (this.peer.disconnected || !this.peer.open) {
      if (!this.relay?.isReady()) {
        this.callbacks.onStatusChange(
          'connecting',
          `Memulihkan room ${this.state.roomCode}...`,
        );
      }
      if (this.peer.disconnected && !this.peer.destroyed) {
        try {
          this.peer.reconnect();
        } catch {
          this.reconnectHostNow();
          return;
        }
      }
      if (this.verifyTimer) clearTimeout(this.verifyTimer);
      this.verifyTimer = setTimeout(() => {
        this.verifyTimer = null;
        if (this.destroyed || !this.state) return;
        if (!this.peer || this.peer.destroyed || this.peer.disconnected || !this.peer.open) {
          this.bindPeerForExistingState(false);
        } else {
          this.callbacks.onStatusChange('connected', `Room ${this.state.roomCode} aktif`);
        }
      }, HOST_VERIFY_TIMEOUT_MS);
    }
  }

  private attachPeerListeners(peer: Peer): void {
    peer.on('connection', (conn) => {
      if (this.destroyed) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    peer.on('disconnected', () => {
      if (this.destroyed) return;
      if (this.state && !this.offlineOnly) {
        this.verifyOrRebindPeer();
      }
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      const errType = (err as { type?: string }).type;
      if (this.state && !this.offlineOnly) {
        this.schedulePeerRebind(
          errType === 'unavailable-id'
            ? `Menunggu server melepaskan room ${this.state.roomCode}`
            : 'Koneksi server P2P terputus',
        );
      }
    });
  }

  private handleLifecycleResume = (): void => {
    if (this.destroyed || !this.state || this.offlineOnly) return;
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

  private attachConnection(conn: DataConnection): void {
    const link = wrapDataConnection(conn);
    const entry: PeerEntry = { link, playerId: null, lastSeenAt: Date.now() };
    this.peers.set(link.id, entry);

    conn.on('data', (raw) => {
      if (!this.state || !raw || typeof raw !== 'object') return;
      entry.lastSeenAt = Date.now();
      this.handleClientMessage(entry, raw as MarrakechClientMessage);
    });

    conn.on('close', () => this.handlePeerDisconnect(link.id));
    conn.on('error', () => this.handlePeerDisconnect(link.id));
  }

  private handlePeerDisconnect(linkId: string): void {
    const entry = this.peers.get(linkId);
    if (!entry) return;
    this.peers.delete(linkId);
    entry.link.close();

    if (entry.playerId && this.state) {
      const stillConnectedElsewhere = Array.from(this.peers.values()).some(
        (p) => p.playerId === entry.playerId && p.link.open,
      );
      if (!stillConnectedElsewhere) {
        this.state = markMarrakechPlayerDisconnected(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: MarrakechHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: MarrakechClientMessage): void {
    if (!this.state) return;
    if (msg.type === 'PING') {
      this.sendToEntry(entry, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const res = joinMarrakechPlayer(this.state, msg.playerId, msg.name);
      if (res.error) {
        this.sendToEntry(entry, { type: 'JOIN_REJECTED', reason: res.error });
        setTimeout(() => entry.link.close(), 150);
        return;
      }

      const activeId = res.assignedPlayerId;
      for (const [oldId, oldEntry] of this.peers.entries()) {
        if (oldId !== entry.link.id && oldEntry.playerId === activeId) {
          this.peers.delete(oldId);
          oldEntry.link.close();
        }
      }

      entry.playerId = activeId;
      this.state = res.state;
      this.sendToEntry(entry, {
        type: 'JOIN_ACCEPTED',
        playerId: activeId,
        state: this.state,
      });
      this.broadcastState();
      return;
    }

    const playerId = entry.playerId;
    if (!playerId) {
      this.sendToEntry(entry, { type: 'ACTION_ERROR', message: 'Belum terdaftar di room.' });
      return;
    }

    let res: { state: MarrakechState; error?: string } | null = null;
    switch (msg.type) {
      case 'START_GAME':
        if (playerId !== this.hostPlayerId) {
          this.sendToEntry(entry, {
            type: 'ACTION_ERROR',
            message: 'Hanya Host yang dapat memulai permainan.',
          });
          return;
        }
        res = startMarrakechGame(this.state);
        break;
      case 'CHOOSE_DIRECTION':
        res = applyChooseDirection(this.state, playerId, msg.dir);
        break;
      case 'ROLL_DICE':
        res = applyRollDice(this.state, playerId);
        break;
      case 'PLACE_RUG':
        res = applyPlaceRug(this.state, playerId, msg.cell1, msg.cell2);
        break;
      case 'LEAVE_ROOM':
        this.handlePeerDisconnect(entry.link.id);
        return;
    }

    if (res) {
      if (res.error) {
        this.sendToEntry(entry, { type: 'ACTION_ERROR', message: res.error });
        return;
      }
      this.state = res.state;
      this.broadcastState();
    }
  }

  private broadcastState(): void {
    if (!this.state) return;
    this.callbacks.onHostStatePersist?.(this.state);
    this.callbacks.onStateChange(this.state);
    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, {
          type: 'STATE_UPDATE',
          state: this.state,
        });
      }
    }
    this.scheduleBotIfNeeded();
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

  private scheduleBotIfNeeded(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;

    const activePlayer = this.state.players[this.state.currentTurnIndex];
    if (!activePlayer || !activePlayer.isBot || activePlayer.eliminated) return;

    const botId = activePlayer.id;
    const phase = this.state.turnPhase;
    const delay =
      phase === 'CHOOSE_DIRECTION' ? 650 : phase === 'ROLL_DICE' ? 700 : 1050;

    this.botTimer = setTimeout(() => {
      if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
      const cur = this.state.players[this.state.currentTurnIndex];
      if (!cur || cur.id !== botId) return;

      if (this.state.turnPhase === 'CHOOSE_DIRECTION') {
        const dir = chooseBotDirection(this.state, botId);
        const res = applyChooseDirection(this.state, botId, dir);
        if (!res.error) {
          this.state = res.state;
          this.broadcastState();
        }
        return;
      }

      if (this.state.turnPhase === 'ROLL_DICE') {
        const res = applyRollDice(this.state, botId);
        if (!res.error) {
          this.state = res.state;
          this.broadcastState();
        }
        return;
      }

      if (this.state.turnPhase === 'PLACE_RUG') {
        const placement = chooseBotRugPlacement(this.state, botId);
        if (placement) {
          const res = applyPlaceRug(
            this.state,
            botId,
            placement.cell1,
            placement.cell2,
          );
          if (!res.error) {
            this.state = res.state;
            this.broadcastState();
          }
        }
      }
    }, delay);
  }

  // --- Aksi Lokal Host ---

  public hostAddBot(): void {
    if (!this.state) return;
    const res = addMarrakechBot(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostRemoveBot(botId: string): void {
    if (!this.state) return;
    this.state = removeMarrakechBot(this.state, botId);
    this.broadcastState();
  }

  public hostUpdateSettings(settings: { fastModeForTwo?: boolean }): void {
    if (!this.state) return;
    this.state = updateMarrakechSettings(this.state, settings);
    this.broadcastState();
  }

  public hostStartGame(): void {
    if (!this.state) return;
    const res = startMarrakechGame(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostChooseDirection(dir: Direction): void {
    if (!this.state) return;
    const res = applyChooseDirection(this.state, this.hostPlayerId, dir);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostRollDice(): void {
    if (!this.state) return;
    const res = applyRollDice(this.state, this.hostPlayerId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostPlaceRug(cell1: Coord, cell2: Coord): void {
    if (!this.state) return;
    const res = applyPlaceRug(this.state, this.hostPlayerId, cell1, cell2);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostPlayAgain(): void {
    if (!this.state) return;
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.offlineOnly) {
      const started = startMarrakechGame(resetMarrakechToWaiting(this.state));
      this.state = started.state;
    } else {
      this.state = resetMarrakechToWaiting(this.state);
    }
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

  public destroy(): void {
    this.destroyed = true;
    this.clearAllTimers();
    this.detachLifecycleListeners();
    for (const entry of this.peers.values()) {
      try {
        this.sendToEntry(entry, {
          type: 'HOST_CLOSED',
          reason: 'Host telah keluar dan menutup room.',
        });
        entry.link.close();
      } catch {
        // abaikan
      }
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

export interface MarrakechClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: MarrakechState) => void;
  onAssignedPlayerId?: (playerId: string) => void;
  onActionError: (message: string) => void;
  onHostClosed: (reason: string, canRetry?: boolean) => void;
}

export class MarrakechPeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private relay: RelayClientChannel | null = null;
  private callbacks: MarrakechClientCallbacks;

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

  constructor(callbacks: MarrakechClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(
    rawRoomCode: string,
    playerId: string,
    playerName: string,
    options?: { autoReconnect?: boolean },
  ): void {
    const roomCode = normalizeMRKRoomCode(rawRoomCode);
    if (!roomCode) {
      this.callbacks.onStatusChange('error', 'Kode room tidak valid.');
      this.callbacks.onActionError('Masukkan kode room yang valid (misal: MRK-4821).');
      return;
    }

    this.roomCode = roomCode;
    this.playerId = playerId;
    this.playerName = playerName.trim().slice(0, 20);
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
    const hostPeerId = mrkRoomCodeToPeerId(this.roomCode);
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
      this.conn = conn;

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
        this.handleHostMessage(raw as MarrakechHostMessage, false);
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

    const relay = new RelayClientChannel('marrakech', this.roomCode, {
      onOpen: () => {
        if (this.destroyed || this.explicitClose) {
          relay.close();
          return;
        }
        this.lastPongAt = Date.now();
        const req: MarrakechClientMessage = {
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
        this.handleHostMessage(raw as MarrakechHostMessage, true);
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
    return Boolean(this.conn?.open || this.relay?.open);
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

  private handleHostMessage(msg: MarrakechHostMessage, viaRelay: boolean): void {
    switch (msg.type) {
      case 'PONG':
        break;
      case 'JOIN_ACCEPTED':
        this.clearConnectTimers();
        this.clearReconnectTimer();
        this.currentAttemptJoined = true;
        this.hasEverJoined = true;
        this.reconnectAttempt = 0;
        this.playerId = msg.playerId;
        this.callbacks.onAssignedPlayerId?.(msg.playerId);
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
        break;
      case 'JOIN_REJECTED':
        this.clearConnectTimers();
        this.explicitClose = true;
        this.callbacks.onStatusChange('error', msg.reason);
        this.callbacks.onActionError(msg.reason);
        this.cleanupAll();
        break;
      case 'STATE_UPDATE':
        this.callbacks.onStateChange(msg.state);
        break;
      case 'ACTION_ERROR':
        this.callbacks.onActionError(msg.message);
        break;
      case 'HOST_CLOSED':
        this.clearConnectTimers();
        this.explicitClose = true;
        this.callbacks.onStatusChange('disconnected', msg.reason);
        this.callbacks.onHostClosed(msg.reason, false);
        this.cleanupAll();
        break;
    }
  }

  private sendRaw(msg: MarrakechClientMessage): boolean {
    if (this.relay && this.relay.open) {
      return this.relay.send(msg);
    }
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private send(msg: MarrakechClientMessage): void {
    if (!this.sendRaw(msg)) {
      this.callbacks.onActionError('Koneksi ke Host sedang menyambung ulang...');
      this.reconnectNow();
    }
  }

  public chooseDirection(dir: Direction): void {
    this.send({ type: 'CHOOSE_DIRECTION', dir });
  }

  public rollDice(): void {
    this.send({ type: 'ROLL_DICE' });
  }

  public placeRug(cell1: Coord, cell2: Coord): void {
    this.send({ type: 'PLACE_RUG', cell1, cell2 });
  }

  public suspendForUnload(): void {
    this.destroyed = true;
    this.explicitClose = true;
    this.cleanupAll();
  }

  public leaveRoom(): void {
    this.destroyed = true;
    this.explicitClose = true;
    this.sendRaw({ type: 'LEAVE_ROOM' });
    this.cleanupAll();
  }

  private cleanupConnectionOnly(): void {
    this.clearConnectTimers();
    this.stopHeartbeat();
    if (this.relay) {
      this.relay.close();
      this.relay = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // abaikan
      }
      this.conn = null;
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
