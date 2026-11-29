import type { GamePhase } from '../../types/game';

export type PlayerColor = 'blue' | 'green' | 'orange' | 'pink' | 'purple' | 'red';
export type CardColor = PlayerColor | 'neutral';

export const TACTA_PLAYER_COLORS: readonly PlayerColor[] = [
  'blue',
  'green',
  'orange',
  'pink',
  'purple',
  'red',
] as const;

export type ColorSymbol = 'diamond' | 'leaf' | 'sun' | 'heart' | 'star' | 'hex' | 'none';

export const TACTA_COLOR_META: Record<
  CardColor,
  {
    label: string;
    stroke: string;
    fill: string;
    filledShapeFill: string;
    glow: string;
    dotClass: string;
    badgeClass: string;
    symbol: ColorSymbol;
  }
> = {
  blue: {
    label: 'Biru',
    stroke: '#38BDF8',
    fill: 'rgba(56, 189, 248, 0.14)',
    filledShapeFill: 'rgba(56, 189, 248, 0.34)',
    glow: 'rgba(56, 189, 248, 0.58)',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-50 border-sky-300 text-sky-800',
    symbol: 'diamond',
  },
  green: {
    label: 'Hijau',
    stroke: '#34D399',
    fill: 'rgba(52, 211, 153, 0.14)',
    filledShapeFill: 'rgba(52, 211, 153, 0.34)',
    glow: 'rgba(52, 211, 153, 0.58)',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 border-emerald-300 text-emerald-800',
    symbol: 'leaf',
  },
  orange: {
    label: 'Oranye',
    stroke: '#FB923C',
    fill: 'rgba(251, 146, 60, 0.14)',
    filledShapeFill: 'rgba(251, 146, 60, 0.36)',
    glow: 'rgba(251, 146, 60, 0.58)',
    dotClass: 'bg-orange-500',
    badgeClass: 'bg-orange-50 border-orange-300 text-orange-800',
    symbol: 'sun',
  },
  pink: {
    label: 'Pink',
    stroke: '#F472B6',
    fill: 'rgba(244, 114, 182, 0.14)',
    filledShapeFill: 'rgba(244, 114, 182, 0.34)',
    glow: 'rgba(244, 114, 182, 0.58)',
    dotClass: 'bg-pink-500',
    badgeClass: 'bg-pink-50 border-pink-300 text-pink-800',
    symbol: 'heart',
  },
  purple: {
    label: 'Ungu',
    stroke: '#C084FC',
    fill: 'rgba(192, 132, 252, 0.14)',
    filledShapeFill: 'rgba(192, 132, 252, 0.34)',
    glow: 'rgba(192, 132, 252, 0.58)',
    dotClass: 'bg-purple-500',
    badgeClass: 'bg-purple-50 border-purple-300 text-purple-800',
    symbol: 'star',
  },
  red: {
    label: 'Merah',
    stroke: '#F87171',
    fill: 'rgba(248, 113, 113, 0.14)',
    filledShapeFill: 'rgba(248, 113, 113, 0.34)',
    glow: 'rgba(248, 113, 113, 0.58)',
    dotClass: 'bg-red-500',
    badgeClass: 'bg-red-50 border-red-300 text-red-800',
    symbol: 'hex',
  },
  neutral: {
    label: 'Netral',
    stroke: '#475569',
    fill: 'rgba(100, 116, 139, 0.12)',
    filledShapeFill: 'rgba(100, 116, 139, 0.2)',
    glow: 'rgba(100, 116, 139, 0.42)',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 border-slate-300 text-slate-700',
    symbol: 'none',
  },
};

export type ShapeKind = 'square' | 'rectangle' | 'triangle';
export type ShapePlacement =
  | 'corner-square'
  | 'edge-square'
  | 'edge-rectangle'
  | 'corner-triangle'
  | 'edge-triangle';
export type CardSuit = 'circle' | 'square' | 'triangle';
export type TactaPlayStyle = 'standard' | 'free_play';
export type TactaSuitCount = 1 | 2 | 3;

export interface TableBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface CardDot {
  id: string;
  x: number;
  y: number;
}

export interface CardShape {
  id: string;
  kind: ShapeKind;
  placement: ShapePlacement;
  filled: boolean;
  dotCount: 0 | 1 | 2 | 3;
  dots: CardDot[];
  vertices: Point2D[];
}

export interface CardTemplate {
  id: string;
  name: string;
  suit: CardSuit | null;
  value: number;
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
  playStyle: TactaPlayStyle;
  suitCount: TactaSuitCount;
  players: TactaPlayer[];
  decks: Record<string, DeckCard[]>;
  boardCards: BoardCard[];
  currentTurnIndex: number;
  turnNumber: number;
  lastPlacedCardId: string | null;
  firstFinisherId: string | null;
  winnerIds: string[];
  wonByTieBreaker: boolean;
  logs: string[];
  lastActionSeq: number;
  lastActionType: 'place' | 'place_free' | null;
}

export interface TactaSanitizedState {
  roomCode: string;
  phase: GamePhase;
  showLiveScore: boolean;
  playStyle: TactaPlayStyle;
  suitCount: TactaSuitCount;
  players: TactaPublicPlayer[];
  boardCards: BoardCard[];
  currentTurnIndex: number;
  turnNumber: number;
  lastPlacedCardId: string | null;
  firstFinisherId: string | null;
  winnerIds: string[];
  wonByTieBreaker: boolean;
  logs: string[];
  lastActionSeq: number;
  lastActionType: 'place' | 'place_free' | null;
  /** Hanya 1–2 kartu terluar yang boleh dimainkan (Atas & Bawah tumpukan tertutup) */
  myHand: DeckCard[];
  myDeckCount: number;
  scores: Record<string, PlayerScoreEntry> | null;
  visibleDots: VisibleDotInfo[] | null;
  mustPlaceFreeArea: boolean;
}

export interface PlaceCardAction {
  cardId: string;
  targetCardId: string;
  targetShapeId: string;
  candidateIndex: number;
}

export interface PlaceFreeAreaAction {
  cardId: string;
  x: number;
  y: number;
  rotationDeg: number;
  flipped: boolean;
}

export type TactaClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'PLACE_CARD'; action: PlaceCardAction }
  | { type: 'PLACE_FREE_AREA'; action: PlaceFreeAreaAction }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PING' };

export type TactaHostMessage =
  | { type: 'JOIN_ACCEPTED'; state: TactaSanitizedState; assignedPlayerId: string }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: TactaSanitizedState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'HOST_CLOSED'; reason: string }
  | { type: 'PONG' };
