export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';

export type UnoNumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type UnoActionValue = 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';
export type UnoCardValue = UnoNumberValue | UnoActionValue;

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoCardValue;
}

export type UnoMatchMode = 'single_round' | 'target_score';

export interface UnoSettings {
  matchMode: UnoMatchMode;
  targetScore: number;
  stacking: boolean;
}

export type UnoPhase = 'waiting' | 'playing' | 'round_over' | 'finished';

export type UnoLastActionType =
  | 'start'
  | 'play'
  | 'play_uno'
  | 'draw'
  | 'draw_penalty'
  | 'pass'
  | 'call_uno'
  | 'catch_uno'
  | 'round_win';

export interface UnoLastAction {
  seq: number;
  type: UnoLastActionType;
  playerId: string;
  playerName: string;
  text: string;
  card?: UnoCard;
  chosenColor?: UnoColor;
}

export interface UnoPlayerScoreBreakdown {
  playerId: string;
  playerName: string;
  remainingCards: number;
  pointsContributed: number;
  totalScore: number;
}

export interface UnoRoundSummary {
  roundNumber: number;
  winnerId: string;
  winnerName: string;
  pointsEarned: number;
  playerBreakdowns: UnoPlayerScoreBreakdown[];
}

export interface UnoPlayer {
  id: string;
  name: string;
  score: number;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
}

export interface UnoPublicPlayer extends UnoPlayer {
  cardCount: number;
  hasCalledUno: boolean;
}

export interface UnoHostState {
  roomCode: string;
  phase: UnoPhase;
  players: UnoPlayer[];
  hands: Record<string, UnoCard[]>;
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: UnoColor;
  direction: 1 | -1;
  currentTurnIndex: number;
  pendingDrawCount: number;
  pendingDrawType: 'draw2' | 'wild4' | null;
  drawnCardId: string | null;
  unoArmedByPlayer: Record<string, boolean>;
  unoVulnerablePlayerId: string | null;
  settings: UnoSettings;
  roundNumber: number;
  roundHistory: UnoRoundSummary[];
  lastRoundSummary: UnoRoundSummary | null;
  winnerId: string | null;
  lastActionSeq: number;
  lastAction: UnoLastAction | null;
}

export interface UnoSanitizedState {
  roomCode: string;
  phase: UnoPhase;
  myPlayerId: string;
  myHand: UnoCard[];
  playableCardIds: string[];
  players: UnoPublicPlayer[];
  drawPileCount: number;
  discardPreview: UnoCard[];
  topCard: UnoCard | null;
  activeColor: UnoColor;
  direction: 1 | -1;
  currentTurnIndex: number;
  pendingDrawCount: number;
  pendingDrawType: 'draw2' | 'wild4' | null;
  drawnCardId: string | null;
  unoArmed: boolean;
  unoVulnerablePlayerId: string | null;
  settings: UnoSettings;
  roundNumber: number;
  roundHistory: UnoRoundSummary[];
  lastRoundSummary: UnoRoundSummary | null;
  winnerId: string | null;
  lastActionSeq: number;
  lastAction: UnoLastAction | null;
}

export type UnoBotMove =
  | { type: 'PLAY_CARD'; cardId: string; chosenColor?: UnoColor; callUnoFirst?: boolean }
  | { type: 'DRAW_CARD' }
  | { type: 'PASS_TURN' };

export interface UnoEmoteEvent {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
}

export type UnoClientMessage =
  | { type: 'PING' }
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PLAY_CARD'; cardId: string; chosenColor?: UnoColor }
  | { type: 'DRAW_CARD' }
  | { type: 'PASS_TURN' }
  | { type: 'CALL_UNO' }
  | { type: 'CATCH_UNO' }
  | { type: 'SEND_EMOTE'; emoji: string };

export type UnoHostMessage =
  | { type: 'PONG' }
  | { type: 'JOIN_ACCEPTED'; assignedPlayerId: string; state: UnoSanitizedState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: UnoSanitizedState }
  | { type: 'EMOTE_EVENT'; event: UnoEmoteEvent }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'HOST_CLOSED'; reason: string };
