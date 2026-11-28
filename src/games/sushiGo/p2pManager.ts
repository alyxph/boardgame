import Peer, { type DataConnection } from 'peerjs';
import type { ConnectionStatus } from '../../types/game';
import { PEER_CONFIG } from '../../network/roomCode';
import {
  addPlayer,
  advanceRound,
  autoPickLastCards,
  createPlayer,
  createWaitingGame,
  pickForBot,
  pickCards,
  removePlayer,
  revealPicks,
  sanitizeState,
  startGame,
  finishReveal,
} from './p2pRuntime';
import type {
  SushiClientMessage,
  SushiGameState,
  SushiHostMessage,
  SushiSanitizedState,
} from './types';

const PEER_PREFIX = 'sushi-go-p2p-';

export function generateSushiRoomCode(): string {
  return `SGO-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function normalizeSushiRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  if (/^\d{4}$/.test(cleaned)) return `SGO-${cleaned}`;
  if (/^SGO\d{4}$/.test(cleaned)) return `SGO-${cleaned.slice(3)}`;
  return /^SGO-\d{4}$/.test(cleaned) ? cleaned : '';
}

function roomCodeToPeerId(roomCode: string): string {
  return `${PEER_PREFIX}${normalizeSushiRoomCode(roomCode)}`;
}

export function buildSushiShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'sushigo');
  url.searchParams.set('room', roomCode);
  return url.toString();
}

interface HostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: SushiSanitizedState) => void;
  onError: (message: string) => void;
}

interface ClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: SushiSanitizedState) => void;
  onActionError: (message: string) => void;
  onHostClosed: (reason: string) => void;
}

type PeerEntry = { playerId: string; connection: DataConnection };

export class SushiGoHost {
  private callbacks: HostCallbacks;
  private state: SushiGameState | null = null;
  private hostPlayerId = '';
  private peer: Peer | null = null;
  private peers = new Map<string, PeerEntry>();
  private revealTimer: ReturnType<typeof setTimeout> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(callbacks: HostCallbacks) {
    this.callbacks = callbacks;
  }

  public startLocal(hostPlayerId: string, hostName: string): void {
    this.destroy(false);
    this.hostPlayerId = hostPlayerId;
    this.state = createWaitingGame('MODE-BOT', hostPlayerId, hostName);
    this.callbacks.onStatusChange('connected', 'Mode lokal melawan Bot');
    this.broadcastState();
  }

  public startP2P(hostPlayerId: string, hostName: string): void {
    this.destroy(false);
    this.hostPlayerId = hostPlayerId;
    const roomCode = generateSushiRoomCode();
    this.state = createWaitingGame(roomCode, hostPlayerId, hostName);
    this.callbacks.onStatusChange('connecting', 'Membuat room...');
    const peer = new Peer(roomCodeToPeerId(roomCode), { config: PEER_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      this.callbacks.onStatusChange('connected', `Room ${roomCode} siap`);
      this.broadcastState();
    });
    peer.on('connection', (connection) => this.attachConnection(connection));
    peer.on('error', (error) => {
      this.callbacks.onStatusChange('error', 'Gagal membuat room.');
      this.callbacks.onError(
        error.type === 'unavailable-id'
          ? 'Kode room bentrok. Silakan buat room lagi.'
          : 'Koneksi PeerJS bermasalah. Periksa internet Anda.',
      );
    });
  }

  private attachConnection(connection: DataConnection): void {
    connection.on('data', (raw) => {
      if (!raw || typeof raw !== 'object') return;
      this.handleMessage(connection, raw as SushiClientMessage);
    });
    connection.on('close', () => {
      const entry = [...this.peers.values()].find((candidate) => candidate.connection === connection);
      if (!entry || !this.state) return;
      this.peers.delete(entry.playerId);
      this.state = removePlayer(this.state, entry.playerId);
      this.broadcastState();
    });
  }

  private handleMessage(connection: DataConnection, message: SushiClientMessage): void {
    if (!this.state) return;
    if (message.type === 'PING') {
      this.send(connection, { type: 'PONG' });
      return;
    }
    if (message.type === 'JOIN_REQUEST') {
      const playerId = message.playerId.trim();
      const name = message.name.trim();
      if (!playerId || !name) {
        this.send(connection, { type: 'JOIN_REJECTED', reason: 'Nama pemain tidak valid.' });
        return;
      }
      const result = addPlayer(this.state, createPlayer(playerId, name, false));
      if (result.error) {
        this.send(connection, { type: 'JOIN_REJECTED', reason: result.error });
        return;
      }
      const previous = this.peers.get(playerId);
      if (previous) previous.connection.close();
      this.peers.set(playerId, { playerId, connection });
      this.state = result.state;
      this.send(connection, { type: 'JOIN_ACCEPTED', state: sanitizeState(this.state, playerId) });
      this.broadcastState();
      return;
    }

    const entry = [...this.peers.values()].find((candidate) => candidate.connection === connection);
    if (!entry) return;
    if (message.type === 'LEAVE_ROOM') {
      this.peers.delete(entry.playerId);
      this.state = removePlayer(this.state, entry.playerId);
      connection.close();
      this.broadcastState();
      return;
    }
    if (message.type === 'START_GAME' || message.type === 'NEXT_ROUND') {
      this.send(connection, { type: 'ACTION_ERROR', message: 'Hanya Host yang dapat melakukan aksi ini.' });
      return;
    }
    if (message.type === 'PICK_CARD') {
      this.applyPick(entry.playerId, [message.cardId], connection);
    } else if (message.type === 'PICK_WITH_CHOPSTICKS') {
      this.applyPick(entry.playerId, message.cardIds, connection);
    }
  }

  private send(connection: DataConnection, message: SushiHostMessage): void {
    if (!connection.open) return;
    try {
      connection.send(message);
    } catch {
      // Koneksi akan dibersihkan oleh event close/error.
    }
  }

  private broadcastState(): void {
    if (!this.state) return;
    this.callbacks.onStateChange(sanitizeState(this.state, this.hostPlayerId));
    for (const entry of this.peers.values()) {
      this.send(entry.connection, {
        type: 'STATE_UPDATE',
        state: sanitizeState(this.state, entry.playerId),
      });
    }
    this.scheduleBots();
  }

  public addBot(): void {
    if (!this.state) return;
    const count = this.state.players.filter((player) => player.isBot).length + 1;
    const result = addPlayer(this.state, createPlayer(`bot-${Date.now()}-${count}`, `Bot ${count}`, true));
    if (result.error) this.callbacks.onError(result.error);
    else {
      this.state = result.state;
      this.broadcastState();
    }
  }

  public removeBot(playerId: string): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = removePlayer(this.state, playerId);
    this.broadcastState();
  }

  public startGame(): void {
    if (!this.state) return;
    const result = startGame(this.state);
    if (result.error) this.callbacks.onError(result.error);
    else {
      this.state = result.state;
      this.resolveAutomaticCards();
      this.broadcastState();
    }
  }

  public pick(cardIds: string[]): void {
    this.applyPick(this.hostPlayerId, cardIds);
  }

  private applyPick(playerId: string, cardIds: string[], connection?: DataConnection): void {
    if (!this.state) return;
    const result = pickCards(this.state, playerId, cardIds);
    if (result.error) {
      if (connection) this.send(connection, { type: 'ACTION_ERROR', message: result.error });
      else this.callbacks.onError(result.error);
      return;
    }
    this.state = result.state;
    this.broadcastState();
    if (result.shouldResolve) this.beginReveal();
  }

  private scheduleBots(): void {
    if (!this.state || this.state.phase !== 'picking' || this.botTimer) return;
    const bot = this.state.players.find((player) => player.isBot && !player.pendingPick);
    if (!bot) return;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (!this.state || this.state.phase !== 'picking') return;
      const ids = pickForBot(this.state, bot.id);
      if (ids.length) {
        const result = pickCards(this.state, bot.id, ids);
        this.state = result.state;
        this.broadcastState();
        if (result.shouldResolve) this.beginReveal();
      }
    }, 350 + Math.floor(Math.random() * 350));
  }

  private resolveAutomaticCards(): void {
    if (!this.state) return;
    const result = autoPickLastCards(this.state);
    this.state = result.state;
    if (result.shouldResolve) this.beginReveal();
  }

  private beginReveal(): void {
    if (!this.state || this.state.phase !== 'picking') return;
    const result = revealPicks(this.state);
    if (result.error) return;
    this.state = result.state;
    this.broadcastState();
    this.revealTimer = setTimeout(() => {
      this.revealTimer = null;
      if (!this.state) return;
      const finished = finishReveal(this.state);
      this.state = finished.state;
      this.resolveAutomaticCards();
      this.broadcastState();
    }, 1000);
  }

  public nextRound(): void {
    if (!this.state) return;
    const result = advanceRound(this.state);
    if (result.error) this.callbacks.onError(result.error);
    else {
      this.state = result.state;
      this.resolveAutomaticCards();
      this.broadcastState();
    }
  }

  public destroy(notify = true): void {
    if (this.revealTimer) clearTimeout(this.revealTimer);
    if (this.botTimer) clearTimeout(this.botTimer);
    this.revealTimer = null;
    this.botTimer = null;
    for (const entry of this.peers.values()) {
      if (notify) this.send(entry.connection, { type: 'HOST_CLOSED', reason: 'Host telah keluar dari room.' });
      entry.connection.close();
    }
    this.peers.clear();
    this.peer?.destroy();
    this.peer = null;
    this.state = null;
  }
}

export class SushiGoClient {
  private callbacks: ClientCallbacks;
  private peer: Peer | null = null;
  private connection: DataConnection | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;

  constructor(callbacks: ClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(rawRoomCode: string, playerId: string, name: string): void {
    this.leaveRoom(false);
    const roomCode = normalizeSushiRoomCode(rawRoomCode);
    if (!roomCode) {
      this.callbacks.onActionError('Masukkan kode room valid, misalnya SGO-4821.');
      return;
    }
    this.callbacks.onStatusChange('connecting', `Menghubungkan ke ${roomCode}...`);
    const peer = new Peer({ config: PEER_CONFIG });
    this.peer = peer;
    peer.on('open', () => {
      const connection = peer.connect(roomCodeToPeerId(roomCode), {
        reliable: true,
        serialization: 'json',
      });
      this.connection = connection;
      connection.on('open', () => {
        connection.send({ type: 'JOIN_REQUEST', playerId, name } satisfies SushiClientMessage);
      });
      connection.on('data', (raw) => {
        if (!raw || typeof raw !== 'object') return;
        this.handleMessage(raw as SushiHostMessage);
      });
      connection.on('close', () => {
        this.stopHeartbeat();
        this.callbacks.onStatusChange('disconnected', 'Koneksi ke Host terputus.');
        this.callbacks.onHostClosed('Host keluar atau koneksi room terputus.');
      });
      connection.on('error', () => {
        this.callbacks.onStatusChange('error', 'Koneksi ke Host bermasalah.');
      });
    });
    peer.on('error', () => {
      this.callbacks.onStatusChange('error', 'Room tidak ditemukan atau koneksi gagal.');
      this.callbacks.onActionError(`Tidak dapat terhubung ke ${roomCode}.`);
    });
  }

  private handleMessage(message: SushiHostMessage): void {
    if (message.type === 'JOIN_ACCEPTED') {
      this.callbacks.onStatusChange('connected', `Terhubung ke ${message.state.roomCode}`);
      this.callbacks.onStateChange(message.state);
      this.startHeartbeat();
    } else if (message.type === 'STATE_UPDATE') {
      this.callbacks.onStateChange(message.state);
    } else if (message.type === 'JOIN_REJECTED' || message.type === 'ACTION_ERROR') {
      const text = message.type === 'JOIN_REJECTED' ? message.reason : message.message;
      this.callbacks.onActionError(text);
    } else if (message.type === 'HOST_CLOSED') {
      this.callbacks.onStatusChange('disconnected', message.reason);
      this.callbacks.onHostClosed(message.reason);
      this.leaveRoom(false);
    }
  }

  private send(message: SushiClientMessage): void {
    if (!this.connection?.open) {
      this.callbacks.onActionError('Koneksi ke Host belum siap.');
      return;
    }
    this.connection.send(message);
  }

  public pick(cardIds: string[]): void {
    if (cardIds.length === 2) {
      this.send({ type: 'PICK_WITH_CHOPSTICKS', cardIds: [cardIds[0], cardIds[1]] });
    } else if (cardIds.length === 1) {
      this.send({ type: 'PICK_CARD', cardId: cardIds[0] });
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeat = setInterval(() => this.send({ type: 'PING' }), 5000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  public leaveRoom(sendLeave = true): void {
    this.stopHeartbeat();
    if (sendLeave && this.connection?.open) {
      this.connection.send({ type: 'LEAVE_ROOM' } satisfies SushiClientMessage);
    }
    this.connection?.close();
    this.connection = null;
    this.peer?.destroy();
    this.peer = null;
  }
}
