import { BOT_DISPLAY_NAMES } from './botAI';
import { TRIVIA_CATEGORIES, TRIVIA_QUESTIONS } from './questions';
import { scoreRoundAnswers } from './scoring';
import type {
  PreparedRoundQuestion,
  SanitizedActiveQuestion,
  TriviaCategory,
  TriviaHostState,
  TriviaPlayer,
  TriviaQuestion,
  TriviaSanitizedState,
  TriviaSettings,
} from './types';

export const MIN_TRIVIA_PLAYERS = 2;
export const MAX_TRIVIA_PLAYERS = 12;
export const COUNTDOWN_MS = 3000;
export const REVEAL_MS = 3800;
export const LEADERBOARD_MS = 4000;
export const AUTO_ADVANCE_DELAY_MS = 500;

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function appendLog(logs: readonly string[], entry: string): string[] {
  const next = [...logs, entry];
  return next.length > 30 ? next.slice(next.length - 30) : next;
}

function createPlayer(
  id: string,
  name: string,
  isHost: boolean,
  isBot: boolean,
): TriviaPlayer {
  return {
    id,
    name: name.trim() || (isHost ? 'Host' : 'Pemain'),
    isHost,
    isBot,
    connected: true,
    score: 0,
    streak: 0,
    maxStreak: 0,
    correctCount: 0,
    fastestCount: 0,
    bestResponseMs: null,
    lastRoundPoints: 0,
  };
}

export function createDefaultTriviaSettings(): TriviaSettings {
  return {
    categories: [],
    durationSec: 15,
    totalRounds: 15,
    customQuestions: [],
  };
}

export function createWaitingTriviaState(
  roomCode: string,
  hostId: string,
  hostName: string,
  initialSettings?: Partial<TriviaSettings>,
): TriviaHostState {
  const defaults = createDefaultTriviaSettings();
  const settings: TriviaSettings = {
    categories: initialSettings?.categories
      ? [...initialSettings.categories]
      : defaults.categories,
    durationSec: initialSettings?.durationSec ?? defaults.durationSec,
    totalRounds: initialSettings?.totalRounds ?? defaults.totalRounds,
    customQuestions: initialSettings?.customQuestions
      ? [...initialSettings.customQuestions]
      : [],
  };

  return {
    roomCode,
    phase: 'waiting',
    settings,
    players: [createPlayer(hostId, hostName, true, false)],
    roundQueue: [],
    usedQuestionIds: [],
    roundIndex: 0,
    phaseStartedAt: 0,
    phaseEndsAt: 0,
    answers: {},
    lastReveal: null,
    logs: [`Room ${roomCode} dibuat.`],
    actionSeq: 0,
  };
}

export function addTriviaPlayer(
  state: TriviaHostState,
  playerId: string,
  name: string,
  isBot = false,
): { state: TriviaHostState; error?: string } {
  const cleanName = name.trim();
  if (!cleanName) {
    return { state, error: 'Nama pemain tidak boleh kosong.' };
  }

  const existingIdx = state.players.findIndex((p) => p.id === playerId);
  if (existingIdx !== -1) {
    const updated = state.players.map((p, idx) =>
      idx === existingIdx ? { ...p, name: cleanName, connected: true } : p,
    );
    return {
      state: {
        ...state,
        players: updated,
        logs: appendLog(state.logs, `${cleanName} terhubung kembali.`),
      },
    };
  }

  if (state.phase !== 'waiting') {
    return { state, error: 'Kuis sudah dimulai. Tidak bisa bergabung saat ronde berjalan.' };
  }

  if (state.players.length >= MAX_TRIVIA_PLAYERS) {
    return { state, error: `Room penuh (maksimal ${MAX_TRIVIA_PLAYERS} pemain).` };
  }

  const duplicateName = state.players.some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  const finalName = duplicateName ? `${cleanName} (${state.players.length + 1})` : cleanName;

  return {
    state: {
      ...state,
      players: [...state.players, createPlayer(playerId, finalName, false, isBot)],
      logs: appendLog(state.logs, `${finalName} bergabung ke room.`),
    },
  };
}

export function addTriviaBot(
  state: TriviaHostState,
): { state: TriviaHostState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Bot AI hanya dapat ditambahkan di ruang tunggu.' };
  }
  const botCount = state.players.filter((p) => p.isBot).length;
  const botName =
    BOT_DISPLAY_NAMES[botCount] ?? `Bot ${botCount + 1}`;
  return addTriviaPlayer(
    state,
    `trv-bot-${botCount + 1}-${Date.now().toString(36)}`,
    botName,
    true,
  );
}

export function removeTriviaPlayer(
  state: TriviaHostState,
  playerId: string,
): TriviaHostState {
  const target = state.players.find((p) => p.id === playerId);
  if (!target || target.isHost) return state;

  if (state.phase === 'waiting') {
    return {
      ...state,
      players: state.players.filter((p) => p.id !== playerId),
      logs: appendLog(state.logs, `${target.name} keluar dari room.`),
    };
  }

  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p,
    ),
    logs: appendLog(state.logs, `${target.name} terputus.`),
  };
}

export function updateTriviaSettings(
  state: TriviaHostState,
  partial: Partial<TriviaSettings>,
): TriviaHostState {
  if (state.phase !== 'waiting') return state;
  const nextCategories =
    partial.categories !== undefined
      ? partial.categories
      : state.settings.categories;
  return {
    ...state,
    settings: {
      ...state.settings,
      ...partial,
      categories: [...nextCategories],
    },
  };
}

export function importCustomQuestions(
  state: TriviaHostState,
  customQuestions: TriviaQuestion[],
): TriviaHostState {
  if (state.phase !== 'waiting') return state;
  return {
    ...state,
    settings: {
      ...state.settings,
      customQuestions: [...customQuestions],
    },
    logs: appendLog(
      state.logs,
      customQuestions.length > 0
        ? `Host menambahkan ${customQuestions.length} soal kustom.`
        : 'Paket soal kustom dikosongkan.',
    ),
  };
}

/**
 * Mengacak posisi keempat pilihan jawaban dan memperbarui `correctIndex` secara akurat.
 */
export function prepareRoundQuestion(
  q: TriviaQuestion,
  rng: () => number = Math.random,
): PreparedRoundQuestion {
  const indexed = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.correctIndex,
  }));
  const shuffled = shuffleWithRng(indexed, rng);
  const nextCorrectIndex = shuffled.findIndex((item) => item.isCorrect) as 0 | 1 | 2 | 3;

  return {
    questionId: q.id,
    category: q.category,
    prompt: q.prompt,
    options: [
      shuffled[0].text,
      shuffled[1].text,
      shuffled[2].text,
      shuffled[3].text,
    ],
    correctIndex: nextCorrectIndex,
    fact: q.fact,
  };
}

function buildRoundPool(
  settings: TriviaSettings,
  usedQuestionIds: readonly string[],
  rng: () => number,
): TriviaQuestion[] {
  const activeCategories = new Set<TriviaCategory>(
    settings.categories.length > 0 ? settings.categories : TRIVIA_CATEGORIES,
  );
  const usedSet = new Set(usedQuestionIds);

  const customFiltered = settings.customQuestions.filter((q) =>
    activeCategories.has(q.category) || settings.customQuestions.length > 0,
  );
  const baseFiltered = TRIVIA_QUESTIONS.filter((q) => activeCategories.has(q.category));

  const freshCustom = shuffleWithRng(
    customFiltered.filter((q) => !usedSet.has(q.id)),
    rng,
  );
  const freshBase = shuffleWithRng(
    baseFiltered.filter((q) => !usedSet.has(q.id)),
    rng,
  );

  // Prioritaskan soal kustom & soal yang belum pernah dipakai di sesi ini
  let combined = [...freshCustom, ...freshBase];
  if (combined.length < settings.totalRounds) {
    const usedCustom = shuffleWithRng(
      customFiltered.filter((q) => usedSet.has(q.id)),
      rng,
    );
    const usedBase = shuffleWithRng(
      baseFiltered.filter((q) => usedSet.has(q.id)),
      rng,
    );
    combined = [...combined, ...usedCustom, ...usedBase];
  }

  // Fallback jika kategori terlalu sempit dibanding jumlah soal
  if (combined.length < settings.totalRounds) {
    const selectedIds = new Set(combined.map((q) => q.id));
    const extra = shuffleWithRng(
      TRIVIA_QUESTIONS.filter((q) => !selectedIds.has(q.id)),
      rng,
    );
    combined = [...combined, ...extra];
  }

  return combined.slice(0, settings.totalRounds);
}

export function startTriviaGame(
  state: TriviaHostState,
  now: number = Date.now(),
  rng: () => number = Math.random,
): { state: TriviaHostState; error?: string } {
  if (state.players.length < MIN_TRIVIA_PLAYERS) {
    return {
      state,
      error: `Minimal ${MIN_TRIVIA_PLAYERS} pemain diperlukan untuk memulai kuis.`,
    };
  }

  const chosenRaw = buildRoundPool(state.settings, state.usedQuestionIds, rng);
  const roundQueue = chosenRaw.map((q) => prepareRoundQuestion(q, rng));
  const nextUsedIds = Array.from(
    new Set([...state.usedQuestionIds, ...chosenRaw.map((q) => q.id)]),
  );

  const resetPlayers: TriviaPlayer[] = state.players.map((p) => ({
    ...p,
    score: 0,
    streak: 0,
    maxStreak: 0,
    correctCount: 0,
    fastestCount: 0,
    bestResponseMs: null,
    lastRoundPoints: 0,
  }));

  return {
    state: {
      ...state,
      phase: 'countdown',
      players: resetPlayers,
      roundQueue,
      usedQuestionIds:
        nextUsedIds.length >= TRIVIA_QUESTIONS.length ? chosenRaw.map((q) => q.id) : nextUsedIds,
      roundIndex: 0,
      phaseStartedAt: now,
      phaseEndsAt: now + COUNTDOWN_MS,
      answers: {},
      lastReveal: null,
      logs: appendLog(
        state.logs,
        `Kuis dimulai! ${roundQueue.length} soal disiapkan (${state.settings.durationSec} detik/soal).`,
      ),
      actionSeq: state.actionSeq + 1,
    },
  };
}

export function advanceToQuestion(
  state: TriviaHostState,
  now: number = Date.now(),
): TriviaHostState {
  const q = state.roundQueue[state.roundIndex];
  if (!q) {
    return {
      ...state,
      phase: 'finished',
      phaseStartedAt: now,
      phaseEndsAt: now,
      actionSeq: state.actionSeq + 1,
    };
  }

  const durationMs = state.settings.durationSec * 1000;
  return {
    ...state,
    phase: 'question',
    phaseStartedAt: now,
    phaseEndsAt: now + durationMs,
    answers: {},
    lastReveal: null,
    actionSeq: state.actionSeq + 1,
  };
}

export function submitTriviaAnswer(
  state: TriviaHostState,
  playerId: string,
  questionId: string,
  selectedIndex: 0 | 1 | 2 | 3,
  now: number = Date.now(),
): { state: TriviaHostState; allAnswered: boolean; error?: string } {
  if (state.phase !== 'question') {
    return { state, allAnswered: false, error: 'Sesi tanya jawab belum aktif.' };
  }

  const activeQuestion = state.roundQueue[state.roundIndex];
  if (!activeQuestion || activeQuestion.questionId !== questionId) {
    return { state, allAnswered: false, error: 'Soal sudah berganti.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { state, allAnswered: false, error: 'Pemain tidak terdaftar.' };
  }

  if (state.answers[playerId]) {
    return { state, allAnswered: false, error: 'Jawaban Anda sudah terkunci.' };
  }

  const durationMs = state.settings.durationSec * 1000;
  const elapsedMs = Math.min(durationMs, Math.max(0, now - state.phaseStartedAt));

  const nextAnswers = {
    ...state.answers,
    [playerId]: {
      playerId,
      selectedIndex,
      receivedAt: now,
      elapsedMs,
    },
  };

  const activeParticipants = state.players.filter((p) => p.connected || p.isBot);
  const allAnswered =
    activeParticipants.length > 0 &&
    activeParticipants.every((p) => Boolean(nextAnswers[p.id]));

  return {
    state: {
      ...state,
      answers: nextAnswers,
      actionSeq: state.actionSeq + 1,
    },
    allAnswered,
  };
}

export function revealCurrentQuestion(
  state: TriviaHostState,
  now: number = Date.now(),
): TriviaHostState {
  if (state.phase !== 'question') return state;
  const q = state.roundQueue[state.roundIndex];
  if (!q) return state;

  const durationMs = state.settings.durationSec * 1000;
  const { updatedPlayers, reveal } = scoreRoundAnswers(
    state.players,
    q,
    state.answers,
    durationMs,
  );

  const fastest = reveal.results.find((r) => r.isCorrect && r.isFastest);
  const logEntry = fastest
    ? `Soal ${state.roundIndex + 1}: ${fastest.playerName} tercepat (${(
        (fastest.elapsedMs ?? 0) /
        1000
      ).toFixed(1)} dtk, +${fastest.totalPoints} poin).`
    : `Soal ${state.roundIndex + 1} selesai. Tidak ada jawaban benar.`;

  return {
    ...state,
    phase: 'reveal',
    players: updatedPlayers,
    lastReveal: reveal,
    phaseStartedAt: now,
    phaseEndsAt: now + REVEAL_MS,
    logs: appendLog(state.logs, logEntry),
    actionSeq: state.actionSeq + 1,
  };
}

export function advanceAfterReveal(
  state: TriviaHostState,
  now: number = Date.now(),
): TriviaHostState {
  if (state.phase !== 'reveal') return state;

  const completedCount = state.roundIndex + 1;
  if (completedCount >= state.roundQueue.length) {
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    const champ = sorted[0];
    return {
      ...state,
      phase: 'finished',
      phaseStartedAt: now,
      phaseEndsAt: now,
      logs: appendLog(
        state.logs,
        champ
          ? `Kuis selesai! Juara 1: ${champ.name} (${champ.score} poin).`
          : 'Kuis selesai!',
      ),
      actionSeq: state.actionSeq + 1,
    };
  }

  // Tampilkan papan peringkat sementara setiap 5 soal
  if (completedCount % 5 === 0) {
    return {
      ...state,
      phase: 'leaderboard',
      phaseStartedAt: now,
      phaseEndsAt: now + LEADERBOARD_MS,
      actionSeq: state.actionSeq + 1,
    };
  }

  return advanceToQuestion(
    {
      ...state,
      roundIndex: state.roundIndex + 1,
    },
    now,
  );
}

export function advanceFromLeaderboard(
  state: TriviaHostState,
  now: number = Date.now(),
): TriviaHostState {
  if (state.phase !== 'leaderboard') return state;
  return advanceToQuestion(
    {
      ...state,
      roundIndex: state.roundIndex + 1,
    },
    now,
  );
}

/**
 * Menghasilkan state tersanitasi untuk pemain tertentu:
 * Saat fase `question`, kunci jawaban & fakta TIDAK pernah ikut dikirim.
 */
export function sanitizeTriviaState(
  state: TriviaHostState,
  viewerId: string,
): TriviaSanitizedState {
  const currentQ = state.roundQueue[state.roundIndex];
  const shouldIncludeQuestion =
    Boolean(currentQ) && (state.phase === 'question' || state.phase === 'reveal');

  const activeQuestion: SanitizedActiveQuestion | null =
    shouldIncludeQuestion && currentQ
      ? {
          questionId: currentQ.questionId,
          category: currentQ.category,
          prompt: currentQ.prompt,
          options: [...currentQ.options] as [string, string, string, string],
          durationSec: state.settings.durationSec,
          roundIndex: state.roundIndex,
          totalRounds: state.roundQueue.length,
          startedAt: state.phaseStartedAt,
          endsAt:
            state.phase === 'question'
              ? state.phaseEndsAt
              : state.phaseStartedAt + state.settings.durationSec * 1000,
        }
      : null;

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    settings: state.settings,
    players: state.players,
    roundIndex: state.roundIndex,
    totalRounds: state.roundQueue.length || state.settings.totalRounds,
    phaseStartedAt: state.phaseStartedAt,
    phaseEndsAt: state.phaseEndsAt,
    activeQuestion,
    answeredPlayerIds: Object.keys(state.answers),
    mySelectedIndex: state.answers[viewerId]?.selectedIndex ?? null,
    reveal: state.phase === 'reveal' ? state.lastReveal : null,
    logs: state.logs,
    actionSeq: state.actionSeq,
  };
}
