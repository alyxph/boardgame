export type WallOrientation = 'H' | 'V';
export type QuoridorColor = 'blue' | 'terracotta' | 'emerald' | 'purple';
export type QuoridorPhase = 'waiting' | 'playing' | 'finished';

export interface QuoridorCoord {
  r: number;
  c: number;
}

export interface QuoridorWall {
  id: string;
  r: number;
  c: number;
  orientation: WallOrientation;
  placedByPlayerId: string;
}

export interface QuoridorGoal {
  axis: 'r' | 'c';
  value: 0 | 8;
}

export const QUORIDOR_COLOR_META: Record<
  QuoridorColor,
  { label: string; hex: string; dotClass: string; badgeClass: string }
> = {
  blue: {
    label: 'Biru Tua',
    hex: '#1D4ED8',
    dotClass: 'bg-[#1D4ED8]',
    badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  terracotta: {
    label: 'Merah Bata',
    hex: '#C2410C',
    dotClass: 'bg-[#C2410C]',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
  },
  emerald: {
    label: 'Hijau Zamrud',
    hex: '#059669',
    dotClass: 'bg-[#059669]',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  purple: {
    label: 'Ungu',
    hex: '#7C3AED',
    dotClass: 'bg-[#7C3AED]',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-300',
  },
};

export interface QuoridorPlayer {
  id: string;
  name: string;
  seatIndex: number;
  color: QuoridorColor;
  pos: QuoridorCoord;
  goal: QuoridorGoal;
  wallsLeft: number;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
}

export interface QuoridorLastAction {
  seq: number;
  playerId: string;
  playerName: string;
  type: 'move' | 'wall';
  fromPos?: QuoridorCoord;
  toPos?: QuoridorCoord;
  wallId?: string;
}

export interface QuoridorState {
  roomCode: string;
  phase: QuoridorPhase;
  maxPlayers: 2 | 4;
  players: QuoridorPlayer[];
  walls: QuoridorWall[];
  currentTurnIndex: number;
  turnNumber: number;
  lastAction: QuoridorLastAction | null;
  winnerId: string | null;
  logs: string[];
}

export type QuoridorClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'START_GAME' }
  | { type: 'MOVE_PAWN'; r: number; c: number }
  | { type: 'PLACE_WALL'; r: number; c: number; orientation: WallOrientation }
  | { type: 'PING' }
  | { type: 'LEAVE_ROOM' };

export type QuoridorHostMessage =
  | { type: 'JOIN_ACCEPTED'; playerId: string; state: QuoridorState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: QuoridorState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'PONG' }
  | { type: 'HOST_CLOSED'; reason: string };
