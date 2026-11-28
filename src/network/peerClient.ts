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
  onHostClosed: (reason: string) => void;
}

const CONNECT_TIMEOUT_MS = 12000;

/**
 * Client PeerJS controller.
 * Hanya mengirim intent aksi ke Host dan merender sanitized state yang diterima dari Host.
 */
export class SequencePeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: ClientCallbacks;
  private destroyed = false;
  private joined = false;
  private closedByReason = false;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(callbacks: ClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(rawRoomCode: string, playerId: string, playerName: string): void {
    this.destroyed = false;
    this.joined = false;
    this.closedByReason = false;

    const roomCode = normalizeRoomCode(rawRoomCode);
    if (!roomCode) {
      this.callbacks.onStatusChange('error', 'Kode room tidak valid.');
      this.callbacks.onActionError('Masukkan kode room yang valid (misal: SEQ-4821).');
      return;
    }

    const hostPeerId = roomCodeToPeerId(roomCode);
    this.callbacks.onStatusChange('connecting', `Menghubungkan ke ${roomCode}...`);

    const peer = new Peer({ config: PEER_CONFIG });
    this.peer = peer;

    this.connectTimer = setTimeout(() => {
      if (!this.joined && !this.destroyed) {
        this.closedByReason = true;
        this.callbacks.onStatusChange('error', 'Waktu koneksi habis.');
        this.callbacks.onActionError(
          `Tidak dapat terhubung ke room ${roomCode}. Pastikan kode benar dan Host masih aktif.`,
        );
        this.cleanup();
      }
    }, CONNECT_TIMEOUT_MS);

    peer.on('open', () => {
      if (this.destroyed) {
        peer.destroy();
        return;
      }

      const conn = peer.connect(hostPeerId, { reliable: true });
      this.conn = conn;

      conn.on('open', () => {
        if (this.destroyed) {
          conn.close();
          return;
        }
        this.send({
          type: 'JOIN_REQUEST',
          playerId,
          name: playerName.trim().slice(0, 20),
        });
      });

      conn.on('data', (raw) => {
        if (this.destroyed || !raw || typeof raw !== 'object') return;
        this.handleHostMessage(raw as HostMessage);
      });

      conn.on('close', () => {
        this.clearTimer();
        if (this.destroyed || this.closedByReason) return;
        this.callbacks.onStatusChange('disconnected', 'Koneksi ke Host terputus.');
        if (this.joined) {
          this.callbacks.onHostClosed(
            'Host telah keluar dari room atau koneksi terputus.',
          );
        } else {
          this.callbacks.onActionError(
            `Gagal bergabung ke room ${roomCode}. Host tidak merespons.`,
          );
        }
      });

      conn.on('error', () => {
        this.clearTimer();
        if (this.destroyed || this.closedByReason) return;
        this.callbacks.onStatusChange('error', 'Kesalahan koneksi P2P.');
        if (this.joined) {
          this.callbacks.onHostClosed('Koneksi P2P dengan Host terputus.');
        } else {
          this.callbacks.onActionError(
            `Gagal terhubung ke room ${roomCode}. Periksa kode room dan koneksi internet.`,
          );
        }
      });
    });

    peer.on('error', (err) => {
      this.clearTimer();
      if (this.destroyed || this.closedByReason) return;
      const errType = (err as { type?: string }).type;
      this.closedByReason = true;

      if (errType === 'peer-unavailable') {
        this.callbacks.onStatusChange('error', 'Room tidak ditemukan.');
        this.callbacks.onActionError(
          `Room ${roomCode} tidak ditemukan. Pastikan Host sudah membuka room tersebut.`,
        );
      } else {
        this.callbacks.onStatusChange('error', 'Gagal terhubung.');
        this.callbacks.onActionError(
          `Kesalahan koneksi: ${err.message || errType || 'tidak diketahui'}`,
        );
      }
      this.cleanup();
    });
  }

  private clearTimer(): void {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private handleHostMessage(msg: HostMessage): void {
    switch (msg.type) {
      case 'JOIN_ACCEPTED':
        this.clearTimer();
        this.joined = true;
        this.callbacks.onStatusChange('connected', `Terhubung ke ${msg.state.roomCode}`);
        this.callbacks.onStateChange(msg.state);
        break;
      case 'JOIN_REJECTED':
        this.clearTimer();
        this.closedByReason = true;
        this.callbacks.onStatusChange('error', msg.reason);
        this.callbacks.onActionError(msg.reason);
        this.cleanup();
        break;
      case 'STATE_UPDATE':
        this.callbacks.onStateChange(msg.state);
        break;
      case 'ACTION_ERROR':
        this.callbacks.onActionError(msg.message);
        break;
      case 'HOST_CLOSED':
        this.clearTimer();
        this.closedByReason = true;
        this.callbacks.onStatusChange('disconnected', msg.reason);
        this.callbacks.onHostClosed(msg.reason);
        this.cleanup();
        break;
    }
  }

  private send(msg: ClientMessage): void {
    if (this.conn && this.conn.open) {
      this.conn.send(msg);
    } else {
      this.callbacks.onActionError('Koneksi ke Host sedang terputus.');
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

  public leaveRoom(): void {
    this.destroyed = true;
    this.closedByReason = true;
    if (this.conn && this.conn.open) {
      try {
        this.conn.send({ type: 'LEAVE_ROOM' } satisfies ClientMessage);
      } catch {
        // abaikan
      }
    }
    this.cleanup();
  }

  private cleanup(): void {
    this.clearTimer();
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
}
