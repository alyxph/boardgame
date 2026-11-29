import type { GamePhase } from '../../types/game';

export type PlayerColor = 'cyan' | 'magenta' | 'amber' | 'emerald' | 'orange' | 'purple';
export type CardColor = PlayerColor | 'neutral';

export const TACTA_PLAYER_COLORS: readonly PlayerColor[] = [
  'cyan',
  'magenta',
  'amber',
  'emerald',
  'orange',
  'purple',
] as const;

export const TACTA_COLOR_META: Record<
  CardColor,
  {
    label: string;
    stroke: string;
    fill: string;
    glow: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  cyan: {
    label: 'Cyan',
    stroke: '#22D3EE',
    fill: 'rgba(34, 211, 238, 0.22)',
    glow: 'rgba(34, 211, 238, 0.55)',
    dotClass: 'bg-cyan-500',
    badgeClass: 'bg-cyan-50 border-cyan-300 text-cyan-800',
  },
  magenta: {
    label: 'Magenta',
    stroke: '#F472B6',
    fill: 'rgba(244, 114, 182, 0.22)',
    glow: 'rgba(244, 114, 182, 0.55)',
    dotClass: 'bg-pink-500',
    badgeClass: 'bg-pink-50 border-pink-300 text-pink-800',
  },
  amber: {
    label: 'Amber',
    stroke: '#FBBF24',
    fill: 'rgba(251, 191, 36, 0.22)',
    glow: 'rgba(251, 191, 36, 0.55)',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 border-amber-300 text-amber-800',
  },
  emerald: {
    label: 'Zamrud',
    stroke: '#34D399',
    fill: 'rgba(52, 211, 153, 0.22)',
    glow: 'rgba(52, 211, 153, 0.55)',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 border-emerald-300 text-emerald-800',
  },
  orange: {
    label: 'Oranye',
    stroke: '#FB923C',
    fill: 'rgba(251, 146, 60, 0.22)',
    glow: 'rgba(251, 146, 60, 0.55)',
    dotClass: 'bg-orange-500',
    badgeClass: 'bg-orange-50 border-orange-300 text-orange-800',
  },
  purple: {
    label: 'Ungu',
    stroke: '#C084FC',
    fill: 'rgba(192, 132, 252, 0.22)',
    glow: 'rgba(192, 132, 252, 0.55)',
    dotClass: 'bg-purple-500',
    badgeClass: 'bg-purple-50 border-purple-300 text-purple-800',
  },
  neutral: {
    label: 'Netral',
    stroke: '#94A3B8',
    fill: 'rgba(148, 163, 184, 0.2)',
    glow: 'rgba(148, 163, 184, 0.45)',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 border-slate-300 text-slate-700',
  },
};

export type ShapeKind = 'square' | 'rectangle' | 'triangle';

export interface Point2D {
  x: number;
  y: number;
}

export interface CardShape {
  id: string;
  kind: ShapeKind;
  vertices: Point2D[];
}

export interface CardDot {
  id: string;
  x: number;
  y: number;
}

export interface CardTemplate {
  id: string;
  name: string;
  shapes: CardShape[];
  dots: CardDot[];
}

export interface CardTransform {
  /** World X coordinate of the card center */
  x: number;
  /** World Y coordinate of the card center */
  y: number;
  /** Clockwise rotation in degrees (multiples of 45) */
  rotationDeg: number;
  /** Horizontal mirror (x -> CARD_WIDTH - x) applied in local space before rotation */
  flipped: boolean;
}

export interface BoardCard extends CardTransform {
  id: string;
  templateId: string;
  ownerId: string | null;
  color: CardColor;
  zIndex: number;
}

export interface SnapCandidate extends CardTransform {
  playedShapeId: string;
  targetCardId: string;
  targetShapeId: string;
}

export interface DeckCard {
  id: string;
  templateId: string;
}

export interface TactaPlayer {
  id: string;
  name: string;
  color: PlayerColor;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
}

export interface TactaPublicPlayer extends TactaPlayer {
  remainingCards: number;
  score: number | null;
}

export interface VisibleDotInfo {
  cardId: string;
  dotId: string;
  ownerId: string;
  color: PlayerColor;
  x: number;
  y: number;
}

export interface PlayerScoreEntry {
  playerId: string;
  score: number;
  totalDotsPlaced: number;
  cardsPlaced: number;
}

export interface TactaHostState {
  roomCode: string;
  phase: GamePhase;
  showLiveScore: boolean;
  players: TactaPlayer[];
  decks: Record<string, DeckCard[]>;
  boardCards: BoardCard[];
  currentTurnIndex: number;
  consecutivePasses: number;
  turnNumber: number;
  lastPlacedCardId: string | null;
  winnerIds: string[];
  logs: string[];
  lastActionSeq: number;
  lastActionType: 'place' | 'pass' | null;
}

export interface TactaSanitizedState {
  roomCode: string;
  phase: GamePhase;
  showLiveScore: boolean;
  players: TactaPublicPlayer[];
  boardCards: BoardCard[];
  currentTurnIndex: number;
  consecutivePasses: number;
  turnNumber: number;
  lastPlacedCardId: string | null;
  winnerIds: string[];
  logs: string[];
  lastActionSeq: number;
  lastActionType: 'place' | 'pass' | null;
  myHand: DeckCard[];
  myDeckCount: number;
  scores: Record<string, PlayerScoreEntry> | null;
  visibleDots: VisibleDotInfo[] | null;
  canPass: boolean;
}

export interface PlaceCardAction {
  cardId: string;
  targetCardId: string;
  targetShapeId: string;
  candidateIndex: number;
}

export type TactaClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'PLACE_CARD'; action: PlaceCardAction }
  | { type: 'PASS_TURN' }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PING' };

export type TactaHostMessage =
  | { type: 'JOIN_ACCEPTED'; state: TactaSanitizedState; assignedPlayerId: string }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: TactaSanitizedState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'HOST_CLOSED'; reason: string }
  | { type: 'PONG' };
