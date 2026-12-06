export type PropertyColorGroup =
  | 'brown'
  | 'lightblue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkblue';

export type TileKind =
  | 'go'
  | 'property'
  | 'railroad'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'community'
  | 'jail'
  | 'free_parking'
  | 'go_to_jail';

export interface BoardTile {
  index: number;
  name: string;
  shortName: string;
  landmarkName?: string;
  kind: TileKind;
  group?: PropertyColorGroup;
  price?: number;
  houseCost?: number;
  rents?: readonly [number, number, number, number, number, number];
  taxAmount?: number;
}

export interface PropertyOwnership {
  ownerId: string;
  houses: number; // 0=Tanah, 1=Villa, 2=Gedung, 3=Hotel, 4=Grand Hotel, 5=Landmark
  mortgaged: boolean;
}

export interface MonopolySettings {
  startingCash: 1500 | 2000;
  freeParkingJackpot: boolean;
  enableAuction: boolean;
  maxRounds: 0 | 25;
  monopolyWinConditions: boolean;
}

export type TurnStage =
  | 'await_roll'
  | 'draw_card'
  | 'buy_or_pass'
  | 'upgrade_property'
  | 'takeover_or_pass'
  | 'select_festival'
  | 'auction'
  | 'resolve_debt'
  | 'turn_end';

export interface PendingDebt {
  playerId: string;
  amount: number;
  creditorId: string | 'bank';
  reason: string;
}

export interface AuctionState {
  tileIndex: number;
  currentBid: number;
  highestBidderId: string | null;
  activeBidderIds: string[];
  turnBidderIndex: number;
}

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  offerCash: number;
  requestCash: number;
  offerTileIndices: number[];
  requestTileIndices: number[];
}

export type MonopolyCardEffect =
  | { kind: 'cash'; delta: number }
  | { kind: 'move_to'; targetIndex: number; collectGo: boolean }
  | { kind: 'move_rel'; steps: number }
  | { kind: 'nearest_railroad' }
  | { kind: 'nearest_utility' }
  | { kind: 'go_to_jail' }
  | { kind: 'jail_free' }
  | { kind: 'repairs'; perHouse: number; perHotel: number }
  | { kind: 'from_all_players'; amount: number }
  | { kind: 'to_all_players'; amount: number };

export interface MonopolyCard {
  id: string;
  deck: 'chance' | 'community';
  title: string;
  description: string;
  effect: MonopolyCardEffect;
}

export interface MonopolyPlayer {
  id: string;
  name: string;
  tokenIndex: number;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailFreeCards: number;
  bankrupt: boolean;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
}

export type MonopolyActionType =
  | 'start'
  | 'roll'
  | 'buy'
  | 'rent'
  | 'tax'
  | 'card'
  | 'build'
  | 'sell'
  | 'mortgage'
  | 'unmortgage'
  | 'jail'
  | 'free_jail'
  | 'auction'
  | 'trade'
  | 'bankrupt'
  | 'end_turn';

export interface MonopolyLogEntry {
  seq: number;
  type: MonopolyActionType;
  text: string;
  playerId?: string;
}

export type MonopolyPhase = 'waiting' | 'playing' | 'finished';

export interface MonopolyHostState {
  roomCode: string;
  phase: MonopolyPhase;
  players: MonopolyPlayer[];
  properties: Record<number, PropertyOwnership>;
  currentTurnIndex: number;
  turnStage: TurnStage;
  roundNumber: number;
  lastDice: [number, number] | null;
  doublesStreak: number;
  canRollAgain: boolean;
  pendingCardDeck: 'chance' | 'community' | null;
  pendingCardDiceTotal: number;
  pendingDebt: PendingDebt | null;
  auction: AuctionState | null;
  pendingTrade: TradeOffer | null;
  freeParkingPool: number;
  festivalTileIndex: number | null;
  festivalMultiplier: number;
  chanceDeck: string[];
  communityDeck: string[];
  lastDrawnCard: MonopolyCard | null;
  settings: MonopolySettings;
  logs: MonopolyLogEntry[];
  lastActionSeq: number;
  winnerId: string | null;
  winReason: string | null;
}

export interface MonopolySanitizedState
  extends Omit<MonopolyHostState, 'chanceDeck' | 'communityDeck'> {
  myPlayerId: string;
  chanceRemaining: number;
  communityRemaining: number;
}

export type MonopolyBotAction =
  | { type: 'ROLL_DICE' }
  | { type: 'DRAW_CARD' }
  | { type: 'BUY_PROPERTY'; buildLevel?: number }
  | { type: 'DECLINE_PROPERTY' }
  | { type: 'UPGRADE_PROPERTY'; targetLevel: number }
  | { type: 'SKIP_UPGRADE' }
  | { type: 'TAKEOVER_PROPERTY' }
  | { type: 'DECLINE_TAKEOVER' }
  | { type: 'SELECT_FESTIVAL'; tileIndex: number }
  | { type: 'SKIP_FESTIVAL' }
  | { type: 'PAY_JAIL_FINE' }
  | { type: 'USE_JAIL_CARD' }
  | { type: 'BUILD_HOUSE'; tileIndex: number }
  | { type: 'SELL_HOUSE'; tileIndex: number }
  | { type: 'MORTGAGE_PROPERTY'; tileIndex: number }
  | { type: 'UNMORTGAGE_PROPERTY'; tileIndex: number }
  | { type: 'PAY_DEBT' }
  | { type: 'DECLARE_BANKRUPTCY' }
  | { type: 'END_TURN' }
  | { type: 'AUCTION_BID'; amount: number }
  | { type: 'AUCTION_PASS' }
  | { type: 'RESPOND_TRADE'; accept: boolean };

export interface MonopolyEmoteEvent {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
}

export type MonopolyClientMessage =
  | { type: 'PING' }
  | { type: 'DRAW_CARD' }
  | { type: 'JOIN_REQUEST'; playerId: string; name: string }
  | { type: 'LEAVE_ROOM' }
  | { type: 'ROLL_DICE' }
  | { type: 'BUY_PROPERTY'; buildLevel?: number }
  | { type: 'DECLINE_PROPERTY' }
  | { type: 'UPGRADE_PROPERTY'; targetLevel: number }
  | { type: 'SKIP_UPGRADE' }
  | { type: 'TAKEOVER_PROPERTY' }
  | { type: 'DECLINE_TAKEOVER' }
  | { type: 'SELECT_FESTIVAL'; tileIndex: number }
  | { type: 'SKIP_FESTIVAL' }
  | { type: 'PAY_JAIL_FINE' }
  | { type: 'USE_JAIL_CARD' }
  | { type: 'BUILD_HOUSE'; tileIndex: number }
  | { type: 'SELL_HOUSE'; tileIndex: number }
  | { type: 'MORTGAGE_PROPERTY'; tileIndex: number }
  | { type: 'UNMORTGAGE_PROPERTY'; tileIndex: number }
  | { type: 'PAY_DEBT' }
  | { type: 'DECLARE_BANKRUPTCY' }
  | { type: 'END_TURN' }
  | { type: 'AUCTION_BID'; amount: number }
  | { type: 'AUCTION_PASS' }
  | {
      type: 'PROPOSE_TRADE';
      offer: Omit<TradeOffer, 'id' | 'fromPlayerId'>;
    }
  | { type: 'RESPOND_TRADE'; accept: boolean }
  | { type: 'CANCEL_TRADE' }
  | { type: 'SEND_EMOTE'; emoji: string };

export type MonopolyHostMessage =
  | { type: 'PONG' }
  | { type: 'JOIN_ACCEPTED'; assignedPlayerId: string; state: MonopolySanitizedState }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'STATE_UPDATE'; state: MonopolySanitizedState }
  | { type: 'EMOTE_EVENT'; event: MonopolyEmoteEvent }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'HOST_CLOSED'; reason: string };
