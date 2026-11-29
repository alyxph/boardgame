export type CheckersVariant = 'classic' | 'brazilian8' | 'international10';
export type PieceColor = 'black' | 'white';
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type BoardTheme = 'cyan' | 'wood' | 'slate';
export type TurnTimerOption = 0 | 30 | 60;

export interface Coord {
  row: number;
  col: number;
}

export interface CheckersPiece {
  id: string;
  color: PieceColor;
  isKing: boolean;
}

export type BoardGrid = (CheckersPiece | null)[][];

export interface CheckersMoveStep {
  from: Coord;
  to: Coord;
  captured: Coord | null;
  promotesOnStep: boolean;
}

export interface CapturePath {
  steps: CheckersMoveStep[];
  capturedCoords: Coord[];
}

export interface MultiJumpLock {
  piecePos: Coord;
  capturedCoords: Coord[];
  startPos: Coord;
}

export interface CheckersSettings {
  variant: CheckersVariant;
  forcedCapture: boolean;
  firstTurn: PieceColor;
  hostColor: PieceColor;
  turnTimerSec: TurnTimerOption;
  botDifficulty: BotDifficulty;
}

export interface CheckersPlayer {
  id: string;
  name: string;
  color: PieceColor;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
}

export interface MoveHistoryEntry {
  moveNumber: number;
  color: PieceColor;
  notation: string;
  capturedCount: number;
  promoted: boolean;
}

export interface DrawOffer {
  fromColor: PieceColor;
  fromName: string;
}

export type GameEndReason =
  | 'no_pieces'
  | 'no_moves'
  | 'resign'
  | 'timeout'
  | 'draw_40_moves'
  | 'draw_threefold'
  | 'draw_agreed';

export interface CheckersLastMove {
  from: Coord;
  to: Coord;
  captured: Coord[];
  seq: number;
}

export interface CheckersState {
  roomCode: string;
  phase: 'waiting' | 'playing' | 'finished';
  settings: CheckersSettings;
  boardSize: number;
  board: BoardGrid;
  players: CheckersPlayer[];
  currentTurn: PieceColor;
  multiJump: MultiJumpLock | null;
  quietMoveCount: number;
  positionCounts: Record<string, number>;
  history: MoveHistoryEntry[];
  lastMove: CheckersLastMove | null;
  capturedByColor: { black: number; white: number };
  drawOffer: DrawOffer | null;
  winnerColor: PieceColor | null;
  isDraw: boolean;
  endReason: GameEndReason | null;
  turnEndsAt: number | null;
  turnNumber: number;
}

export type CheckersClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'MAKE_MOVE'; from: Coord; to: Coord }
  | { type: 'OFFER_DRAW' }
  | { type: 'RESPOND_DRAW'; accept: boolean }
  | { type: 'RESIGN' }
  | { type: 'REQUEST_REMATCH' }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PING' };

export type CheckersHostMessage =
  | { type: 'JOIN_ACCEPTED'; playerId: string; state: CheckersState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: CheckersState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'HOST_CLOSED'; reason: string }
  | { type: 'PONG' };

export const CHECKERS_COLOR_LABEL: Record<PieceColor, string> = {
  black: 'Hitam',
  white: 'Putih',
};

export const CHECKERS_VARIANT_META: Record<
  CheckersVariant,
  { label: string; shortLabel: string; description: string }
> = {
  classic: {
    label: 'Checkers Klasik (8×8)',
    shortLabel: 'Klasik 8×8',
    description: 'Makan maju saja, Raja melangkah 1 petak.',
  },
  brazilian8: {
    label: 'Draughts Brasil (8×8)',
    shortLabel: 'Draughts 8×8',
    description: 'Raja terbang, wajib tangkap terbanyak.',
  },
  international10: {
    label: 'Draughts Internasional (10×10)',
    shortLabel: 'Internasional 10×10',
    description: 'Papan 10×10 (20 bidak), Raja terbang.',
  },
};
