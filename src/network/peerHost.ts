import Peer, { type DataConnection } from 'peerjs';
import type {
  ClientMessage,
  ConnectionStatus,
  HostGameState,
  HostMessage,
  SanitizedGameState,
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
  startGame,
} from '../game/rules';
import { chooseBotAction } from '../game/botAi';
import { generateRoomCode, PEER_CONFIG, roomCodeToPeerId } from './roomCode';

interface PeerEntry {
  conn: DataConnection;
  playerId: string | null;
}

export interface HostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: SanitizedGameState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: HostGameState) => void;
}

const HOST_REBIND_DELAYS_MS = [1500, 2500, 4000, 6000, 8000, 10000, 10000, 12000] as const;
const HOST_VERIFY_TIMEOUT_MS = 3500;

/**
 * Host-Authoritative PeerJS controller (topologi Star).
 * Memisahkan state permainan dari koneksi signaling PeerJS sehingga apabila HP Host
 * terkunci/jaringan putus, state & kode room tetap utuh dan Host otomatis mengikat ulang Peer ID yang sama.
 */
export class SequencePeerHost {
  private peer: Peer | null = null;
  private peers = new Map<string, PeerEntry>();
  private state: HostGameState | null = null;
  private hostPlayerId = '';
  private callbacks: HostCallbacks;
  private destroyed = false;
  private rebindAttempt = 0;

  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: HostCallbacks) {
    this.callbacks = callbacks;
  }

  public start(
    hostPlayerId: string,
    hostName: string,
    initialBotCount: 0 | 1 | 2 = 0,
    attempt = 0,
  ): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.callbacks.onStatusChange('connecting', 'Membuat room P2P...');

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

    const peerId = roomCodeToPeerId(roomCode);
    const peer = new Peer(peerId, { config: PEER_CONFIG });
    this.peer = peer;
    this.attachLifecycleListeners();

    peer.on('open', () => {
      if (this.destroyed) {
        peer.destroy();
        return;
      }
      this.state = initialState;
      this.rebindAttempt = 0;
      this.callbacks.onStatusChange('connected', `Room ${roomCode} aktif`);
      this.broadcastState();
    });

    this.attachPeerListeners(peer, () => {
      if (attempt < 5) {
        peer.destroy();
        this.start(hostPlayerId, hostName, initialBotCount, attempt + 1);
        return true;
      }
      return false;
    });
  }

  /**
   * Membuka kembali room yang sama dari snapshot tersimpan (misal setelah tab/PWA Host reload).
   */
  public resumeFromSavedState(hostPlayerId: string, savedState: HostGameState): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;

    const normalizedPlayers = savedState.players.map((p) =>
      p.isHost || p.isBot ? { ...p, connected: true } : { ...p, connected: false },
    );
    this.state = {
      ...savedState,
      players: normalizedPlayers,
    };

    // Segera render state lokal agar Host bisa langsung melihat papan & skor
    this.callbacks.onStateChange(sanitizeStateForPlayer(this.state, this.hostPlayerId));
    this.scheduleBotTurnIfNeeded();
    this.attachLifecycleListeners();
    this.bindPeerForExistingState();
  }

  public reconnectHostNow(): void {
    if (this.destroyed || !this.state) return;
    this.rebindAttempt = 0;
    this.clearRebindTimers();
    this.bindPeerForExistingState();
  }

  private bindPeerForExistingState(): void {
    if (this.destroyed || !this.state) return;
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
    this.callbacks.onStatusChange(
      'connecting',
      this.rebindAttempt > 0
        ? `Menyambung ulang room ${roomCode} (${this.rebindAttempt}/${HOST_REBIND_DELAYS_MS.length})...`
        : `Menyambung ke server room ${roomCode}...`,
    );

    const peer = new Peer(roomCodeToPeerId(roomCode), { config: PEER_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) {
        peer.destroy();
        return;
      }
      this.rebindAttempt = 0;
      this.clearRebindTimers();
      this.callbacks.onStatusChange('connected', `Room ${roomCode} aktif kembali`);
    });

    this.attachPeerListeners(peer, () => false);
  }

  private schedulePeerRebind(reason: string): void {
    if (this.destroyed || !this.state) return;
    if (this.rebindTimer) return;

    if (this.rebindAttempt >= HOST_REBIND_DELAYS_MS.length) {
      this.callbacks.onStatusChange(
        'disconnected',
        `${reason} Ketuk "Sambung Ulang" untuk mengaktifkan room kembali.`,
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
      this.bindPeerForExistingState();
    }, delay);
  }

  private verifyOrRebindPeer(): void {
    if (this.destroyed || !this.state) return;
    if (!this.peer || this.peer.destroyed) {
      this.reconnectHostNow();
      return;
    }
    if (this.peer.disconnected || !this.peer.open) {
      this.callbacks.onStatusChange(
        'connecting',
        `Memulihkan room ${this.state.roomCode}...`,
      );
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
          this.bindPeerForExistingState();
        } else {
          this.callbacks.onStatusChange('connected', `Room ${this.state.roomCode} aktif`);
        }
      }, HOST_VERIFY_TIMEOUT_MS);
    }
  }

  private attachPeerListeners(peer: Peer, onInitialUnavailableId: () => boolean): void {
    peer.on('connection', (conn) => {
      if (this.destroyed) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    peer.on('disconnected', () => {
      if (this.destroyed) return;
      if (this.state) {
        this.verifyOrRebindPeer();
      }
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      const errType = (err as { type?: string }).type;

      // Sebelum room terbuat, retry dengan kode room baru jika ID tabrakan
      if (!this.state && errType === 'unavailable-id' && onInitialUnavailableId()) {
        return;
      }

      // Setelah room aktif, JANGAN pernah reset state — selalu rebind Peer ID room yang sama
      if (this.state) {
        this.schedulePeerRebind(
          errType === 'unavailable-id'
            ? `Menunggu server melepaskan room ${this.state.roomCode}`
            : 'Koneksi server room terputus',
        );
        return;
      }

      this.callbacks.onStatusChange('error', 'Gagal membuat room.');
      this.callbacks.onError(
        errType === 'network' || errType === 'server-error'
          ? 'Gagal terhubung ke server signaling PeerJS. Periksa koneksi internet Anda.'
          : `Kesalahan jaringan Host: ${err.message || errType || 'tidak diketahui'}`,
      );
    });
  }

  private handleLifecycleResume = (): void => {
    if (this.destroyed || !this.state) return;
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
    this.peers.set(conn.peer, { conn, playerId: null });

    conn.on('data', (raw) => {
      if (!this.state || !raw || typeof raw !== 'object') return;
      this.handleClientMessage(conn, raw as ClientMessage);
    });

    conn.on('close', () => {
      this.handlePeerDisconnect(conn.peer);
    });

    conn.on('error', () => {
      this.handlePeerDisconnect(conn.peer);
    });
  }

  private handlePeerDisconnect(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.peers.delete(peerId);

    if (entry.playerId && this.state) {
      const stillConnectedElsewhere = Array.from(this.peers.values()).some(
        (p) => p.playerId === entry.playerId && p.conn.open,
      );
      if (!stillConnectedElsewhere) {
        this.state = markPlayerDisconnected(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToConn(conn: DataConnection, msg: HostMessage): void {
    if (conn.open) {
      try {
        conn.send(msg);
      } catch {
        // abaikan jika kanal baru saja tertutup
      }
      return;
    }
    // Jika pesan datang tepat sebelum event 'open' selesai di sisi Host, antrekan 1 kali
    conn.once('open', () => {
      try {
        conn.send(msg);
      } catch {
        // abaikan
      }
    });
  }

  private handleClientMessage(conn: DataConnection, msg: ClientMessage): void {
    if (!this.state) return;
    if (msg.type === 'PING') {
      this.sendToConn(conn, { type: 'PONG' });
      return;
    }

    const entry = this.peers.get(conn.peer);
    if (!entry) return;

    if (msg.type === 'JOIN_REQUEST') {
      const result = addOrReconnectPlayer(this.state, msg.playerId, msg.name);
      if (result.error) {
        this.sendToConn(conn, { type: 'JOIN_REJECTED', reason: result.error });
        setTimeout(() => conn.close(), 150);
        return;
      }

      for (const [oldPeerId, oldEntry] of this.peers.entries()) {
        if (oldPeerId !== conn.peer && oldEntry.playerId === msg.playerId) {
          this.peers.delete(oldPeerId);
          oldEntry.conn.close();
        }
      }

      entry.playerId = msg.playerId;
      this.state = result.state;
      this.sendToConn(conn, {
        type: 'JOIN_ACCEPTED',
        playerId: msg.playerId,
        state: sanitizeStateForPlayer(this.state, msg.playerId),
      });
      this.broadcastState();
      return;
    }

    const playerId = entry.playerId;
    if (!playerId) {
      this.sendToConn(conn, {
        type: 'ACTION_ERROR',
        message: 'Anda belum terdaftar di room ini.',
      });
      return;
    }

    switch (msg.type) {
      case 'SELECT_TEAM': {
        const res = selectPlayerTeam(this.state, playerId, msg.team);
        if (res.error) {
          this.sendToConn(conn, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'PLAY_CARD': {
        const res = playCard(this.state, playerId, msg.cardId, msg.row, msg.col);
        if (res.error) {
          this.sendToConn(conn, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'EXCHANGE_DEAD_CARD': {
        const res = exchangeDeadCard(this.state, playerId, msg.cardId);
        if (res.error) {
          this.sendToConn(conn, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'PASS_TURN': {
        const res = passTurn(this.state, playerId);
        if (res.error) {
          this.sendToConn(conn, { type: 'ACTION_ERROR', message: res.error });
          return;
        }
        this.state = res.state;
        this.broadcastState();
        break;
      }
      case 'LEAVE_ROOM': {
        conn.close();
        this.handlePeerDisconnect(conn.peer);
        break;
      }
    }
  }

  private broadcastState(): void {
    if (!this.state) return;
    this.callbacks.onHostStatePersist?.(this.state);
    this.callbacks.onStateChange(sanitizeStateForPlayer(this.state, this.hostPlayerId));

    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.conn.open) {
        this.sendToConn(entry.conn, {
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
      try {
        entry.conn.close();
      } catch {
        // abaikan
      }
    }
    this.peers.clear();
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
        this.sendToConn(entry.conn, {
          type: 'HOST_CLOSED',
          reason: 'Host telah keluar dan menutup room.',
        });
        entry.conn.close();
      } catch {
        // abaikan kesalahan saat menutup koneksi
      }
    }
    this.peers.clear();
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.state = null;
  }
}
