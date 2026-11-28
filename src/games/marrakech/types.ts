export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type MarrakechColor = 'terracotta' | 'mustard' | 'teal' | 'purple';
export type TurnPhase = 'CHOOSE_DIRECTION' | 'ROLL_DICE' | 'PLACE_RUG';
export type MarrakechGamePhase = 'waiting' | 'playing' | 'finished';

export const MARRAKECH_COLORS: readonly MarrakechColor[] = [
  'terracotta',
  'mustard',
  'teal',
  'purple',
] as const;

export const MARRAKECH_COLOR_META: Record<
  MarrakechColor,
  { label: string; bg: string; border: string; badge: string; hex: string }
> = {
  terracotta: {
    label: 'Merah Bata',
    bg: 'bg-[#C2410C]',
    border: 'border-[#7C2D12]',
    badge: 'bg-orange-100 text-orange-900 border-orange-300',
    hex: '#C2410C',
  },
  mustard: {
    label: 'Kuning Mustard',
    bg: 'bg-[#CA8A04]',
    border: 'border-[#713F12]',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    hex: '#CA8A04',
  },
  teal: {
    label: 'Biru Toska',
    bg: 'bg-[#0F766E]',
    border: 'border-[#134E4A]',
    badge: 'bg-teal-100 text-teal-900 border-teal-300',
    hex: '#0F766E',
  },
  purple: {
    label: 'Ungu',
    bg: 'bg-[#6D28D9]',
    border: 'border-[#4C1D95]',
    badge: 'bg-purple-100 text-purple-900 border-purple-300',
    hex: '#6D28D9',
  },
};

export interface Coord {
  r: number;
  c: number;
}

export interface AssamPosition {
  r: number;
  c: number;
  dir: Direction;
}

export interface BoardCellData {
  ownerId: string;
  rugId: string;
}

export interface RugPlacement {
  cell1: Coord;
  cell2: Coord;
}

export interface MarrakechPlayer {
  id: string;
  name: string;
  color: MarrakechColor;
  dirhams: number;
  rugsLeft: number;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  eliminated: boolean;
}

export interface RollEvent {
  eventId: number;
  playerId: string;
  roll: number;
  path: AssamPosition[];
}

export interface RentEvent {
  eventId: number;
  payerId: string;
  payerName: string;
  receiverId: string;
  receiverName: string;
  amountDue: number;
  amountPaid: number;
  bankrupted: boolean;
  cluster: Coord[];
}

export interface PlayerStanding {
  playerId: string;
  name: string;
  color: MarrakechColor;
  dirhams: number;
  visibleTiles: number;
  totalScore: number;
  eliminated: boolean;
}

export interface MarrakechState {
  roomCode: string;
  phase: MarrakechGamePhase;
  turnPhase: TurnPhase;
  fastModeForTwo: boolean;
  players: MarrakechPlayer[];
  board: (BoardCellData | null)[][];
  assam: AssamPosition;
  currentTurnIndex: number;
  nextRugSeq: number;
  eventCounter: number;
  lastRollEvent: RollEvent | null;
  lastRentEvent: RentEvent | null;
  standings: PlayerStanding[] | null;
  winnerId: string | null;
  logs: string[];
}

export type MarrakechClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'START_GAME' }
  | { type: 'CHOOSE_DIRECTION'; dir: Direction }
  | { type: 'ROLL_DICE' }
  | { type: 'PLACE_RUG'; cell1: Coord; cell2: Coord }
  | { type: 'PING' }
  | { type: 'LEAVE_ROOM' };

export type MarrakechHostMessage =
  | { type: 'JOIN_ACCEPTED'; playerId: string; state: MarrakechState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: MarrakechState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'PONG' }
  | { type: 'HOST_CLOSED'; reason: string };
