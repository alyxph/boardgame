export type Suit = 'S' | 'H' | 'D' | 'C';

export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export type CardCode = `${Rank}${Suit}`;
export type BoardCardCode = CardCode | 'FREE';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
  code: CardCode;
}

export type TeamColor = 'blue' | 'green' | 'red';

export interface Coord {
  row: number;
  col: number;
}

export type Direction = 'H' | 'V' | 'D1' | 'D2';

export interface SequenceLine {
  id: string;
  team: TeamColor;
  cells: Coord[];
  direction: Direction;
  lineKey: string;
}

export interface BoardCell {
  row: number;
  col: number;
  card: BoardCardCode;
  chip: TeamColor | null;
  locked: boolean;
}

export type GamePhase = 'waiting' | 'playing' | 'finished';

export type SequenceWinMode = 'target' | 'exhaust';

export type SequenceFinishReason =
  | 'target_reached'
  | 'board_full'
  | 'cards_exhausted'
  | 'no_moves';

export interface Player {
  id: string;
  name: string;
  team: TeamColor;
  isHost: boolean;
  isBot?: boolean;
  connected: boolean;
}

export interface PublicPlayer extends Player {
  cardCount: number;
}

export interface LastMove {
  playerId: string;
  playerName: string;
  team: TeamColor;
  card?: Card;
  action: 'place' | 'remove' | 'exchange_dead' | 'pass';
  row?: number;
  col?: number;
  timestamp: number;
}

export interface HostGameState {
  roomCode: string;
  phase: GamePhase;
  teamCount: 2 | 3;
  targetSequences: 1 | 2;
  winMode: SequenceWinMode;
  finishReason: SequenceFinishReason | null;
  players: Player[];
  board: BoardCell[][];
  deck: Card[];
  discardPile: Card[];
  hands: Record<string, Card[]>;
  sequences: SequenceLine[];
  currentTurnIndex: number;
  hasExchangedDeadCardThisTurn: boolean;
  winnerTeam: TeamColor | null;
  lastPlayedCard: Card | null;
  lastMove: LastMove | null;
  actionLog: string[];
}

export interface SanitizedGameState {
  roomCode: string;
  phase: GamePhase;
  teamCount: 2 | 3;
  targetSequences: 1 | 2;
  winMode: SequenceWinMode;
  finishReason: SequenceFinishReason | null;
  players: PublicPlayer[];
  board: BoardCell[][];
  deckCount: number;
  discardPileCount: number;
  myPlayerId: string;
  myHand: Card[];
  sequences: SequenceLine[];
  currentTurnPlayerId: string | null;
  hasExchangedDeadCardThisTurn: boolean;
  winnerTeam: TeamColor | null;
  lastPlayedCard: Card | null;
  lastMove: LastMove | null;
  actionLog: string[];
}

export type ClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'SELECT_TEAM'; team: TeamColor }
  | { type: 'PLAY_CARD'; cardId: string; row: number; col: number }
  | { type: 'EXCHANGE_DEAD_CARD'; cardId: string }
  | { type: 'PASS_TURN' }
  | { type: 'PING' }
  | { type: 'LEAVE_ROOM' };

export type HostMessage =
  | { type: 'JOIN_ACCEPTED'; playerId: string; state: SanitizedGameState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: SanitizedGameState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'PONG' }
  | { type: 'HOST_CLOSED'; reason: string };

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export const TEAM_LABELS: Record<TeamColor, string> = {
  blue: 'Tim Biru',
  green: 'Tim Hijau',
  red: 'Tim Merah',
};

export const SUIT_SYMBOLS: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};
