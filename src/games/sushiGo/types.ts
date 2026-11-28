export type SushiCardType =
  | 'tempura'
  | 'sashimi'
  | 'dumpling'
  | 'maki1'
  | 'maki2'
  | 'maki3'
  | 'nigiriEgg'
  | 'nigiriSalmon'
  | 'nigiriSquid'
  | 'pudding'
  | 'wasabi'
  | 'chopsticks';

export interface SushiCard {
  id: string;
  type: SushiCardType;
}

export interface PlayedCard extends SushiCard {
  wasabiAttached?: boolean;
  usedByNigiriId?: string;
}

export interface RoundScore {
  round: number;
  tempura: number;
  sashimi: number;
  dumpling: number;
  nigiriWasabi: number;
  maki: number;
  pudding: number;
  total: number;
}

export interface SushiPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  hand: SushiCard[];
  tableau: PlayedCard[];
  pendingPick: string[] | null;
  totalScore: number;
  roundScores: RoundScore[];
}

export type SushiPhase = 'waiting' | 'picking' | 'revealing' | 'roundScore' | 'gameOver';

export interface SushiGameState {
  roomCode: string;
  hostId: string;
  phase: SushiPhase;
  round: number;
  turn: number;
  deck: SushiCard[];
  players: SushiPlayerState[];
  recentReveal: Record<string, PlayedCard[]>;
  winners: string[];
}

export interface SushiPublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
  handCount: number;
  tableau: PlayedCard[];
  hasPicked: boolean;
  totalScore: number;
  roundScores: RoundScore[];
  recentReveal: PlayedCard[];
}

export interface SushiSanitizedState {
  roomCode: string;
  phase: SushiPhase;
  round: number;
  turn: number;
  myPlayerId: string;
  hostId: string;
  myHand: SushiCard[];
  players: SushiPublicPlayer[];
  deckRemaining: number;
  canStart: boolean;
  winners: string[];
}

export type SushiClientMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'PICK_CARD'; cardId: string }
  | { type: 'PICK_WITH_CHOPSTICKS'; cardIds: [string, string] }
  | { type: 'START_GAME' }
  | { type: 'NEXT_ROUND' }
  | { type: 'LEAVE_ROOM' }
  | { type: 'PING' };

export type SushiHostMessage =
  | { type: 'JOIN_ACCEPTED'; state: SushiSanitizedState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: SushiSanitizedState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'HOST_CLOSED'; reason: string }
  | { type: 'PONG' };

export const CARD_INFO: Record<
  SushiCardType,
  { name: string; shortRule: string; color: string; category: string }
> = {
  tempura: { name: 'Tempura', shortRule: 'x2 = 5 poin', color: '#D97706', category: 'Set' },
  sashimi: { name: 'Sashimi', shortRule: 'x3 = 10 poin', color: '#DC2626', category: 'Set' },
  dumpling: { name: 'Dumpling', shortRule: '1/3/6/10/15', color: '#7C3AED', category: 'Set' },
  maki1: { name: 'Maki Roll', shortRule: '1 ikon Maki', color: '#DB2777', category: 'Maki' },
  maki2: { name: 'Maki Roll', shortRule: '2 ikon Maki', color: '#DB2777', category: 'Maki' },
  maki3: { name: 'Maki Roll', shortRule: '3 ikon Maki', color: '#DB2777', category: 'Maki' },
  nigiriEgg: { name: 'Nigiri Telur', shortRule: '1 poin', color: '#CA8A04', category: 'Nigiri' },
  nigiriSalmon: { name: 'Nigiri Salmon', shortRule: '2 poin', color: '#EA580C', category: 'Nigiri' },
  nigiriSquid: { name: 'Nigiri Cumi', shortRule: '3 poin', color: '#475569', category: 'Nigiri' },
  pudding: { name: 'Pudding', shortRule: 'Dinilai akhir game', color: '#A16207', category: 'Dessert' },
  wasabi: { name: 'Wasabi', shortRule: '3x Nigiri', color: '#16A34A', category: 'Spesial' },
  chopsticks: { name: 'Chopsticks', shortRule: 'Ambil 2 kartu', color: '#2563EB', category: 'Spesial' },
};

export function isNigiri(type: SushiCardType): boolean {
  return type === 'nigiriEgg' || type === 'nigiriSalmon' || type === 'nigiriSquid';
}

export function makiIcons(type: SushiCardType): number {
  if (type === 'maki1') return 1;
  if (type === 'maki2') return 2;
  if (type === 'maki3') return 3;
  return 0;
}
