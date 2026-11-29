export type TriviaCategory =
  | 'film'
  | 'music'
  | 'history'
  | 'science'
  | 'sports'
  | 'misc';

export interface TriviaQuestion {
  id: string;
  category: TriviaCategory;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  fact?: string;
}

export interface TriviaSettings {
  categories: TriviaCategory[];
  durationSec: 10 | 15 | 20;
  totalRounds: 10 | 15 | 20;
  customQuestions: TriviaQuestion[];
}

export type TriviaPhase =
  | 'waiting'
  | 'countdown'
  | 'question'
  | 'reveal'
  | 'leaderboard'
  | 'finished';

export interface TriviaPlayer {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  score: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  fastestCount: number;
  bestResponseMs: number | null;
  lastRoundPoints: number;
}

export interface PreparedRoundQuestion {
  questionId: string;
  category: TriviaCategory;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  fact?: string;
}

export interface LockedAnswer {
  playerId: string;
  selectedIndex: 0 | 1 | 2 | 3;
  receivedAt: number;
  elapsedMs: number;
}

export interface RoundPlayerResult {
  playerId: string;
  playerName: string;
  selectedIndex: 0 | 1 | 2 | 3 | null;
  isCorrect: boolean;
  elapsedMs: number | null;
  basePoints: number;
  fastestBonus: number;
  streakBonus: number;
  totalPoints: number;
  rank: number | null;
  isFastest: boolean;
  streakAfter: number;
}

export interface RoundRevealData {
  questionId: string;
  category: TriviaCategory;
  correctIndex: 0 | 1 | 2 | 3;
  fact?: string;
  results: RoundPlayerResult[];
}

/**
 * Payload soal yang aman dikirim ke semua Client saat fase `question`:
 * tidak pernah mengandung `correctIndex` ataupun `fact`.
 */
export interface SanitizedActiveQuestion {
  questionId: string;
  category: TriviaCategory;
  prompt: string;
  options: [string, string, string, string];
  durationSec: number;
  roundIndex: number;
  totalRounds: number;
  startedAt: number;
  endsAt: number;
}

export interface TriviaHostState {
  roomCode: string;
  phase: TriviaPhase;
  settings: TriviaSettings;
  players: TriviaPlayer[];
  roundQueue: PreparedRoundQuestion[];
  usedQuestionIds: string[];
  roundIndex: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  answers: Record<string, LockedAnswer>;
  lastReveal: RoundRevealData | null;
  logs: string[];
  actionSeq: number;
}

export interface TriviaSanitizedState {
  roomCode: string;
  phase: TriviaPhase;
  settings: TriviaSettings;
  players: TriviaPlayer[];
  roundIndex: number;
  totalRounds: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  activeQuestion: SanitizedActiveQuestion | null;
  answeredPlayerIds: string[];
  mySelectedIndex: 0 | 1 | 2 | 3 | null;
  reveal: RoundRevealData | null;
  logs: string[];
  actionSeq: number;
}

export type TriviaClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'SUBMIT_ANSWER'; questionId: string; selectedIndex: 0 | 1 | 2 | 3 }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PING' };

export type TriviaHostMessage =
  | { type: 'JOIN_ACCEPTED'; playerId: string; state: TriviaSanitizedState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: TriviaSanitizedState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'HOST_CLOSED'; reason: string }
  | { type: 'PONG' };
