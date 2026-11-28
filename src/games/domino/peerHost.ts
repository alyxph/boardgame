import Peer, { type DataConnection } from 'peerjs';
import type { ConnectionStatus } from '../../types/game';
import { RelayHostChannel, type PeerLink } from '../../network/mqttRelay';
import { PEER_CONFIG, normalizeRoomCode } from '../../network/roomCode';
import { chooseDominoBotAction } from './botAi';
import {
  addDominoBot,
  applyDrawTile,
  applyPassTurn,
  applyPlayTile,
  createInitialDominoHostState,
  fillEmptySeatsWithBots,
  joinDominoPlayer,
  markDominoPlayerDisconnected,
  removeDominoBot,
  resetDominoToWaiting,
  sanitizeDominoStateForPlayer,
  startDominoMatch,
  startNextDominoRound,
  toggleDominoPlayerTeam,
  updateDominoSettings,
} from './rules';
import type {
  DominoClientMessage,
  DominoHostMessage,
  DominoHostState,
  DominoMode,
  DominoSanitizedState,
  DominoSide,
} from './types';

const DOMINO_PEER_PREFIX = 'domino-p2p-';
const HOST_REBIND_DELAYS_MS = [1500, 2500, 4000, 6000, 8000, 10000, 10000, 12000] as const;
const HOST_VERIFY_TIMEOUT_MS = 3500;
const RELAY_SWEEP_INTERVAL_MS = 10000;
const RELAY_PEER_TIMEOUT_MS = 18000;

export function generateDominoRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `DOM-${num}`;
}

export function normalizeDominoRoomCode(raw: string): string {
  const cleaned = normalizeRoomCode(raw);
  if (cleaned.startsWith('SEQ-')) {
    return `DOM-${cleaned.slice(4)}`;
  }
  if (/^DOM\d{4}$/.test(cleaned)) {
    return `DOM-${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function dominoRoomCodeToPeerId(roomCode: string): string {
  return `${DOMINO_PEER_PREFIX}${normalizeDominoRoomCode(roomCode)}`;
}

export function buildDominoShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'domino');
  url.searchParams.set('room', roomCode);
  return url.toString();
}

interface PeerEntry {
  link: PeerLink;
  playerId: string | null;
  lastSeenAt: number;
}

export interface DominoHostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: DominoSanitizedState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: DominoHostState) => void;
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

export class DominoPeerHost {
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private state: DominoHostState | null = null;
  private hostPlayerId = '';
  private callbacks: DominoHostCallbacks;
  private destroyed = false;
  private offlineOnly = false;
  private rebindAttempt = 0;
  private roomActivated = false;

  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: DominoHostCallbacks) {
    this.callbacks = callbacks;
  }

  public startQuickBotMatch(
    hostPlayerId: string,
    hostName: string,
    mode: DominoMode,
    totalPlayers: number,
    targetScore: number,
  ): void {
    this.destroyed = false;
    this.offlineOnly = true;
    this.hostPlayerId = hostPlayerId;

    const roomCode = generateDominoRoomCode();
    const initial = createInitialDominoHostState(
      roomCode,
      hostPlayerId,
      hostName,
      mode,
      targetScore,
    );
    const filled = fillEmptySeatsWithBots(
      initial,
      mode === 'team2v2' ? 4 : totalPlayers,
    );
    const started = startDominoMatch(filled);
    this.state = started.state;
    this.callbacks.onStatusChange(
      'connected',
      mode === 'team2v2' ? 'Mode Tim 2 vs 2 (vs Bot AI)' : 'Mode Solo vs Bot AI',
    );
    this.broadcastState();
  }

  public startP2P(
    hostPlayerId: string,
    hostName: string,
    mode: DominoMode,
    targetScore: number,
  ): void {
    this.destroyed = false;
    this.offlineOnly = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room Domino...');

    const roomCode = generateDominoRoomCode();
    this.state = createInitialDominoHostState(
      roomCode,
      hostPlayerId,
      hostName,
      mode,
      targetScore,
    );

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: DominoHostState): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    const hasHumanClients = savedState.players.some((p) => !p.isHost && !p.isBot);
    if (!hasHumanClients && savedState.phase !== 'waiting') {
      this.offlineOnly = true;
      this.state = savedState;
      this.callbacks.onStatusChange(
        'connected',
        savedState.mode === 'team2v2' ? 'Mode Tim 2 vs 2 (vs Bot AI)' : 'Mode Solo vs Bot AI',
      );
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

    this.callbacks.onStateChange(sanitizeDominoStateForPlayer(this.state, this.hostPlayerId));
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

    this.relay = new RelayHostChannel('domino', roomCode, {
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
        this.handleClientMessage(entry, raw as DominoClientMessage);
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

    const peer = new Peer(dominoRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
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
      this.handleClientMessage(entry, raw as DominoClientMessage);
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
        this.state = markDominoPlayerDisconnected(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: DominoHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: DominoClientMessage): void {
    if (!this.state) return;
    if (msg.type === 'PING') {
      this.sendToEntry(entry, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const res = joinDominoPlayer(this.state, msg.playerId, msg.name);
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
        state: sanitizeDominoStateForPlayer(this.state, activeId),
      });
      this.broadcastState();
      return;
    }

    const playerId = entry.playerId;
    if (!playerId) {
      this.sendToEntry(entry, { type: 'ACTION_ERROR', message: 'Belum terdaftar di room.' });
      return;
    }

    let res: { state: DominoHostState; error?: string } | null = null;
    switch (msg.type) {
      case 'PLAY_TILE':
        res = applyPlayTile(this.state, playerId, msg.tileId, msg.side);
        break;
      case 'DRAW_TILE':
        res = applyDrawTile(this.state, playerId);
        break;
      case 'PASS_TURN':
        res = applyPassTurn(this.state, playerId);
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
    this.callbacks.onStateChange(sanitizeDominoStateForPlayer(this.state, this.hostPlayerId));
    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, {
          type: 'STATE_UPDATE',
          state: sanitizeDominoStateForPlayer(this.state, entry.playerId),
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

    const currentPlayer = this.state.players.find(
      (p) => p.id === this.state?.currentTurnPlayerId,
    );
    if (!currentPlayer || !currentPlayer.isBot) return;

    const botId = currentPlayer.id;
    this.botTimer = setTimeout(() => {
      if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
      if (this.state.currentTurnPlayerId !== botId) return;

      const decision = chooseDominoBotAction(this.state, botId);
      const res =
        decision.type === 'play'
          ? applyPlayTile(this.state, botId, decision.tileId, decision.side)
          : decision.type === 'draw'
            ? applyDrawTile(this.state, botId)
            : applyPassTurn(this.state, botId);

      if (!res.error) {
        this.state = res.state;
        this.broadcastState();
      }
    }, 750);
  }

  // --- Aksi Lokal Host ---

  public hostAddBot(): void {
    if (!this.state) return;
    const res = addDominoBot(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostFillBots(targetCount: number = 4): void {
    if (!this.state) return;
    this.state = fillEmptySeatsWithBots(this.state, targetCount);
    this.broadcastState();
  }

  public hostRemoveBot(botId: string): void {
    if (!this.state) return;
    this.state = removeDominoBot(this.state, botId);
    this.broadcastState();
  }

  public hostToggleTeam(playerId: string): void {
    if (!this.state) return;
    this.state = toggleDominoPlayerTeam(this.state, playerId);
    this.broadcastState();
  }

  public hostUpdateSettings(settings: { mode?: DominoMode; targetScore?: number }): void {
    if (!this.state) return;
    this.state = updateDominoSettings(this.state, settings);
    this.broadcastState();
  }

  public hostStartMatch(): void {
    if (!this.state) return;
    const res = startDominoMatch(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostNextRound(): void {
    if (!this.state) return;
    const res = startNextDominoRound(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostPlayTile(tileId: string, side: DominoSide): void {
    if (!this.state) return;
    const res = applyPlayTile(this.state, this.hostPlayerId, tileId, side);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostDrawTile(): void {
    if (!this.state) return;
    const res = applyDrawTile(this.state, this.hostPlayerId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostPassTurn(): void {
    if (!this.state) return;
    const res = applyPassTurn(this.state, this.hostPlayerId);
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
      const started = startDominoMatch(resetDominoToWaiting(this.state));
      this.state = started.state;
    } else {
      this.state = resetDominoToWaiting(this.state);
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
