import Peer, { type DataConnection } from 'peerjs';
import type { ConnectionStatus } from '../../types/game';
import {
  RelayClientChannel,
  RelayHostChannel,
  type PeerLink,
} from '../../network/mqttRelay';
import {
  PEER_CONFIG,
  generateRoomCode,
  normalizeRoomCode,
} from '../../network/roomCode';
import { chooseCheckersBotMove } from './botAI';
import {
  applyCheckersStep,
  applyCheckersTimeout,
  createWaitingCheckersState,
  joinCheckersPlayer,
  markCheckersPlayerDisconnected,
  offerCheckersDraw,
  resignCheckersGame,
  respondCheckersDraw,
  restartCheckersRematch,
  setCheckersForcedCapture,
  startCheckersGame,
  updateCheckersSettings,
} from './checkersEngine';
import type {
  CheckersClientMessage,
  CheckersHostMessage,
  CheckersSettings,
  CheckersState,
  Coord,
} from './types';

const CHK_PEER_PREFIX = 'checkers-p2p-';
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

export function generateCheckersRoomCode(): string {
  return generateRoomCode();
}

export function normalizeCheckersRoomCode(raw: string): string {
  return normalizeRoomCode(raw);
}

export function checkersRoomCodeToPeerId(roomCode: string): string {
  return `${CHK_PEER_PREFIX}${normalizeCheckersRoomCode(roomCode)}`;
}

export function buildCheckersShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'checkers');
  url.searchParams.set('room', roomCode);
  return url.toString();
}

interface PeerEntry {
  link: PeerLink;
  playerId: string | null;
  lastSeenAt: number;
}

export interface CheckersHostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: CheckersState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: CheckersState) => void;
}

export interface CheckersClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: CheckersState) => void;
  onAssignedPlayerId?: (playerId: string) => void;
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

export class CheckersPeerHost {
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private state: CheckersState | null = null;
  private hostPlayerId = '';
  private callbacks: CheckersHostCallbacks;
  private destroyed = false;
  private offlineOnly = false;
  private rebindAttempt = 0;
  private roomActivated = false;

  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: CheckersHostCallbacks) {
    this.callbacks = callbacks;
  }

  public startBotWaitingRoom(hostPlayerId: string, hostName: string): void {
    this.destroyed = false;
    this.offlineOnly = true;
    this.hostPlayerId = hostPlayerId;

    this.state = createWaitingCheckersState(
      'MODE-BOT',
      hostPlayerId,
      hostName,
      true,
    );
    this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
    this.broadcastState();
  }

  public startP2P(hostPlayerId: string, hostName: string): void {
    this.destroyed = false;
    this.offlineOnly = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room Checkers...');

    const roomCode = generateCheckersRoomCode();
    this.state = createWaitingCheckersState(roomCode, hostPlayerId, hostName, false);

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: CheckersState): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    const hasHumanClients = savedState.players.some((p) => !p.isHost && !p.isBot);
    if (savedState.roomCode === 'MODE-BOT' || (!hasHumanClients && savedState.phase !== 'waiting')) {
      this.offlineOnly = true;
      this.state = savedState;
      this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
      this.broadcastState();
      return;
    }

    this.offlineOnly = false;
    this.state = {
      ...savedState,
      players: savedState.players.map((p) =>
        p.isHost || p.isBot ? { ...p, connected: true } : { ...p, connected: false },
      ),
    };

    this.callbacks.onStateChange(this.state);
    this.scheduleTurnSideEffects();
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
    this.relay = new RelayHostChannel('checkers', roomCode, {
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
        this.handleClientMessage(entry, raw as CheckersClientMessage);
      },
    });
  }

  private startRelaySweep(): void {
    if (this.relaySweepTimer) clearInterval(this.relaySweepTimer);
    this.relaySweepTimer = setInterval(() => {
      if (this.destroyed || !this.state || this.offlineOnly) return;
      const now = Date.now();
      for (const [linkId, entry] of this.peers.entries()) {
        if (entry.link.isRelay && now - entry.lastSeenAt > RELAY_PEER_TIMEOUT_MS) {
          this.handlePeerDisconnect(linkId);
        }
      }
    }, RELAY_SWEEP_INTERVAL_MS);
  }

  private bindPeerForExistingState(isInitialBind: boolean): void {
    if (this.destroyed || !this.state || this.offlineOnly) return;
    const roomCode = this.state.roomCode;

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // abaikan
      }
      this.peer = null;
    }

    const peer = new Peer(checkersRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) {
        peer.destroy();
        return;
      }
      this.rebindAttempt = 0;
      this.activateRoomIfNeeded(roomCode);
    });

    peer.on('connection', (conn) => this.attachConnection(conn));

    peer.on('disconnected', () => {
      if (this.destroyed || this.offlineOnly) return;
      this.scheduleHostRebind(isInitialBind, 'Koneksi Host terputus.');
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.offlineOnly) return;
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
    if (this.destroyed || this.offlineOnly) return;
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
    if (this.destroyed || !this.state || this.offlineOnly) return;
    this.relay?.ensureConnected();

    if (!this.peer || this.peer.destroyed || this.peer.disconnected) {
      this.bindPeerForExistingState(false);
      return;
    }

    if (this.verifyTimer) clearTimeout(this.verifyTimer);
    this.verifyTimer = setTimeout(() => {
      this.verifyTimer = null;
      if (this.destroyed || this.offlineOnly) return;
      if (!this.peer || this.peer.destroyed || this.peer.disconnected) {
        this.bindPeerForExistingState(false);
      }
    }, HOST_VERIFY_TIMEOUT_MS);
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
      this.handleClientMessage(entry, raw as CheckersClientMessage);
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
      const stillConnected = Array.from(this.peers.values()).some(
        (p) => p.playerId === entry.playerId && p.link.open,
      );
      if (!stillConnected) {
        this.state = markCheckersPlayerDisconnected(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: CheckersHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: CheckersClientMessage): void {
    if (!this.state) return;

    if (msg.type === 'PING') {
      this.sendToEntry(entry, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const res = joinCheckersPlayer(this.state, msg.playerId, msg.name);
      if (res.error) {
        this.sendToEntry(entry, { type: 'JOIN_REJECTED', reason: res.error });
        setTimeout(() => entry.link.close(), 150);
        return;
      }

      for (const [oldId, oldEntry] of this.peers.entries()) {
        if (oldId !== entry.link.id && oldEntry.playerId === msg.playerId) {
          this.peers.delete(oldId);
          oldEntry.link.close();
        }
      }

      entry.playerId = msg.playerId;
      this.state = res.state;
      this.sendToEntry(entry, {
        type: 'JOIN_ACCEPTED',
        playerId: msg.playerId,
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

    if (msg.type === 'LEAVE_ROOM') {
      this.handlePeerDisconnect(entry.link.id);
      return;
    }

    let res: { state: CheckersState; error?: string } | null = null;
    switch (msg.type) {
      case 'MAKE_MOVE':
        res = applyCheckersStep(this.state, playerId, msg.from, msg.to, Date.now());
        break;
      case 'OFFER_DRAW':
        res = offerCheckersDraw(this.state, playerId);
        break;
      case 'RESPOND_DRAW':
        res = respondCheckersDraw(this.state, playerId, msg.accept);
        break;
      case 'RESIGN':
        res = resignCheckersGame(this.state, playerId);
        break;
      case 'REQUEST_REMATCH':
        if (this.state.phase === 'finished') {
          this.state = restartCheckersRematch(this.state, Date.now());
          this.broadcastState();
        }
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
    this.scheduleTurnSideEffects();
  }

  private clearTurnSideEffects(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
  }

  private scheduleTurnSideEffects(): void {
    this.clearTurnSideEffects();
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;

    // Timer batas waktu giliran
    if (this.state.turnEndsAt !== null) {
      const remainingMs = Math.max(50, this.state.turnEndsAt - Date.now());
      this.turnTimer = setTimeout(() => {
        if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
        const timedOut = applyCheckersTimeout(this.state, Date.now());
        if (timedOut !== this.state) {
          this.state = timedOut;
          this.broadcastState();
        }
      }, remainingMs);
    }

    // Jadwal langkah Bot AI
    const activePlayer = this.state.players.find(
      (p) => p.color === this.state?.currentTurn,
    );
    if (!activePlayer || !activePlayer.isBot) return;

    const botId = activePlayer.id;
    const delayMs = this.state.multiJump ? 420 : 520;
    this.botTimer = setTimeout(() => {
      if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
      const move = chooseCheckersBotMove(this.state);
      if (!move) return;

      const res = applyCheckersStep(
        this.state,
        botId,
        move.from,
        move.to,
        Date.now(),
      );
      if (!res.error) {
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
    this.clearTurnSideEffects();
    if (this.relaySweepTimer) {
      clearInterval(this.relaySweepTimer);
      this.relaySweepTimer = null;
    }
    this.clearRebindTimers();
  }

  // --- Aksi Lokal Host ---

  public hostUpdateSettings(partial: Partial<CheckersSettings>): void {
    if (!this.state) return;
    this.state = updateCheckersSettings(this.state, partial);
    this.broadcastState();
  }

  public hostSetForcedCapture(enabled: boolean): void {
    if (!this.state) return;
    const next = setCheckersForcedCapture(this.state, enabled);
    if (next === this.state) return;
    this.state = next;
    this.broadcastState();
  }

  public hostStartGame(): void {
    if (!this.state) return;
    const res = startCheckersGame(this.state, Date.now());
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostMakeMove(from: Coord, to: Coord): void {
    if (!this.state) return;
    const res = applyCheckersStep(this.state, this.hostPlayerId, from, to, Date.now());
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostOfferDraw(): void {
    if (!this.state) return;
    const res = offerCheckersDraw(this.state, this.hostPlayerId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostRespondDraw(accept: boolean): void {
    if (!this.state) return;
    const res = respondCheckersDraw(this.state, this.hostPlayerId, accept);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostResign(): void {
    if (!this.state) return;
    const res = resignCheckersGame(this.state, this.hostPlayerId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostRequestRematch(): void {
    if (!this.state) return;
    this.state = restartCheckersRematch(this.state, Date.now());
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

export class CheckersPeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private relay: RelayClientChannel | null = null;
  private callbacks: CheckersClientCallbacks;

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

  constructor(callbacks: CheckersClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(
    rawRoomCode: string,
    playerId: string,
    playerName: string,
    options?: { autoReconnect?: boolean },
  ): void {
    const roomCode = normalizeCheckersRoomCode(rawRoomCode);
    if (!roomCode) {
      this.callbacks.onStatusChange('error', 'Kode room tidak valid.');
      this.callbacks.onActionError('Masukkan kode room 4 angka yang valid (misal: 4821).');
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
    const hostPeerId = checkersRoomCodeToPeerId(this.roomCode);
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
        this.handleHostMessage(raw as CheckersHostMessage, false);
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

    const relay = new RelayClientChannel('checkers', this.roomCode, {
      onOpen: () => {
        if (this.destroyed || this.explicitClose) {
          relay.close();
          return;
        }
        this.lastPongAt = Date.now();
        const req: CheckersClientMessage = {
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
        this.handleHostMessage(raw as CheckersHostMessage, true);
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

  private handleHostMessage(msg: CheckersHostMessage, viaRelay: boolean): void {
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

  private sendRaw(msg: CheckersClientMessage): boolean {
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

  private send(msg: CheckersClientMessage): void {
    if (!this.sendRaw(msg)) {
      this.callbacks.onActionError('Koneksi ke Host sedang menyambung ulang...');
      this.reconnectNow();
    }
  }

  public makeMove(from: Coord, to: Coord): void {
    this.send({ type: 'MAKE_MOVE', from, to });
  }

  public offerDraw(): void {
    this.send({ type: 'OFFER_DRAW' });
  }

  public respondDraw(accept: boolean): void {
    this.send({ type: 'RESPOND_DRAW', accept });
  }

  public resign(): void {
    this.send({ type: 'RESIGN' });
  }

  public requestRematch(): void {
    this.send({ type: 'REQUEST_REMATCH' });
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
