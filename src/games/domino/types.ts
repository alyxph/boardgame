export type DominoMode = 'solo' | 'team2v2';
export type DominoTeam = 'blue' | 'green';
export type DominoSide = 'left' | 'right';
export type DominoPhase = 'waiting' | 'playing' | 'round_over' | 'finished';

export const DOMINO_TEAM_LABELS: Record<DominoTeam, string> = {
  blue: 'Tim Biru',
  green: 'Tim Hijau',
};

export interface DominoTile {
  id: string;
  /** Nilai pip sisi pertama (0 <= a <= b <= 6) */
  a: number;
  /** Nilai pip sisi kedua */
  b: number;
}

export interface PlacedDomino {
  tile: DominoTile;
  /** Nilai pip pada sisi kiri (ujung ke arah kiri rantai) */
  leftVal: number;
  /** Nilai pip pada sisi kanan (ujung ke arah kanan rantai) */
  rightVal: number;
  isDouble: boolean;
  playedByPlayerId: string;
}

export interface DominoPlayerPublic {
  id: string;
  name: string;
  team: DominoTeam | null;
  seatIndex: number;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  handCount: number;
  score: number;
}

export interface DominoHostPlayer extends DominoPlayerPublic {
  hand: DominoTile[];
}

export interface DominoLastMove {
  playerId: string;
  playerName: string;
  action: 'play' | 'draw' | 'pass';
  tile?: DominoTile;
  side?: DominoSide;
}

export interface DominoRoundSummary {
  roundNumber: number;
  reason: 'domino' | 'deadlock';
  winnerPlayerId: string | null;
  winnerTeam: DominoTeam | null;
  pointsAwarded: number;
  isDraw: boolean;
  playerPips: Record<string, number>;
  teamPips?: { blue: number; green: number };
  revealedHands: Record<string, DominoTile[]>;
}

export interface DominoHostState {
  roomCode: string;
  phase: DominoPhase;
  mode: DominoMode;
  targetScore: number;
  roundNumber: number;
  players: DominoHostPlayer[];
  board: PlacedDomino[];
  leftEnd: number | null;
  rightEnd: number | null;
  boneyard: DominoTile[];
  currentTurnPlayerId: string | null;
  consecutivePasses: number;
  passedNumbersByPlayer: Record<string, number[]>;
  teamScores: { blue: number; green: number };
  lastMove: DominoLastMove | null;
  lastRoundSummary: DominoRoundSummary | null;
  winnerPlayerId: string | null;
  winnerTeam: DominoTeam | null;
  logs: string[];
}

export interface DominoSanitizedState {
  roomCode: string;
  phase: DominoPhase;
  mode: DominoMode;
  targetScore: number;
  roundNumber: number;
  players: DominoPlayerPublic[];
  myPlayerId: string;
  myHand: DominoTile[];
  board: PlacedDomino[];
  leftEnd: number | null;
  rightEnd: number | null;
  boneyardCount: number;
  currentTurnPlayerId: string | null;
  consecutivePasses: number;
  passedNumbersByPlayer: Record<string, number[]>;
  teamScores: { blue: number; green: number };
  lastMove: DominoLastMove | null;
  lastRoundSummary: DominoRoundSummary | null;
  winnerPlayerId: string | null;
  winnerTeam: DominoTeam | null;
  logs: string[];
}

export type DominoClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'PLAY_TILE'; tileId: string; side: DominoSide }
  | { type: 'DRAW_TILE' }
  | { type: 'PASS_TURN' }
  | { type: 'PING' }
  | { type: 'LEAVE_ROOM' };

export type DominoHostMessage =
  | { type: 'JOIN_ACCEPTED'; playerId: string; state: DominoSanitizedState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: DominoSanitizedState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'PONG' }
  | { type: 'HOST_CLOSED'; reason: string };
