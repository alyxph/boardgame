import Peer, { type DataConnection } from 'peerjs';
import type { ConnectionStatus } from '../../types/game';
import { RelayHostChannel, type PeerLink } from '../../network/mqttRelay';
import { PEER_CONFIG, normalizeRoomCode } from '../../network/roomCode';
import { chooseBotQuestionOrGuess, getBotAnswer } from './botAi';
import {
  answerGWQuestion,
  askGWQuestion,
  autoFlipByLastAnswer,
  createInitialGWHostState,
  endGWTurn,
  joinGWPlayer,
  makeGWGuess,
  markGWPlayerDisconnected,
  resetGWToWaiting,
  sanitizeGWStateForPlayer,
  selectGWSecretCharacter,
  setGWTheme,
  startGWGame,
  toggleGWFlip,
} from './rules';
import type {
  GWClientMessage,
  GWHostMessage,
  GWHostState,
  GWSanitizedState,
  GWTheme,
} from './types';

const GW_PEER_PREFIX = 'guesswho-p2p-';
const HOST_REBIND_DELAYS_MS = [1500, 2500, 4000, 6000, 8000, 10000, 10000, 12000] as const;
const HOST_VERIFY_TIMEOUT_MS = 3500;
const RELAY_SWEEP_INTERVAL_MS = 10000;
const RELAY_PEER_TIMEOUT_MS = 18000;

export function generateGWRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `GW-${num}`;
}

export function normalizeGWRoomCode(raw: string): string {
  const cleaned = normalizeRoomCode(raw);
  if (cleaned.startsWith('SEQ-')) {
    return `GW-${cleaned.slice(4)}`;
  }
  if (/^GW\d{4}$/.test(cleaned)) {
    return `GW-${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function gwRoomCodeToPeerId(roomCode: string): string {
  return `${GW_PEER_PREFIX}${normalizeGWRoomCode(roomCode)}`;
}

export function buildGWShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'guesswho');
  url.searchParams.set('room', roomCode);
  return url.toString();
}

interface PeerEntry {
  link: PeerLink;
  playerId: string | null;
  lastSeenAt: number;
}

export interface GWHostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: GWSanitizedState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: GWHostState) => void;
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

export class GuessWhoPeerHost {
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private state: GWHostState | null = null;
  private hostPlayerId = '';
  private callbacks: GWHostCallbacks;
  private destroyed = false;
  private rebindAttempt = 0;
  private roomActivated = false;

  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: GWHostCallbacks) {
    this.callbacks = callbacks;
  }

  public startSoloVsBot(
    hostPlayerId: string,
    hostName: string,
    theme: GWTheme = 'people',
  ): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    const roomCode = generateGWRoomCode();
    const initial = createInitialGWHostState(
      roomCode,
      { id: hostPlayerId, name: hostName },
      true,
      theme,
    );
    const started = startGWGame(initial);
    this.state = started.state;
    this.callbacks.onStatusChange('connected', 'Mode Solo vs Bot AI');
    this.broadcastState();
  }

  public startP2P(
    hostPlayerId: string,
    hostName: string,
    theme: GWTheme = 'people',
  ): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room Guess What...');

    const roomCode = generateGWRoomCode();
    this.state = createInitialGWHostState(
      roomCode,
      { id: hostPlayerId, name: hostName },
      false,
      theme,
    );

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: GWHostState): void {
    this.destroyed = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;

    if (savedState.vsBot) {
      this.state = savedState;
      this.callbacks.onStatusChange('connected', 'Mode Solo vs Bot AI');
      this.broadcastState();
      return;
    }

    const normalizedPlayers = savedState.players.map((p) =>
      p.isHost || p.isBot ? { ...p, connected: true } : { ...p, connected: false },
    );
    this.state = {
      ...savedState,
      players: normalizedPlayers,
    };

    this.callbacks.onStateChange(sanitizeGWStateForPlayer(this.state, this.hostPlayerId));
    this.scheduleBotIfNeeded();
    this.attachLifecycleListeners();
    this.startRelayChannel(savedState.roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(false);
  }

  public reconnectHostNow(): void {
    if (this.destroyed || !this.state || this.state.vsBot) return;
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

    this.relay = new RelayHostChannel('guesswho', roomCode, {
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
        this.handleClientMessage(entry, raw as GWClientMessage);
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
    if (this.destroyed || !this.state || this.state.vsBot) return;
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

    const peer = new Peer(gwRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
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
    if (this.destroyed || !this.state || this.state.vsBot) return;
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
    if (this.destroyed || !this.state || this.state.vsBot) return;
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
      if (this.state && !this.state.vsBot) {
        this.verifyOrRebindPeer();
      }
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      const errType = (err as { type?: string }).type;
      if (this.state && !this.state.vsBot) {
        this.schedulePeerRebind(
          errType === 'unavailable-id'
            ? `Menunggu server melepaskan room ${this.state.roomCode}`
            : 'Koneksi server P2P terputus',
        );
      }
    });
  }

  private handleLifecycleResume = (): void => {
    if (this.destroyed || !this.state || this.state.vsBot) return;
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
      this.handleClientMessage(entry, raw as GWClientMessage);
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
        this.state = markGWPlayerDisconnected(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: GWHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: GWClientMessage): void {
    if (!this.state) return;
    if (msg.type === 'PING') {
      this.sendToEntry(entry, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const res = joinGWPlayer(this.state, msg.playerId, msg.name);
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
        state: sanitizeGWStateForPlayer(this.state, msg.playerId),
      });
      this.broadcastState();
      return;
    }

    const playerId = entry.playerId;
    if (!playerId) {
      this.sendToEntry(entry, { type: 'ACTION_ERROR', message: 'Belum terdaftar di room.' });
      return;
    }

    let res: { state: GWHostState; error?: string } | null = null;
    switch (msg.type) {
      case 'SELECT_SECRET':
        res = selectGWSecretCharacter(this.state, playerId, msg.characterId);
        break;
      case 'ASK_QUESTION':
        res = askGWQuestion(this.state, playerId, msg.text, msg.presetId);
        break;
      case 'ANSWER_QUESTION':
        res = answerGWQuestion(this.state, playerId, msg.answer);
        break;
      case 'TOGGLE_FLIP':
        res = toggleGWFlip(this.state, playerId, msg.characterId);
        break;
      case 'AUTO_FLIP':
        res = autoFlipByLastAnswer(this.state, playerId);
        break;
      case 'END_TURN':
        res = endGWTurn(this.state, playerId);
        break;
      case 'MAKE_GUESS':
        res = makeGWGuess(this.state, playerId, msg.characterId);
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
    this.callbacks.onStateChange(sanitizeGWStateForPlayer(this.state, this.hostPlayerId));
    for (const entry of this.peers.values()) {
      if (entry.playerId && entry.link.open) {
        this.sendToEntry(entry, {
          type: 'STATE_UPDATE',
          state: sanitizeGWStateForPlayer(this.state, entry.playerId),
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

    const bot = this.state.players.find((p) => p.isBot);
    if (!bot) return;

    const activePlayer = this.state.players[this.state.currentTurnIndex];
    const defender = this.state.players[(this.state.currentTurnIndex + 1) % 2];

    if (this.state.turnStage === 'answering' && defender?.id === bot.id) {
      this.botTimer = setTimeout(() => {
        if (this.destroyed || !this.state || !this.state.activeQuestion) return;
        const ans = getBotAnswer(this.state, bot.id, this.state.activeQuestion.presetId);
        const res = answerGWQuestion(this.state, bot.id, ans);
        if (!res.error) {
          this.state = res.state;
          this.broadcastState();
        }
      }, 650);
      return;
    }

    if (activePlayer?.id === bot.id && this.state.turnStage === 'asking') {
      this.botTimer = setTimeout(() => {
        if (this.destroyed || !this.state) return;
        const decision = chooseBotQuestionOrGuess(this.state);
        const res =
          decision.type === 'GUESS'
            ? makeGWGuess(this.state, bot.id, decision.characterId)
            : askGWQuestion(this.state, bot.id, decision.text, decision.presetId);
        if (!res.error) {
          this.state = res.state;
          this.broadcastState();
        }
      }, 800);
      return;
    }

    if (activePlayer?.id === bot.id && this.state.turnStage === 'eliminating') {
      this.botTimer = setTimeout(() => {
        if (this.destroyed || !this.state) return;
        const res = endGWTurn(this.state, bot.id);
        if (!res.error) {
          this.state = res.state;
          this.broadcastState();
        }
      }, 900);
    }
  }

  // --- Aksi lokal Host ---

  public hostSetTheme(theme: GWTheme): void {
    if (!this.state) return;
    this.state = setGWTheme(this.state, theme);
    this.broadcastState();
  }

  public hostStartGame(): void {
    if (!this.state) return;
    const res = startGWGame(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostSelectSecret(characterId: string): void {
    if (!this.state) return;
    const res = selectGWSecretCharacter(this.state, this.hostPlayerId, characterId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostAskQuestion(text: string, presetId?: string): void {
    if (!this.state) return;
    const res = askGWQuestion(this.state, this.hostPlayerId, text, presetId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostAnswerQuestion(answer: 'yes' | 'no'): void {
    if (!this.state) return;
    const res = answerGWQuestion(this.state, this.hostPlayerId, answer);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostToggleFlip(characterId: string): void {
    if (!this.state) return;
    const res = toggleGWFlip(this.state, this.hostPlayerId, characterId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostAutoFlip(): void {
    if (!this.state) return;
    const res = autoFlipByLastAnswer(this.state, this.hostPlayerId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostEndTurn(): void {
    if (!this.state) return;
    const res = endGWTurn(this.state, this.hostPlayerId);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostMakeGuess(characterId: string): void {
    if (!this.state) return;
    const res = makeGWGuess(this.state, this.hostPlayerId, characterId);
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
    if (this.state.vsBot) {
      const started = startGWGame(resetGWToWaiting(this.state));
      this.state = started.state;
    } else {
      this.state = resetGWToWaiting(this.state);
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
