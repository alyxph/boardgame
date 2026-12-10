import Peer, { type DataConnection } from 'peerjs';
import type {
  ClientMessage,
  ConnectionStatus,
  HostGameState,
  HostMessage,
  SanitizedGameState,
  SequenceWinMode,
  TeamColor,
} from '../types/game';
import {
  addBotPlayer,
  addOrReconnectPlayer,
  autoBalanceTeams,
  createInitialHostState,
  exchangeDeadCard,
  markPlayerDisconnected,
  passTurn,
  playCard,
  removeBotPlayer,
  resetToWaitingRoom,
  sanitizeStateForPlayer,
  selectPlayerTeam,
  setTeamCount,
  setWinMode,
  startGame,
} from '../game/rules';
import { chooseBotAction } from '../game/botAi';
import { RelayHostChannel, type PeerLink } from './mqttRelay';
import { generateRoomCode, PEER_CONFIG, roomCodeToPeerId } from './roomCode';

interface PeerEntry {
  link: PeerLink;
  playerId: string | null;
  lastSeenAt: number;
}

export interface HostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: SanitizedGameState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: HostGameState) => void;
}

const HOST_REBIND_DELAYS_MS = [1500, 2500, 4000, 6000, 8000, 10000, 10000, 12000] as const;
const HOST_VERIFY_TIMEOUT_MS = 3500;
const RELAY_SWEEP_INTERVAL_MS = 10000;
const RELAY_PEER_TIMEOUT_MS = 18000;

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

/**
 * Host-Authoritative Hybrid controller (PeerJS WebRTC + WSS Relay fallback).
 * Klien di jaringan yang sama terhubung langsung via P2P, sedangkan klien dari jaringan/ISP
 * berbeda (CGNAT/Symmetric NAT) otomatis tersambung mulus melalui WSS Relay.
 */
export class SequencePeerHost {
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private state: HostGameState | null = null;
  private hostPlayerId = '';
  private callbacks: HostCallbacks;
  private destroyed = false;
  private offlineOnly = false;
  private rebindAttempt = 0;
  private roomActivated = false;

  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: HostCallbacks) {
    this.callbacks = callbacks;
  }

  public start(
    hostPlayerId: string,
    hostName: string,
    initialBotCount: 0 | 1 | 2 = 0,
  ): void {
    this.destroyed = false;
    this.offlineOnly = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room online...');

    const roomCode = generateRoomCode();
    let initialState = createInitialHostState(roomCode, {
      id: hostPlayerId,
      name: hostName.trim().slice(0, 20),
    });
    for (let i = 0; i < initialBotCount; i++) {
      const added = addBotPlayer(initialState);
      if (!added.error) {
        initialState = added.state;
      }
    }
    this.state = initialState;

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  /**
   * Mode lawan bot sepenuhnya offline: tanpa PeerJS/relay sehingga tetap bisa dimainkan tanpa internet.
   */
  public startBotMatch(
    hostPlayerId: string,
    hostName: string,
    initialBotCount: 0 | 1 | 2 = 1,
  ): void {
    this.destroyed = false;
    this.offlineOnly = true;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    let initialState = createInitialHostState('MODE-BOT', {
      id: hostPlayerId,
      name: hostName.trim().slice(0, 20),
    });
    for (let i = 0; i < initialBotCount; i++) {
      const added = addBotPlayer(initialState);
      if (!added.error) {
        initialState = added.state;
      }
    }
    this.state = initialState;

    this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
    this.broadcastState();
  }

  /**
   * Membuka kembali room yang sama dari snapshot tersimpan (misal setelah tab/PWA Host reload).
   */
  public resumeFromSavedState(hostPlayerId: string, savedState: HostGameState): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    const hasHumanClients = savedState.players.some((p) => !p.isHost && !p.isBot);
    if (savedState.roomCode === 'MODE-BOT' || (!hasHumanClients && savedState.phase !== 'waiting')) {
      this.offlineOnly = true;
      this.state = {
        ...savedState,
        winMode: savedState.winMode ?? 'target',
        finishReason: savedState.finishReason ?? null,
        players: savedState.players.map((p) =>
          p.isHost || p.isBot ? { ...p, connected: true } : p,
        ),
      };
      this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
      this.broadcastState();
      return;
    }

    this.offlineOnly = false;
    const normalizedPlayers = savedState.players.map((p) =>
      p.isHost || p.isBot ? { ...p, connected: true } : { ...p, connected: false },
    );
    this.state = {
      ...savedState,
      winMode: savedState.winMode ?? 'target',
      finishReason: savedState.finishReason ?? null,
      players: normalizedPlayers,
    };

    this.callbacks.onStateChange(sanitizeStateForPlayer(this.state, this.hostPlayerId));
    this.scheduleBotTurnIfNeeded();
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

    this.relay = new RelayHostChannel('sequence', roomCode, {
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
        this.handleClientMessage(entry, raw as ClientMessage);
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

    const peer = new Peer(roomCodeToPeerId(roomCode), { config: PEER_CONFIG });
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

    // Jika Relay Online aktif, room tetap online dan dapat diakses klien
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
      this.handleClientMessage(entry, raw as ClientMessage);
    });

    conn.on('close', () => {
      this.handlePeerDisconnect(link.id);
    });

    conn.on('error', () => {
      this.handlePeerDisconnect(link.id);
    });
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
        this.state = markPlayerDisconnected(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: HostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: ClientMessage): void {
    if (!this.state) return;
    if (msg.type === 'PING') {
      this.sendToEntry(entry, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const result = addOrReconnectPlayer(this.state, msg.playerId, msg.name);
      if (result.error) {
        this.sendToEntry(entry, { type: 'JOIN_REJECTED', reason: result.error });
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
      this.state = result.state;
      this.sendToEntry(entry, {
        type: 'JOIN_ACCEPTED',
        playerId: msg.playerId,
        state: sanitizeStateForPlayer(this.state, msg.playerId),
      });
      this.broadcastState();
      return;
    }

    const playerId = entry.playerId;
    if (!playerId) {
      this.sendToEntry(entry, {
        type: 'ACTION_ERROR',
        message: 'Anda belum terdaftar di room ini.',
      });
      return;
    }

    switch (msg.type) {
      case 'SELECT_TEAM': {
        const res = selectPlayerTeam(this.state, playerId, msg.team);
        if (res.error) {
          this.sendToEntry(entry, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'PLAY_CARD': {
        const res = playCard(this.state, playerId, msg.cardId, msg.row, msg.col);
        if (res.error) {
          this.sendToEntry(entry, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'EXCHANGE_DEAD_CARD': {
        const res = exchangeDeadCard(this.state, playerId, msg.cardId);
        if (res.error) {
          this.sendToEntry(entry, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'PASS_TURN': {
        const res = passTurn(this.state, playerId);
        if (res.error) {
          this.sendToEntry(entry, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'LEAVE_ROOM': {
        this.handlePeerDisconnect(entry.link.id);
        break;
      }
    }
  }

  private broadcastState(): void {
    if (!this.state) return;
    this.callbacks.onHostStatePersist?.(this.state);
    this.callbacks.onStateChange(sanitizeStateForPlayer(this.state, this.hostPlayerId));

    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, {
          type: 'STATE_UPDATE',
          state: sanitizeStateForPlayer(this.state, entry.playerId),
        });
      }
    }

    this.scheduleBotTurnIfNeeded();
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

  private scheduleBotTurnIfNeeded(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;

    const activePlayer = this.state.players[this.state.currentTurnIndex];
    if (!activePlayer || !activePlayer.isBot) return;

    const botId = activePlayer.id;
    this.botTimer = setTimeout(() => {
      this.executeBotTurn(botId);
    }, 700);
  }

  private executeBotTurn(botId: string): void {
    if (this.destroyed || !this.state || this.state.phase !== 'playing') return;
    const activePlayer = this.state.players[this.state.currentTurnIndex];
    if (!activePlayer || !activePlayer.isBot || activePlayer.id !== botId) return;

    const decision = chooseBotAction(this.state, botId);
    let result: { state: HostGameState; error?: string };

    if (decision.type === 'EXCHANGE_DEAD_CARD') {
      result = exchangeDeadCard(this.state, botId, decision.cardId);
    } else if (decision.type === 'PLAY_CARD') {
      result = playCard(this.state, botId, decision.cardId, decision.row, decision.col);
    } else {
      result = passTurn(this.state, botId);
    }

    if (!result.error) {
      this.state = result.state;
      this.broadcastState();
    }
  }

  // --- Aksi lokal oleh Host ---

  public hostAddBot(): void {
    if (!this.state) return;
    const res = addBotPlayer(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostRemoveBot(botId: string): void {
    if (!this.state) return;
    const res = removeBotPlayer(this.state, botId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostSelectTeam(team: TeamColor): void {
    if (!this.state) return;
    const res = selectPlayerTeam(this.state, this.hostPlayerId, team);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostSetTeamCount(teamCount: 2 | 3): void {
    if (!this.state) return;
    const res = setTeamCount(this.state, teamCount);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostSetWinMode(winMode: SequenceWinMode): void {
    if (!this.state) return;
    const res = setWinMode(this.state, winMode);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostAutoBalanceTeams(): void {
    if (!this.state) return;
    this.state = autoBalanceTeams(this.state);
    this.broadcastState();
  }

  public hostStartGame(): void {
    if (!this.state) return;
    const res = startGame(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostPlayCard(cardId: string, row: number, col: number): void {
    if (!this.state) return;
    const res = playCard(this.state, this.hostPlayerId, cardId, row, col);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostExchangeDeadCard(cardId: string): void {
    if (!this.state) return;
    const res = exchangeDeadCard(this.state, this.hostPlayerId, cardId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostPassTurn(): void {
    if (!this.state) return;
    const res = passTurn(this.state, this.hostPlayerId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostReturnToWaitingRoom(): void {
    if (!this.state) return;
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    this.state = resetToWaitingRoom(this.state);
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
