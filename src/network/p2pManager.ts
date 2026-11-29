import Peer, { type DataConnection } from 'peerjs';
import { planBotAnswer } from '../games/trivia/botAI';
import {
  AUTO_ADVANCE_DELAY_MS,
  addTriviaBot,
  addTriviaPlayer,
  advanceAfterReveal,
  advanceFromLeaderboard,
  advanceToQuestion,
  importCustomQuestions,
  removeTriviaPlayer,
  revealCurrentQuestion,
  sanitizeTriviaState,
  startTriviaGame,
  submitTriviaAnswer,
  updateTriviaSettings,
  createWaitingTriviaState,
} from '../games/trivia/triviaEngine';
import type {
  TriviaClientMessage,
  TriviaHostMessage,
  TriviaHostState,
  TriviaQuestion,
  TriviaSanitizedState,
  TriviaSettings,
} from '../games/trivia/types';
import type { ConnectionStatus } from '../types/game';
import {
  RelayClientChannel,
  RelayHostChannel,
  type PeerLink,
} from './mqttRelay';
import { PEER_CONFIG, generateRoomCode, normalizeRoomCode } from './roomCode';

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
      }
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

const TRV_PEER_PREFIX = 'trv-p2p-';
const HEARTBEAT_INTERVAL_MS = 3500;
const STALE_TIMEOUT_MS = 11000;
const WAKE_VERIFY_TIMEOUT_MS = 2200;
const RELAY_PEER_TIMEOUT_MS = 18000;
const RELAY_SWEEP_INTERVAL_MS = 5000;
const WEBRTC_FAST_FALLBACK_MS = 4200;
const RELAY_JOIN_TIMEOUT_MS = 12000;
const RECONNECT_DELAYS_MS = [1200, 2200, 3500, 5000, 7500];
const HOST_REBIND_DELAYS_MS = [1200, 2400, 4000];
const HOST_VERIFY_TIMEOUT_MS = 2600;

export function generateTriviaRoomCode(): string {
  return generateRoomCode();
}

export function normalizeTriviaRoomCode(raw: string): string {
  return normalizeRoomCode(raw);
}

export function triviaRoomCodeToPeerId(roomCode: string): string {
  return `${TRV_PEER_PREFIX}${normalizeTriviaRoomCode(roomCode)}`;
}

export function buildTriviaShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return roomCode;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('game', 'trivia');
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export interface TriviaHostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onStateChange: (state: TriviaSanitizedState) => void;
  onError: (message: string) => void;
  onHostStatePersist?: (state: TriviaHostState) => void;
}

export interface TriviaClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onAssignedPlayerId: (playerId: string) => void;
  onStateChange: (state: TriviaSanitizedState) => void;
  onActionError: (message: string) => void;
  onHostClosed: (reason: string, canRetry?: boolean) => void;
}

interface PeerEntry {
  link: PeerLink;
  playerId: string | null;
  lastSeenAt: number;
}

export class TriviaPeerHost {
  private callbacks: TriviaHostCallbacks;
  private peer: Peer | null = null;
  private relay: RelayHostChannel | null = null;
  private peers = new Map<string, PeerEntry>();
  private state: TriviaHostState | null = null;
  private hostPlayerId = '';
  private offlineOnly = false;
  private destroyed = false;
  private roomActivated = false;

  private phaseTimer: ReturnType<typeof setTimeout> | null = null;
  private accelerateTimer: ReturnType<typeof setTimeout> | null = null;
  private botTimers: ReturnType<typeof setTimeout>[] = [];

  private rebindAttempt = 0;
  private rebindTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySweepTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;

  constructor(callbacks: TriviaHostCallbacks) {
    this.callbacks = callbacks;
  }

  public startSoloBotMatch(
    hostPlayerId: string,
    hostName: string,
    botCount = 2,
    settings?: Partial<TriviaSettings>,
  ): void {
    this.destroyed = false;
    this.offlineOnly = true;
    this.hostPlayerId = hostPlayerId;

    let current = createWaitingTriviaState('MODE-BOT', hostPlayerId, hostName, settings);
    const totalBots = Math.max(1, Math.min(5, botCount));
    for (let i = 0; i < totalBots; i++) {
      current = addTriviaBot(current).state;
    }

    this.state = current;
    this.callbacks.onStatusChange('connected', 'Mode Lawan Bot');
    this.broadcastState();
  }

  public startP2P(
    hostPlayerId: string,
    hostName: string,
    settings?: Partial<TriviaSettings>,
  ): void {
    this.destroyed = false;
    this.offlineOnly = false;
    this.hostPlayerId = hostPlayerId;
    this.rebindAttempt = 0;
    this.roomActivated = false;
    this.callbacks.onStatusChange('connecting', 'Membuat room Trivia Cepat...');

    const roomCode = generateTriviaRoomCode();
    this.state = createWaitingTriviaState(roomCode, hostPlayerId, hostName, settings);

    this.attachLifecycleListeners();
    this.startRelayChannel(roomCode);
    this.startRelaySweep();
    this.bindPeerForExistingState(true);
  }

  public resumeFromSavedState(hostPlayerId: string, savedState: TriviaHostState): void {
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
      if (savedState.phase !== 'waiting') {
        this.scheduleCurrentPhaseFlow();
      }
      return;
    }

    this.offlineOnly = false;
    this.state = {
      ...savedState,
      players: savedState.players.map((p) =>
        p.isHost || p.isBot ? { ...p, connected: true } : { ...p, connected: false },
      ),
    };

    this.callbacks.onStateChange(sanitizeTriviaState(this.state, this.hostPlayerId));
    this.scheduleCurrentPhaseFlow();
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
    this.relay = new RelayHostChannel('trivia', roomCode, {
      onReady: () => this.activateRoomIfNeeded(roomCode),
      onMessage: (link, raw) => {
        if (this.destroyed || !this.state || !raw || typeof raw !== 'object') return;
        let entry = this.peers.get(link.id);
        if (!entry) {
          entry = { link, playerId: null, lastSeenAt: Date.now() };
          this.peers.set(link.id, entry);
        } else {
          entry.lastSeenAt = Date.now();
        }
        this.handleClientMessage(entry, raw as TriviaClientMessage);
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
          ? `Menyambung ulang room ${roomCode}...`
          : isInitialStart
            ? `Membuka room ${roomCode}...`
            : `Menyambung ke room ${roomCode}...`,
      );
    }

    const peer = new Peer(triviaRoomCodeToPeerId(roomCode), { config: PEER_CONFIG });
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

    peer.on('connection', (conn) => {
      if (this.destroyed) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    peer.on('disconnected', () => {
      if (this.destroyed || !this.state || this.offlineOnly) return;
      this.verifyOrRebindPeer();
    });

    peer.on('error', () => {
      if (this.destroyed || !this.state || this.offlineOnly) return;
      this.schedulePeerRebind('Koneksi server P2P terputus');
    });
  }

  private schedulePeerRebind(reason: string): void {
    if (this.destroyed || !this.state || this.offlineOnly || this.rebindTimer) return;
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
    if (this.peer.disconnected && !this.peer.destroyed) {
      try {
        this.peer.reconnect();
      } catch {
        this.reconnectHostNow();
        return;
      }
      if (this.verifyTimer) clearTimeout(this.verifyTimer);
      this.verifyTimer = setTimeout(() => {
        this.verifyTimer = null;
        if (this.destroyed || !this.state) return;
        if (!this.peer || this.peer.destroyed || this.peer.disconnected || !this.peer.open) {
          this.bindPeerForExistingState(false);
        }
      }, HOST_VERIFY_TIMEOUT_MS);
    }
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
      this.handleClientMessage(entry, raw as TriviaClientMessage);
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
        this.state = removeTriviaPlayer(this.state, entry.playerId);
        this.broadcastState();
      }
    }
  }

  private sendToEntry(entry: PeerEntry, msg: TriviaHostMessage): void {
    entry.link.send(msg);
  }

  private handleClientMessage(entry: PeerEntry, msg: TriviaClientMessage): void {
    if (!this.state) return;
    if (msg.type === 'PING') {
      this.sendToEntry(entry, { type: 'PONG' });
      return;
    }

    if (msg.type === 'JOIN_REQUEST') {
      const res = addTriviaPlayer(this.state, msg.playerId, msg.name, false);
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
        state: sanitizeTriviaState(this.state, msg.playerId),
      });
      this.broadcastState();
      return;
    }

    if (msg.type === 'LEAVE_ROOM') {
      this.handlePeerDisconnect(entry.link.id);
      return;
    }

    const playerId = entry.playerId;
    if (!playerId) {
      this.sendToEntry(entry, { type: 'ACTION_ERROR', message: 'Belum terdaftar di room.' });
      return;
    }

    if (msg.type === 'SUBMIT_ANSWER') {
      const err = this.handleAnswerSubmission(playerId, msg.questionId, msg.selectedIndex);
      if (err) {
        this.sendToEntry(entry, { type: 'ACTION_ERROR', message: err });
      }
    }
  }

  private clearGameTimers(): void {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
    if (this.accelerateTimer) {
      clearTimeout(this.accelerateTimer);
      this.accelerateTimer = null;
    }
    for (const t of this.botTimers) {
      clearTimeout(t);
    }
    this.botTimers = [];
  }

  private scheduleCurrentPhaseFlow(): void {
    this.clearGameTimers();
    if (this.destroyed || !this.state) return;

    const now = Date.now();
    const remainingMs = Math.max(250, this.state.phaseEndsAt - now);

    if (this.state.phase === 'countdown') {
      this.phaseTimer = setTimeout(() => {
        if (this.destroyed || !this.state || this.state.phase !== 'countdown') return;
        this.state = advanceToQuestion(this.state, Date.now());
        this.broadcastState();
        this.scheduleCurrentPhaseFlow();
      }, remainingMs);
      return;
    }

    if (this.state.phase === 'question') {
      const activeQ = this.state.roundQueue[this.state.roundIndex];
      if (!activeQ) return;

      // Jadwalkan timeout soal berakhir
      this.phaseTimer = setTimeout(() => {
        this.triggerRevealPhase();
      }, remainingMs);

      // Jadwalkan jawaban Bot AI
      const bots = this.state.players.filter((p) => p.isBot);
      bots.forEach((bot, botIdx) => {
        if (this.state?.answers[bot.id]) return;
        const plan = planBotAnswer(
          botIdx,
          activeQ.correctIndex,
          this.state?.settings.durationSec ?? 15,
        );
        const botTimer = setTimeout(() => {
          if (
            this.destroyed ||
            !this.state ||
            this.state.phase !== 'question' ||
            this.state.roundQueue[this.state.roundIndex]?.questionId !== activeQ.questionId
          ) {
            return;
          }
          this.handleAnswerSubmission(bot.id, activeQ.questionId, plan.selectedIndex);
        }, Math.min(plan.delayMs, Math.max(400, remainingMs - 250)));
        this.botTimers.push(botTimer);
      });
      return;
    }

    if (this.state.phase === 'reveal') {
      this.phaseTimer = setTimeout(() => {
        if (this.destroyed || !this.state || this.state.phase !== 'reveal') return;
        this.state = advanceAfterReveal(this.state, Date.now());
        this.broadcastState();
        this.scheduleCurrentPhaseFlow();
      }, remainingMs);
      return;
    }

    if (this.state.phase === 'leaderboard') {
      this.phaseTimer = setTimeout(() => {
        if (this.destroyed || !this.state || this.state.phase !== 'leaderboard') return;
        this.state = advanceFromLeaderboard(this.state, Date.now());
        this.broadcastState();
        this.scheduleCurrentPhaseFlow();
      }, remainingMs);
    }
  }

  private triggerRevealPhase(): void {
    if (this.destroyed || !this.state || this.state.phase !== 'question') return;
    this.clearGameTimers();
    this.state = revealCurrentQuestion(this.state, Date.now());
    this.broadcastState();
    this.scheduleCurrentPhaseFlow();
  }

  private handleAnswerSubmission(
    playerId: string,
    questionId: string,
    selectedIndex: 0 | 1 | 2 | 3,
  ): string | null {
    if (!this.state) return 'Room belum siap.';
    const res = submitTriviaAnswer(
      this.state,
      playerId,
      questionId,
      selectedIndex,
      Date.now(),
    );
    if (res.error) return res.error;

    this.state = res.state;
    this.broadcastState();

    // Percepatan otomatis 0.5 detik jika semua pemain aktif sudah mengunci jawaban
    if (res.allAnswered && !this.accelerateTimer) {
      if (this.phaseTimer) {
        clearTimeout(this.phaseTimer);
        this.phaseTimer = null;
      }
      this.accelerateTimer = setTimeout(() => {
        this.accelerateTimer = null;
        this.triggerRevealPhase();
      }, AUTO_ADVANCE_DELAY_MS);
    }

    return null;
  }

  private broadcastState(): void {
    if (!this.state) return;
    const hostSanitized = sanitizeTriviaState(this.state, this.hostPlayerId);
    this.callbacks.onStateChange(hostSanitized);
    this.callbacks.onHostStatePersist?.(this.state);

    for (const entry of this.peers.values()) {
      if (!entry.playerId || !entry.link.open) continue;
      this.sendToEntry(entry, {
        type: 'STATE_UPDATE',
        state: sanitizeTriviaState(this.state, entry.playerId),
      });
    }
  }

  public hostAddBot(): void {
    if (!this.state) return;
    const res = addTriviaBot(this.state);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
  }

  public hostRemoveBot(botId: string): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = removeTriviaPlayer(this.state, botId);
    this.broadcastState();
  }

  public hostUpdateSettings(partial: Partial<TriviaSettings>): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = updateTriviaSettings(this.state, partial);
    this.broadcastState();
  }

  public hostImportCustomQuestions(questions: TriviaQuestion[]): void {
    if (!this.state || this.state.phase !== 'waiting') return;
    this.state = importCustomQuestions(this.state, questions);
    this.broadcastState();
  }

  public hostStartGame(): void {
    if (!this.state) return;
    const res = startTriviaGame(this.state, Date.now());
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
    this.scheduleCurrentPhaseFlow();
  }

  public hostPlayAgain(): void {
    if (!this.state) return;
    const res = startTriviaGame(this.state, Date.now());
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    this.state = res.state;
    this.broadcastState();
    this.scheduleCurrentPhaseFlow();
  }

  public hostSubmitAnswer(questionId: string, selectedIndex: 0 | 1 | 2 | 3): void {
    const err = this.handleAnswerSubmission(this.hostPlayerId, questionId, selectedIndex);
    if (err) {
      this.callbacks.onError(err);
    }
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

  public suspendForUnload(): void {
    this.destroyed = true;
    this.clearGameTimers();
    this.clearRebindTimers();
    if (this.relaySweepTimer) {
      clearInterval(this.relaySweepTimer);
      this.relaySweepTimer = null;
    }
    this.detachLifecycleListeners();
    if (this.relay) {
      this.relay.close();
      this.relay = null;
    }
    for (const entry of this.peers.values()) {
      entry.link.close();
    }
    this.peers.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // abaikan
      }
      this.peer = null;
    }
    this.state = null;
  }

  public destroy(): void {
    for (const entry of this.peers.values()) {
      if (entry.link.open) {
        this.sendToEntry(entry, {
          type: 'HOST_CLOSED',
          reason: 'Host menutup room Trivia Cepat.',
        });
      }
    }
    setTimeout(() => {
      this.suspendForUnload();
    }, 120);
  }
}

export class TriviaPeerClient {
  private callbacks: TriviaClientCallbacks;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private relay: RelayClientChannel | null = null;

  private roomCode = '';
  private playerId = '';
  private playerName = '';
  private hasEverJoined = false;
  private autoReconnectInitial = false;
  private currentAttemptJoined = false;
  private explicitClose = false;
  private destroyed = false;

  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private joinRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private wakeVerifyTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPongAt = 0;
  private lifecycleAttached = false;

  constructor(callbacks: TriviaClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(
    roomCode: string,
    playerId: string,
    playerName: string,
    options?: { autoReconnect?: boolean },
  ): void {
    const normalized = normalizeTriviaRoomCode(roomCode);
    if (!normalized) {
      this.callbacks.onStatusChange('error', 'Kode room tidak valid.');
      this.callbacks.onActionError('Masukkan kode room 4 angka yang valid (misal: 4821).');
      return;
    }

    this.destroyed = false;
    this.explicitClose = false;
    this.roomCode = normalized;
    this.playerId = playerId;
    this.playerName = playerName.trim() || 'Pemain';
    this.hasEverJoined = Boolean(options?.autoReconnect);
    this.autoReconnectInitial = Boolean(options?.autoReconnect);
    this.reconnectAttempt = 0;

    this.attachLifecycleListeners();
    this.attemptConnect();
  }

  public reconnectNow(): void {
    if (this.destroyed || this.explicitClose || !this.roomCode) return;
    this.reconnectAttempt = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.attemptConnect();
  }

  private attemptConnect(): void {
    if (this.destroyed || this.explicitClose) return;
    this.cleanupConnectionOnly();
    this.currentAttemptJoined = false;

    const isRetrying = this.hasEverJoined || this.reconnectAttempt > 0;
    this.callbacks.onStatusChange(
      'connecting',
      isRetrying
        ? `Menyambung ulang ke room ${this.roomCode}...`
        : `Menghubungkan ke room ${this.roomCode}...`,
    );

    const peer = new Peer({ config: PEER_CONFIG });
    this.peer = peer;

    this.connectTimer = setTimeout(() => {
      if (!this.currentAttemptJoined && !this.destroyed && !this.explicitClose) {
        this.connectViaRelay();
      }
    }, WEBRTC_FAST_FALLBACK_MS);

    peer.on('open', () => {
      if (this.destroyed || this.explicitClose) {
        peer.destroy();
        return;
      }
      const conn = peer.connect(triviaRoomCodeToPeerId(this.roomCode), {
        reliable: true,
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
        this.handleHostMessage(raw as TriviaHostMessage, false);
      });

      conn.on('close', () => {
        if (!this.destroyed && !this.explicitClose && !this.relay) {
          this.scheduleReconnect('Koneksi ke Host terputus.');
        }
      });

      conn.on('error', () => {
        if (!this.destroyed && !this.explicitClose && !this.currentAttemptJoined && !this.relay) {
          this.connectViaRelay();
        }
      });
    });

    peer.on('error', () => {
      if (!this.destroyed && !this.explicitClose && !this.currentAttemptJoined && !this.relay) {
        this.connectViaRelay();
      }
    });
  }

  private connectViaRelay(): void {
    if (this.destroyed || this.explicitClose) return;
    this.cleanupConnectionOnly();
    this.currentAttemptJoined = false;

    this.callbacks.onStatusChange(
      'connecting',
      `Menghubungkan via Relay Online ke ${this.roomCode}...`,
    );

    this.connectTimer = setTimeout(() => {
      if (!this.currentAttemptJoined && !this.destroyed && !this.explicitClose) {
        if (this.hasEverJoined || this.autoReconnectInitial) {
          this.scheduleReconnect(`Host ${this.roomCode} belum merespons.`);
        } else {
          this.explicitClose = true;
          this.callbacks.onStatusChange('error', 'Waktu koneksi habis.');
          this.callbacks.onActionError(
            `Tidak dapat terhubung ke room ${this.roomCode}. Pastikan kode benar dan Host aktif.`,
          );
          this.cleanupAll();
        }
      }
    }, RELAY_JOIN_TIMEOUT_MS);

    const relay = new RelayClientChannel('trivia', this.roomCode, {
      onOpen: () => {
        if (this.destroyed || this.explicitClose) {
          relay.close();
          return;
        }
        this.lastPongAt = Date.now();
        const req: TriviaClientMessage = {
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
        this.handleHostMessage(raw as TriviaHostMessage, true);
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
          this.callbacks.onActionError(`${reason} Pastikan Host aktif.`);
          this.cleanupAll();
        }
      },
    });
    this.relay = relay;
  }

  private handleHostMessage(msg: TriviaHostMessage, viaRelay: boolean): void {
    if (msg.type === 'PONG') return;

    if (msg.type === 'JOIN_ACCEPTED') {
      this.clearConnectTimers();
      this.currentAttemptJoined = true;
      this.hasEverJoined = true;
      this.reconnectAttempt = 0;
      this.callbacks.onAssignedPlayerId(msg.playerId);
      this.callbacks.onStatusChange(
        'connected',
        viaRelay ? `Terhubung ke ${this.roomCode} (Relay)` : `Terhubung ke ${this.roomCode}`,
      );
      this.callbacks.onStateChange(msg.state);
      this.startHeartbeat();
      return;
    }

    if (msg.type === 'JOIN_REJECTED') {
      this.explicitClose = true;
      this.callbacks.onStatusChange('error', msg.reason);
      this.callbacks.onActionError(msg.reason);
      this.cleanupAll();
      return;
    }

    if (msg.type === 'STATE_UPDATE') {
      this.callbacks.onStateChange(msg.state);
      return;
    }

    if (msg.type === 'ACTION_ERROR') {
      this.callbacks.onActionError(msg.message);
      return;
    }

    if (msg.type === 'HOST_CLOSED') {
      this.explicitClose = true;
      this.callbacks.onStatusChange('disconnected', msg.reason);
      this.callbacks.onHostClosed(msg.reason, false);
      this.cleanupAll();
    }
  }

  private scheduleReconnect(reason: string): void {
    if (this.destroyed || this.explicitClose || this.reconnectTimer) return;
    this.cleanupConnectionOnly();

    if (this.reconnectAttempt >= RECONNECT_DELAYS_MS.length) {
      this.callbacks.onStatusChange('disconnected', 'Gagal menyambung ulang ke Host.');
      this.callbacks.onHostClosed(`${reason} Pastikan Host masih aktif lalu coba lagi.`, true);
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
      if (!this.destroyed && !this.explicitClose && this.lastPongAt < sentAt) {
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

  private sendRaw(msg: TriviaClientMessage): void {
    if (this.conn?.open) {
      try {
        this.conn.send(msg);
      } catch {
        // abaikan
      }
      return;
    }
    if (this.relay?.open) {
      this.relay.send(msg);
    }
  }

  public submitAnswer(questionId: string, selectedIndex: 0 | 1 | 2 | 3): void {
    this.sendRaw({ type: 'SUBMIT_ANSWER', questionId, selectedIndex });
  }

  public suspendForUnload(): void {
    this.explicitClose = true;
    this.destroyed = true;
    this.cleanupAll();
  }

  public leaveRoom(): void {
    this.explicitClose = true;
    this.destroyed = true;
    if (this.hasActiveTransport()) {
      this.sendRaw({ type: 'LEAVE_ROOM' });
    }
    setTimeout(() => this.cleanupAll(), 80);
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

  private clearWakeVerifyTimer(): void {
    if (this.wakeVerifyTimer) {
      clearTimeout(this.wakeVerifyTimer);
      this.wakeVerifyTimer = null;
    }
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
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.detachLifecycleListeners();
    this.cleanupConnectionOnly();
  }
}
