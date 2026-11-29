import Peer, { type DataConnection } from 'peerjs';
import { PEER_CONFIG, generateRoomCode, normalizeRoomCode } from '../../network/roomCode';
import type { ConnectionStatus } from '../../types/game';
import {
  addTactaBot,
  addTactaPlayer,
  applyPassTurn,
  applyPlaceCard,
  chooseBotMove,
  createWaitingTactaState,
  removeTactaPlayer,
  sanitizeTactaState,
  setShowLiveScore,
  startTactaGame,
} from './gameEngine';
import type {
  PlaceCardAction,
  TactaClientMessage,
  TactaHostMessage,
  TactaHostState,
  TactaSanitizedState,
} from './types';

const TCT_PEER_PREFIX = 'tacta-p2p-';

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
  onHostClosed: (reason: string) => void;
}

type PeerEntry = { playerId: string; connection: DataConnection };

export class TactaPeerHost {
  private callbacks: HostCallbacks;
  private state: TactaHostState | null = null;
  private hostPlayerId = '';
  private peer: Peer | null = null;
  private peers = new Map<string, PeerEntry>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private isOfflineMode = false;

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
    this.isOfflineMode = false;
    this.hostPlayerId = hostPlayerId;
    const roomCode = generateTactaRoomCode();
    this.state = createWaitingTactaState(roomCode, hostPlayerId, hostName, showLiveScore);
    this.openHostPeer(roomCode);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: TactaHostState): void {
    this.destroy(false);
    this.hostPlayerId = hostPlayerId;
    this.state = savedState;
    this.isOfflineMode = savedState.roomCode === 'MODE-BOT';

    if (this.isOfflineMode) {
      this.callbacks.onStatusChange('connected', 'Mode Solo vs Bot AI');
      this.broadcastState();
      return;
    }
    this.openHostPeer(savedState.roomCode);
  }

  private openHostPeer(roomCode: string): void {
    this.callbacks.onStatusChange('connecting', `Membuka room ${roomCode}...`);
    const peer = new Peer(tactaRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      this.callbacks.onStatusChange('connected', `Room ${roomCode} aktif`);
      this.broadcastState();
    });

    peer.on('connection', (connection) => {
      this.attachConnection(connection);
    });

    peer.on('error', (error) => {
      this.callbacks.onStatusChange('error', 'Koneksi PeerJS bermasalah.');
      this.callbacks.onError(
        error.type === 'unavailable-id'
          ? 'Kode room sedang dipakai. Silakan buat room baru.'
          : 'Gagal terhubung ke server signaling PeerJS.',
      );
    });
  }

  private attachConnection(connection: DataConnection): void {
    connection.on('data', (raw) => {
      if (!raw || typeof raw !== 'object') return;
      this.handleMessage(connection, raw as TactaClientMessage);
    });

    connection.on('close', () => {
      const entry = [...this.peers.values()].find((p) => p.connection === connection);
      if (!entry || !this.state) return;
      this.peers.delete(entry.playerId);
      this.state = removeTactaPlayer(this.state, entry.playerId);
      this.broadcastState();
    });
  }

  private handleMessage(connection: DataConnection, msg: TactaClientMessage): void {
    if (!this.state) return;

    if (msg.type === 'PING') {
      this.send(connection, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const playerId = msg.playerId.trim() || `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const name = msg.name.trim();
      const result = addTactaPlayer(this.state, playerId, name, false);
      if (result.error) {
        this.send(connection, { type: 'JOIN_REJECTED', reason: result.error });
        return;
      }

      const previous = this.peers.get(playerId);
      if (previous && previous.connection !== connection) {
        previous.connection.close();
      }
      this.peers.set(playerId, { playerId, connection });
      this.state = result.state;
      this.send(connection, {
        type: 'JOIN_ACCEPTED',
        assignedPlayerId: playerId,
        state: sanitizeTactaState(this.state, playerId),
      });
      this.broadcastState();
      return;
    }

    const entry = [...this.peers.values()].find((p) => p.connection === connection);
    if (!entry) return;

    if (msg.type === 'LEAVE_ROOM') {
      this.peers.delete(entry.playerId);
      this.state = removeTactaPlayer(this.state, entry.playerId);
      connection.close();
      this.broadcastState();
      return;
    }

    if (msg.type === 'PLACE_CARD') {
      this.applyPlayerPlaceCard(entry.playerId, msg.action, connection);
    } else if (msg.type === 'PASS_TURN') {
      this.applyPlayerPassTurn(entry.playerId, connection);
    }
  }

  private send(connection: DataConnection, msg: TactaHostMessage): void {
    if (!connection.open) return;
    try {
      connection.send(msg);
    } catch {
      // Koneksi akan dibersihkan lewat event close
    }
  }

  private broadcastState(): void {
    if (!this.state) return;
    this.callbacks.onStateChange(sanitizeTactaState(this.state, this.hostPlayerId));
    this.callbacks.onHostStatePersist?.(this.state);

    for (const entry of this.peers.values()) {
      this.send(entry.connection, {
        type: 'STATE_UPDATE',
        state: sanitizeTactaState(this.state, entry.playerId),
      });
    }

    this.scheduleBotTurn();
  }

  private scheduleBotTurn(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (!this.state || this.state.phase !== 'playing') return;

    const activePlayer = this.state.players[this.state.currentTurnIndex];
    if (!activePlayer || !activePlayer.isBot) return;

    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (!this.state || this.state.phase !== 'playing') return;
      const current = this.state.players[this.state.currentTurnIndex];
      if (!current || !current.isBot) return;

      const decision = chooseBotMove(this.state, current.id);
      const result =
        decision.type === 'PLACE_CARD'
          ? applyPlaceCard(this.state, current.id, decision.action)
          : applyPassTurn(this.state, current.id);

      if (!result.error) {
        this.state = result.state;
        this.broadcastState();
      }
    }, 650);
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

  public passTurn(): void {
    this.applyPlayerPassTurn(this.hostPlayerId);
  }

  private applyPlayerPlaceCard(
    playerId: string,
    action: PlaceCardAction,
    connection?: DataConnection,
  ): void {
    if (!this.state) return;
    const result = applyPlaceCard(this.state, playerId, action);
    if (result.error) {
      if (connection) {
        this.send(connection, { type: 'ACTION_ERROR', message: result.error });
      } else {
        this.callbacks.onError(result.error);
      }
      return;
    }
    this.state = result.state;
    this.broadcastState();
  }

  private applyPlayerPassTurn(
    playerId: string,
    connection?: DataConnection,
  ): void {
    if (!this.state) return;
    const result = applyPassTurn(this.state, playerId);
    if (result.error) {
      if (connection) {
        this.send(connection, { type: 'ACTION_ERROR', message: result.error });
      } else {
        this.callbacks.onError(result.error);
      }
      return;
    }
    this.state = result.state;
    this.broadcastState();
  }

  public destroy(notify = true): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    for (const entry of this.peers.values()) {
      if (notify) {
        this.send(entry.connection, {
          type: 'HOST_CLOSED',
          reason: 'Host telah menutup room.',
        });
      }
      entry.connection.close();
    }
    this.peers.clear();
    this.peer?.destroy();
    this.peer = null;
    this.state = null;
  }
}

export class TactaPeerClient {
  private callbacks: ClientCallbacks;
  private peer: Peer | null = null;
  private connection: DataConnection | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private hostClosedExplicitly = false;

  constructor(callbacks: ClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(rawRoomCode: string, playerId: string, name: string): void {
    this.leaveRoom(false);
    this.hostClosedExplicitly = false;

    const roomCode = normalizeTactaRoomCode(rawRoomCode);
    if (!roomCode) {
      this.callbacks.onActionError('Masukkan kode room 4 angka yang valid (misal: 4821).');
      return;
    }

    this.callbacks.onStatusChange('connecting', `Menghubungkan ke ${roomCode}...`);
    const peer = new Peer({ config: PEER_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      const connection = peer.connect(tactaRoomCodeToPeerId(roomCode), {
        reliable: true,
        serialization: 'json',
      });
      this.connection = connection;

      connection.on('open', () => {
        connection.send({
          type: 'JOIN_REQUEST',
          playerId,
          name,
        } satisfies TactaClientMessage);
      });

      connection.on('data', (raw) => {
        if (!raw || typeof raw !== 'object') return;
        this.handleMessage(raw as TactaHostMessage);
      });

      connection.on('close', () => {
        this.stopHeartbeat();
        if (this.hostClosedExplicitly) return;
        this.callbacks.onStatusChange('disconnected', 'Koneksi ke Host terputus.');
        this.callbacks.onHostClosed('Host keluar atau koneksi room terputus.');
      });

      connection.on('error', () => {
        this.callbacks.onStatusChange('error', 'Koneksi ke Host bermasalah.');
      });
    });

    peer.on('error', () => {
      this.callbacks.onStatusChange('error', 'Room tidak ditemukan atau gagal terhubung.');
      this.callbacks.onActionError(`Tidak dapat terhubung ke room ${roomCode}.`);
    });
  }

  private handleMessage(msg: TactaHostMessage): void {
    if (msg.type === 'JOIN_ACCEPTED') {
      this.callbacks.onAssignedPlayerId(msg.assignedPlayerId);
      this.callbacks.onStatusChange('connected', `Terhubung ke ${msg.state.roomCode}`);
      this.callbacks.onStateChange(msg.state);
      this.startHeartbeat();
    } else if (msg.type === 'STATE_UPDATE') {
      this.callbacks.onStateChange(msg.state);
    } else if (msg.type === 'JOIN_REJECTED' || msg.type === 'ACTION_ERROR') {
      const text = msg.type === 'JOIN_REJECTED' ? msg.reason : msg.message;
      this.callbacks.onActionError(text);
    } else if (msg.type === 'HOST_CLOSED') {
      this.hostClosedExplicitly = true;
      this.stopHeartbeat();
      this.callbacks.onStatusChange('disconnected', msg.reason);
      this.callbacks.onHostClosed(msg.reason);
      this.leaveRoom(false);
    }
  }

  private send(msg: TactaClientMessage): void {
    if (!this.connection?.open) {
      this.callbacks.onActionError('Koneksi ke Host belum siap.');
      return;
    }
    this.connection.send(msg);
  }

  public placeCard(action: PlaceCardAction): void {
    this.send({ type: 'PLACE_CARD', action });
  }

  public passTurn(): void {
    this.send({ type: 'PASS_TURN' });
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeat = setInterval(() => {
      if (this.connection?.open) {
        this.connection.send({ type: 'PING' } satisfies TactaClientMessage);
      }
    }, 5000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
  }

  public leaveRoom(sendLeave = true): void {
    this.stopHeartbeat();
    if (sendLeave && this.connection?.open) {
      try {
        this.connection.send({ type: 'LEAVE_ROOM' } satisfies TactaClientMessage);
      } catch {
        // abaikan
      }
    }
    this.connection?.close();
    this.connection = null;
    this.peer?.destroy();
    this.peer = null;
  }
}
