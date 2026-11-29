export type GWTheme = 'people' | 'food' | 'number';

export type Gender = 'pria' | 'wanita';
export type HairColor = 'hitam' | 'cokelat' | 'pirang' | 'merah' | 'putih';
export type HairStyle = 'pendek' | 'panjang' | 'keriting' | 'botak';
export type SkinTone = 'terang' | 'sawo' | 'gelap';
export type EyeColor = 'cokelat' | 'biru' | 'hijau';

export interface CharacterTraits {
  gender: Gender;
  hairColor: HairColor;
  hairStyle: HairStyle;
  bald: boolean;
  glasses: boolean;
  hat: boolean;
  mustache: boolean;
  beard: boolean;
  earrings: boolean;
  rosyCheeks: boolean;
  skinTone: SkinTone;
  eyeColor: EyeColor;
  shirtColor: string;
}

export interface GWCharacter {
  id: string;
  name: string;
  traits: CharacterTraits;
}

export interface FoodTraits {
  broth: boolean;
  heavy: boolean;
  cold: boolean;
  bowl: boolean;
  indonesian: boolean;
  sweet: boolean;
  savory: boolean;
  spicy: boolean;
  fried: boolean;
  grilled: boolean;
  meat: boolean;
  chicken: boolean;
  beef: boolean;
  seafood: boolean;
  noodle: boolean;
  rice: boolean;
  sauce: boolean;
  breadCheese: boolean;
}

export interface GWFoodItem {
  id: string;
  name: string;
  accentColor: string;
  traits: FoodTraits;
}

export interface NumberTraits {
  gt12: boolean;
  twoDigits: boolean;
  lte6: boolean;
  between7And18: boolean;
  teens: boolean;
  gt18: boolean;
  even: boolean;
  prime: boolean;
  mult3: boolean;
  mult4: boolean;
  mult5: boolean;
  square: boolean;
  hasDigit1: boolean;
  hasDigit2: boolean;
  endsHigh: boolean;
  digitSumEven: boolean;
  div24: boolean;
  twenties: boolean;
}

export interface GWNumberItem {
  id: string;
  value: number;
  name: string;
  accentColor: string;
  traits: NumberTraits;
}

export interface GWBoardItem {
  id: string;
  name: string;
  theme: GWTheme;
  character?: GWCharacter;
  food?: GWFoodItem;
  numberItem?: GWNumberItem;
}

export interface PresetQuestion {
  id: string;
  category: string;
  text: string;
}

export type TurnStage = 'asking' | 'answering' | 'eliminating';
export type GWPhase = 'waiting' | 'selecting' | 'playing' | 'finished';

export interface ActiveQuestion {
  askedByPlayerId: string;
  text: string;
  presetId?: string;
  answer: 'yes' | 'no' | null;
}

export interface GWHistoryEntry {
  turnNumber: number;
  playerName: string;
  kind: 'question' | 'guess';
  text: string;
  answer?: 'yes' | 'no';
  correct?: boolean;
}

export interface GWPlayer {
  id: string;
  name: string;
  boardColor: 'blue' | 'red';
  isHost: boolean;
  isBot?: boolean;
  connected: boolean;
}

export interface GWPublicPlayer extends GWPlayer {
  remainingCount: number;
}

export interface GWHostState {
  roomCode: string;
  theme: GWTheme;
  phase: GWPhase;
  vsBot: boolean;
  players: GWPlayer[];
  secretCharacters: Record<string, string>;
  flippedByPlayer: Record<string, string[]>;
  botCandidates: string[];
  usedPresetQuestionIds: string[];
  askedPresetIdsByPlayer?: Record<string, string[]>;
  currentTurnIndex: number;
  turnNumber: number;
  turnStage: TurnStage;
  activeQuestion: ActiveQuestion | null;
  history: GWHistoryEntry[];
  winnerPlayerId: string | null;
  winReason: string | null;
}

export interface GWSanitizedState {
  roomCode: string;
  theme: GWTheme;
  phase: GWPhase;
  vsBot: boolean;
  players: GWPublicPlayer[];
  myPlayerId: string;
  mySecretCharacterId: string | null;
  myFlippedIds: string[];
  opponentHasSelectedSecret: boolean;
  opponentRemainingCount: number;
  currentTurnPlayerId: string | null;
  turnNumber: number;
  turnStage: TurnStage;
  activeQuestion: ActiveQuestion | null;
  usedPresetQuestionIds: string[];
  history: GWHistoryEntry[];
  winnerPlayerId: string | null;
  winReason: string | null;
  revealedSecrets?: Record<string, string>;
}

export type GWClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'SELECT_SECRET'; characterId: string }
  | { type: 'ASK_QUESTION'; text: string; presetId?: string }
  | { type: 'ANSWER_QUESTION'; answer: 'yes' | 'no' }
  | { type: 'TOGGLE_FLIP'; characterId: string }
  | { type: 'AUTO_FLIP' }
  | { type: 'END_TURN' }
  | { type: 'MAKE_GUESS'; characterId: string }
  | { type: 'PING' }
  | { type: 'LEAVE_ROOM' };

export type GWHostMessage =
  | { type: 'JOIN_ACCEPTED'; playerId: string; state: GWSanitizedState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: GWSanitizedState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'PONG' }
  | { type: 'HOST_CLOSED'; reason: string };
