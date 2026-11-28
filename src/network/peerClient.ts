import Peer, { type DataConnection } from 'peerjs';
import type {
  ClientMessage,
  ConnectionStatus,
  HostMessage,
  SanitizedGameState,
  TeamColor,
} from '../types/game';
import { normalizeRoomCode, PEER_CONFIG, roomCodeToPeerId } from './roomCode';

export interface ClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: SanitizedGameState) => void;
  onActionError: (message: string) => void;
  onHostClosed: (reason: string, canRetry?: boolean) => void;
}

const CONNECT_TIMEOUT_MS = 20000;
const HEARTBEAT_INTERVAL_MS = 5000;
const STALE_TIMEOUT_MS = 13000;
const WAKE_VERIFY_TIMEOUT_MS = 4000;
const RECONNECT_DELAYS_MS = [1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 10000, 12000] as const;

/**
 * Client PeerJS controller dengan auto-reconnect, heartbeat PING/PONG,
 * dan deteksi bangun layar HP (visibilitychange / online).
 */
export class SequencePeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: ClientCallbacks;

  private roomCode = '';
  private playerId = '';
  private playerName = '';
  private autoReconnectInitial = false;

  private destroyed = false;
  private explicitClose = false;
  private hasEverJoined = false;
  private currentAttemptJoined = false;
  private reconnectAttempt = 0;
  private lastPongAt = 0;

  private connectTimer: ReturnType<typeof setTimeout> | null = null;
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
    playerName: string,
    options?: { autoReconnect?: boolean },
  ): void {
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (!roomCode) {
      this.callbacks.onStatusChange('error', 'Kode room tidak valid.');
      this.callbacks.onActionError('Masukkan kode room yang valid (misal: SEQ-4821).');
      return;
    }

    this.roomCode = roomCode;
    this.playerId = playerId;
    this.playerName = playerName.trim().slice(0, 20);
    this.autoReconnectInitial = Boolean(options?.autoReconnect);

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

    const hostPeerId = roomCodeToPeerId(this.roomCode);
    const isRetrying = this.hasEverJoined || this.reconnectAttempt > 0;
    this.callbacks.onStatusChange(
      'connecting',
      isRetrying
        ? `Menyambung ulang ke ${this.roomCode}...`
        : `Menghubungkan ke server P2P...`,
    );

    let peerOpened = false;
    let channelOpened = false;

    const peer = new Peer({ config: PEER_CONFIG });
    this.peer = peer;

    this.connectTimer = setTimeout(() => {
      if (!this.currentAttemptJoined && !this.destroyed && !this.explicitClose) {
        if (this.hasEverJoined || this.autoReconnectInitial) {
          this.scheduleReconnect(`Waktu koneksi ke ${this.roomCode} habis.`);
        } else {
          this.explicitClose = true;
          this.callbacks.onStatusChange('error', 'Waktu koneksi habis.');
          const detailReason = !peerOpened
            ? 'Gagal terhubung ke server signaling PeerJS. Periksa koneksi internet Anda.'
            : !channelOpened
              ? `Room ${this.roomCode} belum merespons atau jaringan (NAT/firewall) memblokir jalur P2P. Pastikan Host aktif dan tidak terkunci.`
              : `Host room ${this.roomCode} belum merespons permintaan masuk.`;
          this.callbacks.onActionError(detailReason);
          this.cleanupAll();
        }
      }
    }, CONNECT_TIMEOUT_MS);

    peer.on('open', () => {
      if (this.destroyed || this.explicitClose) {
        peer.destroy();
        return;
      }
      peerOpened = true;
      this.callbacks.onStatusChange(
        'connecting',
        isRetrying
          ? `Menyambung ulang jalur P2P ke ${this.roomCode}...`
          : `Membangun jalur P2P ke ${this.roomCode}...`,
      );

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
        channelOpened = true;
        this.callbacks.onStatusChange('connecting', `Masuk ke room ${this.roomCode}...`);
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
        this.handleHostMessage(raw as HostMessage);
      });

      conn.on('close', () => {
        this.clearConnectTimer();
        this.stopHeartbeat();
        if (this.destroyed || this.explicitClose) return;

        if (this.hasEverJoined || this.autoReconnectInitial) {
          this.scheduleReconnect('Koneksi ke Host terputus.');
        } else {
          this.explicitClose = true;
          this.callbacks.onStatusChange('error', 'Gagal bergabung.');
          this.callbacks.onActionError(
            `Gagal bergabung ke room ${this.roomCode}. Host tidak merespons.`,
          );
          this.cleanupAll();
        }
      });

      conn.on('error', () => {
        this.clearConnectTimer();
        this.stopHeartbeat();
        if (this.destroyed || this.explicitClose) return;

        if (this.hasEverJoined || this.autoReconnectInitial) {
          this.scheduleReconnect('Koneksi P2P terputus.');
        } else {
          this.explicitClose = true;
          this.callbacks.onStatusChange('error', 'Kesalahan koneksi P2P.');
          this.callbacks.onActionError(
            `Gagal terhubung ke room ${this.roomCode}. Periksa kode room dan koneksi internet.`,
          );
          this.cleanupAll();
        }
      });
    });

    peer.on('error', (err) => {
      this.clearConnectTimer();
      this.stopHeartbeat();
      if (this.destroyed || this.explicitClose) return;

      const errType = (err as { type?: string }).type;
      if (this.hasEverJoined || this.autoReconnectInitial) {
        this.scheduleReconnect(
          errType === 'peer-unavailable'
            ? `Menunggu Host ${this.roomCode} kembali aktif...`
            : 'Koneksi jaringan terputus.',
        );
        return;
      }

      this.explicitClose = true;
      if (errType === 'peer-unavailable') {
        this.callbacks.onStatusChange('error', 'Room tidak ditemukan.');
        this.callbacks.onActionError(
          `Room ${this.roomCode} tidak ditemukan. Pastikan Host sudah membuka room tersebut.`,
        );
      } else {
        this.callbacks.onStatusChange('error', 'Gagal terhubung.');
        this.callbacks.onActionError(
          `Kesalahan koneksi: ${err.message || errType || 'tidak diketahui'}`,
        );
      }
      this.cleanupAll();
    });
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

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastPongAt = Date.now();
    this.heartbeatInterval = setInterval(() => {
      if (this.destroyed || this.explicitClose) return;
      if (!this.conn || !this.conn.open) {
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

    // Jika sedang menunggu timer backoff atau terputus, langsung coba sambung ulang sekarang
    if (this.reconnectTimer || !this.conn || !this.conn.open) {
      this.reconnectNow();
      return;
    }

    // Jika socket terlihat terbuka pasca kunci layar, verifikasi dengan PING cepat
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

  private clearConnectTimer(): void {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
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

  private handleHostMessage(msg: HostMessage): void {
    switch (msg.type) {
      case 'PONG':
        break;
      case 'JOIN_ACCEPTED':
        this.clearConnectTimer();
        this.clearReconnectTimer();
        this.currentAttemptJoined = true;
        this.hasEverJoined = true;
        this.reconnectAttempt = 0;
        this.startHeartbeat();
        this.callbacks.onStatusChange('connected', `Terhubung ke ${msg.state.roomCode}`);
        this.callbacks.onStateChange(msg.state);
        break;
      case 'JOIN_REJECTED':
        this.clearConnectTimer();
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
        this.clearConnectTimer();
        this.explicitClose = true;
        this.callbacks.onStatusChange('disconnected', msg.reason);
        this.callbacks.onHostClosed(msg.reason, false);
        this.cleanupAll();
        break;
    }
  }

  private sendRaw(msg: ClientMessage): boolean {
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

  private send(msg: ClientMessage): void {
    if (!this.sendRaw(msg)) {
      this.callbacks.onActionError('Koneksi ke Host sedang menyambung ulang...');
      this.reconnectNow();
    }
  }

  public selectTeam(team: TeamColor): void {
    this.send({ type: 'SELECT_TEAM', team });
  }

  public playCard(cardId: string, row: number, col: number): void {
    this.send({ type: 'PLAY_CARD', cardId, row, col });
  }

  public exchangeDeadCard(cardId: string): void {
    this.send({ type: 'EXCHANGE_DEAD_CARD', cardId });
  }

  public passTurn(): void {
    this.send({ type: 'PASS_TURN' });
  }

  /**
   * Dipanggil saat tab di-refresh/ditutup mendadak: hentikan peer tanpa mengirim LEAVE_ROOM
   * agar sesi tersimpan bisa langsung reconnect otomatis saat tab dimuat ulang.
   */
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
    this.clearConnectTimer();
    this.stopHeartbeat();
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
