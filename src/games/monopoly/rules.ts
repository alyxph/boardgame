import {
  BOARD_TILES,
  BUILDING_TIER_LABELS,
  CHANCE_CARDS,
  COLOR_GROUP_META,
  COMMUNITY_CARDS,
  MONOPOLY_CARDS_BY_ID,
  RAILROAD_INDICES,
  UTILITY_INDICES,
} from './boardData';
import type {
  BoardTile,
  MonopolyActionType,
  MonopolyCard,
  MonopolyHostState,
  MonopolyLogEntry,
  MonopolyPlayer,
  MonopolySanitizedState,
  MonopolySettings,
  PropertyColorGroup,
  PropertyOwnership,
  TradeOffer,
} from './types';

export const MIN_MONOPOLY_PLAYERS = 2;
export const MAX_MONOPOLY_PLAYERS = 6;
export const GO_SALARY = 200;
export const JAIL_FINE = 50;

export const DEFAULT_MONOPOLY_SETTINGS: MonopolySettings = {
  startingCash: 1500,
  freeParkingJackpot: true,
  enableAuction: false,
  maxRounds: 0,
  monopolyWinConditions: true,
};

const BOT_NAMES = ['Bot Sultan', 'Bot Maya', 'Bot Arya', 'Bot Citra', 'Bot Reza'];

function shuffleIds(ids: readonly string[], rng: () => number): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function appendLog(
  state: MonopolyHostState,
  type: MonopolyActionType,
  text: string,
  playerId?: string,
): { logs: MonopolyLogEntry[]; lastActionSeq: number } {
  const seq = state.lastActionSeq + 1;
  const entry: MonopolyLogEntry = { seq, type, text, playerId };
  return {
    logs: [...state.logs.slice(-49), entry],
    lastActionSeq: seq,
  };
}

function getNextActivePlayerIndex(
  players: readonly MonopolyPlayer[],
  fromIndex: number,
): number {
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIndex + step) % n;
    if (!players[idx].bankrupt) return idx;
  }
  return fromIndex;
}

export function ownsFullColorGroup(
  state: Pick<MonopolyHostState, 'properties'>,
  playerId: string,
  group: PropertyColorGroup,
): boolean {
  const tiles = COLOR_GROUP_META[group].tiles;
  return tiles.every((tileIdx) => {
    const own = state.properties[tileIdx];
    return Boolean(own && own.ownerId === playerId && !own.mortgaged);
  });
}

export function groupHasAnyMortgage(
  state: Pick<MonopolyHostState, 'properties'>,
  group: PropertyColorGroup,
): boolean {
  return COLOR_GROUP_META[group].tiles.some(
    (tileIdx) => Boolean(state.properties[tileIdx]?.mortgaged),
  );
}

export function groupHasAnyHouses(
  state: Pick<MonopolyHostState, 'properties'>,
  group: PropertyColorGroup,
): boolean {
  return COLOR_GROUP_META[group].tiles.some(
    (tileIdx) => (state.properties[tileIdx]?.houses ?? 0) > 0,
  );
}

export function getBuildingLabel(houses: number): string {
  return BUILDING_TIER_LABELS[Math.min(5, Math.max(0, houses))] ?? 'Tanah';
}

export function getTakeoverCost(tile: BoardTile, own: PropertyOwnership): number {
  if (tile.kind !== 'property' || !tile.price || own.mortgaged || own.houses >= 5) {
    return 0;
  }
  return Math.floor((tile.price + own.houses * (tile.houseCost ?? 0)) * 1.5);
}

export function getUpgradeCost(
  tile: BoardTile,
  currentHouses: number,
  targetLevel: number,
): number {
  return Math.max(0, targetLevel - currentHouses) * (tile.houseCost ?? 0);
}

export function getMinNextUpgradeTarget(currentHouses: number): number | null {
  if (currentHouses < 3) return currentHouses + 1;
  if (currentHouses < 5) return 5;
  return null;
}

export function calculateRent(
  state: Pick<MonopolyHostState, 'properties'> &
    Partial<Pick<MonopolyHostState, 'festivalTileIndex' | 'festivalMultiplier'>>,
  tileIndex: number,
  diceTotal: number,
  rentMultiplier = 1,
): number {
  const tile = BOARD_TILES[tileIndex];
  const own = state.properties[tileIndex];
  if (!tile || !own || own.mortgaged) return 0;

  if (tile.kind === 'railroad') {
    const ownedCount = RAILROAD_INDICES.filter(
      (idx) => state.properties[idx]?.ownerId === own.ownerId && !state.properties[idx]?.mortgaged,
    ).length;
    const base = 25 * Math.pow(2, Math.max(0, ownedCount - 1));
    return base * rentMultiplier;
  }

  if (tile.kind === 'utility') {
    const ownedCount = UTILITY_INDICES.filter(
      (idx) => state.properties[idx]?.ownerId === own.ownerId && !state.properties[idx]?.mortgaged,
    ).length;
    const mult = ownedCount >= 2 ? 10 : 4;
    return Math.max(2, diceTotal) * mult;
  }

  if (tile.kind === 'property' && tile.rents && tile.group) {
    const baseRent =
      own.houses === 0 && ownsFullColorGroup(state, own.ownerId, tile.group)
        ? tile.rents[0] * 2
        : tile.rents[Math.min(5, Math.max(0, own.houses))];
    const festivalMult =
      state.festivalTileIndex === tileIndex
        ? Math.max(1, state.festivalMultiplier ?? 1)
        : 1;
    return baseRent * festivalMult;
  }

  return 0;
}

export function calculatePlayerNetWorth(
  state: Pick<MonopolyHostState, 'players' | 'properties'>,
  playerId: string,
): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.bankrupt) return 0;

  let total = player.cash;
  for (const [idxStr, own] of Object.entries(state.properties)) {
    if (own.ownerId !== playerId) continue;
    const tile = BOARD_TILES[Number(idxStr)];
    if (!tile) continue;
    const price = tile.price ?? 0;
    total += own.mortgaged ? Math.floor(price / 2) : price;
    total += own.houses * (tile.houseCost ?? 0);
  }
  return total;
}

export function calculateLiquidationValue(
  state: Pick<MonopolyHostState, 'players' | 'properties'>,
  playerId: string,
): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.bankrupt) return 0;

  let total = player.cash;
  for (const [idxStr, own] of Object.entries(state.properties)) {
    if (own.ownerId !== playerId) continue;
    const tile = BOARD_TILES[Number(idxStr)];
    if (!tile) continue;
    if (own.houses > 0 && tile.houseCost) {
      total += own.houses * Math.floor(tile.houseCost / 2);
    }
    if (!own.mortgaged && tile.price) {
      total += Math.floor(tile.price / 2);
    }
  }
  return total;
}

export function createWaitingMonopolyState(
  roomCode: string,
  hostPlayerId: string,
  hostName: string,
  settings?: Partial<MonopolySettings>,
): MonopolyHostState {
  const cleanName = hostName.trim().slice(0, 20) || 'Host';
  return {
    roomCode,
    phase: 'waiting',
    players: [
      {
        id: hostPlayerId,
        name: cleanName,
        tokenIndex: 0,
        cash: DEFAULT_MONOPOLY_SETTINGS.startingCash,
        position: 0,
        inJail: false,
        jailTurns: 0,
        jailFreeCards: 0,
        bankrupt: false,
        isHost: true,
        isBot: false,
        connected: true,
      },
    ],
    properties: {},
    currentTurnIndex: 0,
    turnStage: 'await_roll',
    roundNumber: 1,
    lastDice: null,
    doublesStreak: 0,
    canRollAgain: false,
    pendingCardDeck: null,
    pendingCardDiceTotal: 0,
    pendingDebt: null,
    auction: null,
    pendingTrade: null,
    freeParkingPool: 0,
    festivalTileIndex: null,
    festivalMultiplier: 1,
    chanceDeck: [],
    communityDeck: [],
    lastDrawnCard: null,
    settings: { ...DEFAULT_MONOPOLY_SETTINGS, ...settings },
    logs: [],
    lastActionSeq: 0,
    winnerId: null,
    winReason: null,
  };
}

export function addMonopolyPlayer(
  state: MonopolyHostState,
  playerId: string,
  name: string,
  isBot = false,
): { state: MonopolyHostState; error?: string } {
  const existing = state.players.find((p) => p.id === playerId);
  if (existing) {
    const cleanName = name.trim().slice(0, 20) || existing.name;
    return {
      state: {
        ...state,
        players: state.players.map((p) =>
          p.id === playerId ? { ...p, name: cleanName, connected: true } : p,
        ),
      },
    };
  }

  if (state.phase !== 'waiting') {
    return { state, error: 'Permainan Monopoli sudah dimulai.' };
  }
  if (state.players.length >= MAX_MONOPOLY_PLAYERS) {
    return { state, error: `Maksimal ${MAX_MONOPOLY_PLAYERS} pemain dalam 1 papan Monopoli.` };
  }

  const fallbackName = `Pemain ${state.players.length + 1}`;
  const cleanName = name.trim().slice(0, 20) || fallbackName;
  const duplicate = state.players.some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  const finalName = duplicate ? `${cleanName} #${state.players.length + 1}` : cleanName;

  const usedTokens = new Set(state.players.map((p) => p.tokenIndex));
  let tokenIndex = 0;
  while (usedTokens.has(tokenIndex) && tokenIndex < MAX_MONOPOLY_PLAYERS) {
    tokenIndex += 1;
  }

  const newPlayer: MonopolyPlayer = {
    id: playerId,
    name: finalName,
    tokenIndex,
    cash: state.settings.startingCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailFreeCards: 0,
    bankrupt: false,
    isHost: false,
    isBot,
    connected: true,
  };

  return {
    state: {
      ...state,
      players: [...state.players, newPlayer],
    },
  };
}

export function addMonopolyBot(
  state: MonopolyHostState,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Tidak bisa menambah Bot setelah permainan dimulai.' };
  }
  if (state.players.length >= MAX_MONOPOLY_PLAYERS) {
    return { state, error: `Maksimal ${MAX_MONOPOLY_PLAYERS} pemain.` };
  }
  const usedNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const botName =
    BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) ??
    `Bot ${state.players.filter((p) => p.isBot).length + 1}`;
  const botId = `bot-${Date.now().toString(36)}-${state.players.length + 1}`;
  return addMonopolyPlayer(state, botId, botName, true);
}

export function removeMonopolyPlayer(
  state: MonopolyHostState,
  playerId: string,
): MonopolyHostState {
  const target = state.players.find((p) => p.id === playerId);
  if (!target || target.isHost) return state;

  if (state.phase === 'waiting') {
    return {
      ...state,
      players: state.players
        .filter((p) => p.id !== playerId)
        .map((p, idx) => ({ ...p, tokenIndex: idx })),
    };
  }

  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p,
    ),
  };
}

export function updateMonopolySettings(
  state: MonopolyHostState,
  partial: Partial<MonopolySettings>,
): MonopolyHostState {
  if (state.phase !== 'waiting') return state;
  const nextSettings: MonopolySettings = {
    startingCash: partial.startingCash ?? state.settings.startingCash,
    freeParkingJackpot: partial.freeParkingJackpot ?? state.settings.freeParkingJackpot,
    enableAuction: partial.enableAuction ?? state.settings.enableAuction,
    maxRounds: partial.maxRounds ?? state.settings.maxRounds,
    monopolyWinConditions:
      partial.monopolyWinConditions ?? state.settings.monopolyWinConditions,
  };
  return {
    ...state,
    settings: nextSettings,
    players: state.players.map((p) => ({ ...p, cash: nextSettings.startingCash })),
  };
}

export function startMonopolyGame(
  state: MonopolyHostState,
  rng: () => number = Math.random,
): { state: MonopolyHostState; error?: string } {
  if (state.players.length < MIN_MONOPOLY_PLAYERS) {
    return { state, error: `Minimal ${MIN_MONOPOLY_PLAYERS} pemain untuk memulai Monopoli.` };
  }

  const players: MonopolyPlayer[] = state.players.map((p, idx) => ({
    ...p,
    tokenIndex: idx,
    cash: state.settings.startingCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailFreeCards: 0,
    bankrupt: false,
  }));

  const chanceDeck = shuffleIds(
    CHANCE_CARDS.map((c) => c.id),
    rng,
  );
  const communityDeck = shuffleIds(
    COMMUNITY_CARDS.map((c) => c.id),
    rng,
  );

  const first = players[0];
  const baseState: MonopolyHostState = {
    ...state,
    phase: 'playing',
    players,
    properties: {},
    currentTurnIndex: 0,
    turnStage: 'await_roll',
    roundNumber: 1,
    lastDice: null,
    doublesStreak: 0,
    canRollAgain: false,
    pendingCardDeck: null,
    pendingCardDiceTotal: 0,
    pendingDebt: null,
    auction: null,
    pendingTrade: null,
    freeParkingPool: 0,
    festivalTileIndex: null,
    festivalMultiplier: 1,
    chanceDeck,
    communityDeck,
    lastDrawnCard: null,
    logs: [],
    lastActionSeq: 0,
    winnerId: null,
    winReason: null,
  };

  const logUpdate = appendLog(
    baseState,
    'start',
    `Permainan Monopoli dimulai! Modal awal $${state.settings.startingCash}. Giliran ${first.name}.`,
    first.id,
  );
  return { state: { ...baseState, ...logUpdate } };
}

function updatePlayer(
  players: readonly MonopolyPlayer[],
  playerId: string,
  updater: (p: MonopolyPlayer) => MonopolyPlayer,
): MonopolyPlayer[] {
  return players.map((p) => (p.id === playerId ? updater(p) : p));
}

function sendPlayerToJail(
  state: MonopolyHostState,
  playerId: string,
  reason: string,
): MonopolyHostState {
  const player = state.players.find((p) => p.id === playerId)!;
  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    position: 10,
    inJail: true,
    jailTurns: 0,
  }));
  const log = appendLog(state, 'jail', `${player.name} ${reason}.`, playerId);
  return {
    ...state,
    players,
    doublesStreak: 0,
    canRollAgain: false,
    turnStage: 'turn_end',
    ...log,
  };
}

function drawCard(
  state: MonopolyHostState,
  deckKind: 'chance' | 'community',
  rng: () => number,
): { state: MonopolyHostState; card: MonopolyCard } {
  const sourceDeck = deckKind === 'chance' ? state.chanceDeck : state.communityDeck;
  const allIds =
    deckKind === 'chance'
      ? CHANCE_CARDS.map((c) => c.id)
      : COMMUNITY_CARDS.map((c) => c.id);

  let working = sourceDeck.length > 0 ? [...sourceDeck] : shuffleIds(allIds, rng);
  const cardId = working.shift()!;
  const card = MONOPOLY_CARDS_BY_ID[cardId];

  // Masukkan kembali kartu ke dasar dek (kecuali kartu bebas penjara tidak harus dipisahkan permanen di simulasi sederhana, tetap aman)
  working = [...working, cardId];

  const nextState: MonopolyHostState = {
    ...state,
    chanceDeck: deckKind === 'chance' ? working : state.chanceDeck,
    communityDeck: deckKind === 'community' ? working : state.communityDeck,
    lastDrawnCard: card,
  };
  return { state: nextState, card };
}

function applyCashCharge(
  state: MonopolyHostState,
  playerId: string,
  amount: number,
  creditorId: string | 'bank',
  reason: string,
  logType: MonopolyActionType,
  contributeToJackpot = false,
): MonopolyHostState {
  const player = state.players.find((p) => p.id === playerId)!;
  if (player.cash < amount) {
    const log = appendLog(
      state,
      logType,
      `${player.name} perlu membayar $${amount} (${reason}), kas kurang — silakan cari dana atau nyatakan bangkrut.`,
      playerId,
    );
    return {
      ...state,
      pendingDebt: { playerId, amount, creditorId, reason },
      turnStage: 'resolve_debt',
      ...log,
    };
  }

  let players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash - amount,
  }));
  let freeParkingPool = state.freeParkingPool;
  let msg = '';

  if (creditorId === 'bank') {
    if (contributeToJackpot && state.settings.freeParkingJackpot) {
      freeParkingPool += amount;
    }
    msg = `${player.name} membayar $${amount} (${reason}).`;
  } else {
    const creditor = players.find((p) => p.id === creditorId)!;
    players = updatePlayer(players, creditorId, (p) => ({
      ...p,
      cash: p.cash + amount,
    }));
    msg = `${player.name} membayar $${amount} ke ${creditor.name} (${reason}).`;
  }

  const log = appendLog(state, logType, msg, playerId);
  return {
    ...state,
    players,
    freeParkingPool,
    turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    ...log,
  };
}

function checkMonopolyVictory(
  state: MonopolyHostState,
  playerId: string,
): MonopolyHostState {
  if (!state.settings.monopolyWinConditions || state.phase !== 'playing') {
    return state;
  }
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.bankrupt) return state;

  const completedGroups = (Object.keys(COLOR_GROUP_META) as PropertyColorGroup[]).filter(
    (group) => ownsFullColorGroup(state, playerId, group),
  ).length;
  if (completedGroups >= 3) {
    const winReason = 'Triple Color Monopoly (3 Grup Warna Lengkap)!';
    const log = appendLog(
      state,
      'end_turn',
      `${player.name} meraih kemenangan ${winReason}`,
      playerId,
    );
    return {
      ...state,
      phase: 'finished',
      winnerId: playerId,
      winReason,
      pendingTrade: null,
      auction: null,
      ...log,
    };
  }

  const ownedIslands = RAILROAD_INDICES.filter(
    (idx) => state.properties[idx]?.ownerId === playerId && !state.properties[idx]?.mortgaged,
  ).length;
  if (ownedIslands === RAILROAD_INDICES.length) {
    const winReason = 'Monopoli 4 Pulau Wisata Dunia!';
    const log = appendLog(
      state,
      'end_turn',
      `${player.name} meraih kemenangan ${winReason}`,
      playerId,
    );
    return {
      ...state,
      phase: 'finished',
      winnerId: playerId,
      winReason,
      pendingTrade: null,
      auction: null,
      ...log,
    };
  }

  return state;
}

function resolveLanding(
  inputState: MonopolyHostState,
  playerId: string,
  tileIndex: number,
  diceTotal: number,
  rentMultiplier = 1,
): MonopolyHostState {
  let state = inputState;
  const player = state.players.find((p) => p.id === playerId)!;
  const tile: BoardTile = BOARD_TILES[tileIndex];

  if (tile.kind === 'go' || tile.kind === 'jail') {
    return {
      ...state,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    };
  }

  if (tile.kind === 'free_parking') {
    let nextState = state;
    if (state.settings.freeParkingJackpot && state.freeParkingPool > 0) {
      const pool = state.freeParkingPool;
      const players = updatePlayer(state.players, playerId, (p) => ({
        ...p,
        cash: p.cash + pool,
      }));
      const log = appendLog(
        state,
        'card',
        `${player.name} mendarat di Festival Dunia dan meraih jackpot $${pool}!`,
        playerId,
      );
      nextState = {
        ...state,
        players,
        freeParkingPool: 0,
        ...log,
      };
    }

    const hasOwnedCity = Object.entries(nextState.properties).some(([idxStr, own]) => {
      const t = BOARD_TILES[Number(idxStr)];
      return own.ownerId === playerId && !own.mortgaged && t?.kind === 'property';
    });

    return {
      ...nextState,
      turnStage: hasOwnedCity
        ? 'select_festival'
        : nextState.canRollAgain
          ? 'await_roll'
          : 'turn_end',
    };
  }

  if (tile.kind === 'go_to_jail') {
    return sendPlayerToJail(state, playerId, 'mendarat di Masuk Penjara');
  }

  if (tile.kind === 'tax') {
    const tax = tile.taxAmount ?? 100;
    return applyCashCharge(state, playerId, tax, 'bank', tile.name, 'tax', true);
  }

  if (tile.kind === 'chance' || tile.kind === 'community') {
    return {
      ...state,
      turnStage: 'draw_card',
      pendingCardDeck: tile.kind,
      pendingCardDiceTotal: diceTotal,
    };
  }

  // Properti, stasiun, atau utilitas
  const ownership = state.properties[tileIndex];
  if (!ownership) {
    return {
      ...state,
      turnStage: 'buy_or_pass',
    };
  }

  if (ownership.ownerId === playerId || ownership.mortgaged) {
    if (
      ownership.ownerId === playerId &&
      !ownership.mortgaged &&
      tile.kind === 'property' &&
      ownership.houses < 5
    ) {
      const minTarget = getMinNextUpgradeTarget(ownership.houses);
      const minCost =
        minTarget !== null ? getUpgradeCost(tile, ownership.houses, minTarget) : Infinity;
      if (player.cash >= minCost) {
        return {
          ...state,
          turnStage: 'upgrade_property',
        };
      }
    }
    return {
      ...state,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    };
  }

  const rent = calculateRent(state, tileIndex, diceTotal, rentMultiplier);
  if (rent <= 0) {
    return {
      ...state,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    };
  }

  const charged = applyCashCharge(
    state,
    playerId,
    rent,
    ownership.ownerId,
    `sewa ${tile.name}`,
    'rent',
    false,
  );
  if (
    charged.turnStage !== 'resolve_debt' &&
    tile.kind === 'property' &&
    ownership.houses < 5
  ) {
    const payerAfter = charged.players.find((p) => p.id === playerId);
    const takeoverCost = getTakeoverCost(tile, ownership);
    if (payerAfter && takeoverCost > 0 && payerAfter.cash >= takeoverCost) {
      return {
        ...charged,
        turnStage: 'takeover_or_pass',
      };
    }
  }
  return charged;
}

export function rollDice(
  state: MonopolyHostState,
  playerId: string,
  rng: () => number = Math.random,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) {
    return { state, error: 'Belum giliran Anda.' };
  }
  if (state.turnStage !== 'await_roll') {
    return { state, error: 'Selesaikan aksi saat ini terlebih dahulu sebelum melempar dadu.' };
  }

  const d1 = Math.min(6, Math.max(1, Math.floor(rng() * 6) + 1));
  const d2 = Math.min(6, Math.max(1, Math.floor(rng() * 6) + 1));
  const total = d1 + d2;
  const isDouble = d1 === d2;

  let working: MonopolyHostState = {
    ...state,
    lastDice: [d1, d2],
    lastDrawnCard: null,
  };

  if (active.inJail) {
    if (isDouble) {
      const players = updatePlayer(working.players, playerId, (p) => ({
        ...p,
        inJail: false,
        jailTurns: 0,
      }));
      const newPos = (10 + total) % 40;
      const movedPlayers = updatePlayer(players, playerId, (p) => ({
        ...p,
        position: newPos,
      }));
      const log = appendLog(
        working,
        'roll',
        `${active.name} melempar dadu kembar [${d1}+${d2}] dan bebas dari Penjara menuju ${BOARD_TILES[newPos].name}!`,
        playerId,
      );
      working = {
        ...working,
        players: movedPlayers,
        doublesStreak: 0,
        canRollAgain: false,
        ...log,
      };
      return { state: resolveLanding(working, playerId, newPos, total) };
    }

    const nextJailTurns = active.jailTurns + 1;
    if (nextJailTurns >= 3) {
      if (active.cash >= JAIL_FINE) {
        const freeParkingPool = working.settings.freeParkingJackpot
          ? working.freeParkingPool + JAIL_FINE
          : working.freeParkingPool;
        const newPos = (10 + total) % 40;
        const players = updatePlayer(working.players, playerId, (p) => ({
          ...p,
          cash: p.cash - JAIL_FINE,
          inJail: false,
          jailTurns: 0,
          position: newPos,
        }));
        const log = appendLog(
          working,
          'roll',
          `${active.name} melempar [${d1}+${d2}], wajib bayar denda $${JAIL_FINE} di percobaan ke-3 lalu maju ke ${BOARD_TILES[newPos].name}.`,
          playerId,
        );
        working = {
          ...working,
          players,
          freeParkingPool,
          doublesStreak: 0,
          canRollAgain: false,
          ...log,
        };
        return { state: resolveLanding(working, playerId, newPos, total) };
      }

      const players = updatePlayer(working.players, playerId, (p) => ({
        ...p,
        inJail: false,
        jailTurns: 0,
      }));
      const log = appendLog(
        working,
        'jail',
        `${active.name} gagal kembar ke-3 [${d1}+${d2}] dan wajib melunasi denda Penjara $${JAIL_FINE}.`,
        playerId,
      );
      return {
        state: {
          ...working,
          players,
          doublesStreak: 0,
          canRollAgain: false,
          pendingDebt: {
            playerId,
            amount: JAIL_FINE,
            creditorId: 'bank',
            reason: 'Denda Penjara $50',
          },
          turnStage: 'resolve_debt',
          ...log,
        },
      };
    }

    const players = updatePlayer(working.players, playerId, (p) => ({
      ...p,
      jailTurns: nextJailTurns,
    }));
    const log = appendLog(
      working,
      'roll',
      `${active.name} melempar [${d1}+${d2}] (belum kembar) dan masih di Penjara (${nextJailTurns}/3).`,
      playerId,
    );
    return {
      state: {
        ...working,
        players,
        doublesStreak: 0,
        canRollAgain: false,
        turnStage: 'turn_end',
        ...log,
      },
    };
  }

  const nextStreak = isDouble ? working.doublesStreak + 1 : 0;
  if (nextStreak >= 3) {
    return {
      state: sendPlayerToJail(
        working,
        playerId,
        `mendapat dadu kembar [${d1}+${d2}] 3× berturut-turut dan langsung masuk Penjara`,
      ),
    };
  }

  const oldPos = active.position;
  const rawNewPos = oldPos + total;
  const newPos = rawNewPos % 40;
  const passedGo = rawNewPos >= 40;

  const players = updatePlayer(working.players, playerId, (p) => ({
    ...p,
    position: newPos,
    cash: passedGo ? p.cash + GO_SALARY : p.cash,
  }));

  const log = appendLog(
    working,
    'roll',
    `${active.name} melempar [${d1}+${d2}] menuju ${BOARD_TILES[newPos].name}${
      passedGo ? ` (+$${GO_SALARY} START)` : ''
    }${isDouble ? ' — Kembar!' : ''}`,
    playerId,
  );

  working = {
    ...working,
    players,
    doublesStreak: nextStreak,
    canRollAgain: isDouble,
    ...log,
  };

  return { state: resolveLanding(working, playerId, newPos, total) };
}

export function payJailFine(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (!active.inJail || state.turnStage !== 'await_roll') {
    return { state, error: 'Hanya bisa membayar denda sebelum melempar dadu saat di Penjara.' };
  }
  if (active.cash < JAIL_FINE) {
    return { state, error: `Kas kurang (butuh $${JAIL_FINE}).` };
  }

  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash - JAIL_FINE,
    inJail: false,
    jailTurns: 0,
  }));
  const freeParkingPool = state.settings.freeParkingJackpot
    ? state.freeParkingPool + JAIL_FINE
    : state.freeParkingPool;
  const log = appendLog(
    state,
    'free_jail',
    `${active.name} membayar denda $${JAIL_FINE} dan bebas dari Penjara!`,
    playerId,
  );
  return { state: { ...state, players, freeParkingPool, ...log } };
}

export function useJailFreeCard(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (!active.inJail || state.turnStage !== 'await_roll') {
    return { state, error: 'Kartu hanya dapat digunakan saat di Penjara sebelum melempar dadu.' };
  }
  if (active.jailFreeCards <= 0) {
    return { state, error: 'Anda tidak memiliki Kartu Bebas Penjara.' };
  }

  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    jailFreeCards: p.jailFreeCards - 1,
    inJail: false,
    jailTurns: 0,
  }));
  const log = appendLog(
    state,
    'free_jail',
    `${active.name} menggunakan Kartu Bebas Penjara!`,
    playerId,
  );
  return { state: { ...state, players, ...log } };
}

export function buyCurrentProperty(
  state: MonopolyHostState,
  playerId: string,
  buildLevel = 0,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'buy_or_pass') {
    return { state, error: 'Tidak ada properti yang sedang ditawarkan untuk dibeli.' };
  }

  const tile = BOARD_TILES[active.position];
  if (!tile || !tile.price || state.properties[tile.index]) {
    return { state, error: 'Petak ini tidak tersedia untuk dibeli.' };
  }
  if (tile.kind !== 'property' && buildLevel !== 0) {
    return { state, error: 'Petak ini tidak mendukung pembangunan langsung.' };
  }
  if (!Number.isInteger(buildLevel) || buildLevel < 0 || buildLevel > 1) {
    return {
      state,
      error:
        'Pembelian pertama maksimal sampai Villa (bertahap: Tanah → Villa → Gedung → Hotel → Landmark).',
    };
  }

  const buildCost = buildLevel * (tile.houseCost ?? 0);
  const totalCost = tile.price + buildCost;
  if (active.cash < totalCost) {
    return { state, error: `Kas Anda tidak cukup (total biaya $${totalCost}).` };
  }

  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash - totalCost,
  }));
  const properties = {
    ...state.properties,
    [tile.index]: { ownerId: playerId, houses: buildLevel, mortgaged: false },
  };
  const tierSuffix =
    buildLevel > 0 ? ` + bangun ${getBuildingLabel(buildLevel)}` : '';
  const log = appendLog(
    state,
    'buy',
    `${active.name} membeli ${tile.name}${tierSuffix} seharga $${totalCost}.`,
    playerId,
  );
  const nextState: MonopolyHostState = {
    ...state,
    players,
    properties,
    turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    ...log,
  };
  return { state: checkMonopolyVictory(nextState, playerId) };
}

export function upgradeCurrentProperty(
  state: MonopolyHostState,
  playerId: string,
  targetLevel: number,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'upgrade_property') {
    return { state, error: 'Tidak sedang dalam tahap upgrade bangunan.' };
  }

  const tile = BOARD_TILES[active.position];
  const own = state.properties[active.position];
  if (!tile || tile.kind !== 'property' || !own || own.ownerId !== playerId || own.mortgaged) {
    return { state, error: 'Properti tidak memenuhi syarat untuk di-upgrade.' };
  }
  if (own.houses >= 5) {
    return { state, error: 'Kota ini sudah memiliki Landmark!' };
  }
  const minTarget = getMinNextUpgradeTarget(own.houses);
  if (minTarget === null || targetLevel !== minTarget) {
    return {
      state,
      error:
        'Upgrade dilakukan bertahap 1 tingkat per kunjungan (Tanah → Villa → Gedung → Hotel → Landmark).',
    };
  }

  const cost = getUpgradeCost(tile, own.houses, targetLevel);
  if (active.cash < cost) {
    return { state, error: `Kas kurang untuk upgrade (butuh $${cost}).` };
  }

  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash - cost,
  }));
  const properties = {
    ...state.properties,
    [tile.index]: { ...own, houses: targetLevel },
  };
  const label =
    targetLevel === 5
      ? `LANDMARK ${tile.landmarkName ?? tile.name}`
      : getBuildingLabel(targetLevel);
  const log = appendLog(
    state,
    'build',
    `${active.name} meng-upgrade ${tile.name} menjadi ${label} ($${cost})!`,
    playerId,
  );
  return {
    state: {
      ...state,
      players,
      properties,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
      ...log,
    },
  };
}

export function skipUpgradeProperty(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'upgrade_property') {
    return { state, error: 'Tidak sedang dalam tahap upgrade bangunan.' };
  }
  return {
    state: {
      ...state,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    },
  };
}

export function takeoverCurrentProperty(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'takeover_or_pass') {
    return { state, error: 'Tidak ada properti yang bisa diambil alih saat ini.' };
  }

  const tile = BOARD_TILES[active.position];
  const own = state.properties[active.position];
  if (!tile || tile.kind !== 'property' || !own || own.ownerId === playerId || own.mortgaged) {
    return { state, error: 'Properti ini tidak bisa diambil alih.' };
  }
  if (own.houses >= 5) {
    return { state, error: 'Landmark kebal dan tidak dapat diambil alih!' };
  }

  const cost = getTakeoverCost(tile, own);
  if (active.cash < cost) {
    return { state, error: `Kas tidak cukup untuk ambil alih (butuh $${cost}).` };
  }

  const prevOwner = state.players.find((p) => p.id === own.ownerId);
  let players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash - cost,
  }));
  players = updatePlayer(players, own.ownerId, (p) => ({
    ...p,
    cash: p.cash + cost,
  }));
  const properties = {
    ...state.properties,
    [tile.index]: { ...own, ownerId: playerId },
  };
  const log = appendLog(
    state,
    'buy',
    `${active.name} mengambil alih ${tile.name} milik ${prevOwner?.name ?? 'lawan'} seharga $${cost}!`,
    playerId,
  );

  const buyerAfter = players.find((p) => p.id === playerId)!;
  const minTarget = getMinNextUpgradeTarget(own.houses);
  const minUpgradeCost =
    minTarget !== null ? getUpgradeCost(tile, own.houses, minTarget) : Infinity;
  const canUpgradeAfter = buyerAfter.cash >= minUpgradeCost;

  const afterTakeover: MonopolyHostState = {
    ...state,
    players,
    properties,
    turnStage: canUpgradeAfter
      ? 'upgrade_property'
      : state.canRollAgain
        ? 'await_roll'
        : 'turn_end',
    ...log,
  };
  return { state: checkMonopolyVictory(afterTakeover, playerId) };
}

export function declineTakeover(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'takeover_or_pass') {
    return { state, error: 'Tidak sedang dalam tahap ambil alih properti.' };
  }
  return {
    state: {
      ...state,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    },
  };
}

export function selectFestivalTile(
  state: MonopolyHostState,
  playerId: string,
  tileIndex: number,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'select_festival') {
    return { state, error: 'Tidak sedang dalam tahap memilih kota Festival Dunia.' };
  }

  const tile = BOARD_TILES[tileIndex];
  const own = state.properties[tileIndex];
  if (!tile || tile.kind !== 'property' || !own || own.ownerId !== playerId || own.mortgaged) {
    return { state, error: 'Pilih kota milik Anda yang aktif (tidak digadai).' };
  }

  const nextMult =
    state.festivalTileIndex === tileIndex
      ? Math.min(4, Math.max(2, state.festivalMultiplier + 1))
      : 2;
  const log = appendLog(
    state,
    'card',
    `${active.name} menggelar Festival Dunia di ${tile.name} (Sewa ×${nextMult})!`,
    playerId,
  );
  return {
    state: {
      ...state,
      festivalTileIndex: tileIndex,
      festivalMultiplier: nextMult,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
      ...log,
    },
  };
}

export function skipFestival(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'select_festival') {
    return { state, error: 'Tidak sedang dalam tahap memilih Festival Dunia.' };
  }
  return {
    state: {
      ...state,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    },
  };
}

export function declineCurrentProperty(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'buy_or_pass') {
    return { state, error: 'Tidak ada properti yang sedang dilewati.' };
  }

  const tile = BOARD_TILES[active.position];
  const activeBidders = state.players.filter((p) => !p.bankrupt).map((p) => p.id);

  if (state.settings.enableAuction && activeBidders.length >= 2) {
    const startIdx = Math.max(0, activeBidders.indexOf(playerId));
    const log = appendLog(
      state,
      'auction',
      `${active.name} melewatkan ${tile.name} — Lelang dibuka!`,
      playerId,
    );
    return {
      state: {
        ...state,
        turnStage: 'auction',
        auction: {
          tileIndex: tile.index,
          currentBid: 0,
          highestBidderId: null,
          activeBidderIds: activeBidders,
          turnBidderIndex: (startIdx + 1) % activeBidders.length,
        },
        ...log,
      },
    };
  }

  const log = appendLog(
    state,
    'end_turn',
    `${active.name} tidak membeli ${tile.name}.`,
    playerId,
  );
  return {
    state: {
      ...state,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
      ...log,
    },
  };
}

function finalizeAuction(
  state: MonopolyHostState,
  winnerId: string | null,
  amount: number,
  tileIndex: number,
): MonopolyHostState {
  const tile = BOARD_TILES[tileIndex];
  if (!winnerId || amount <= 0) {
    const log = appendLog(
      state,
      'auction',
      `Lelang ${tile.name} selesai tanpa pembeli.`,
    );
    return {
      ...state,
      auction: null,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
      ...log,
    };
  }

  const winner = state.players.find((p) => p.id === winnerId)!;
  const players = updatePlayer(state.players, winnerId, (p) => ({
    ...p,
    cash: p.cash - amount,
  }));
  const properties = {
    ...state.properties,
    [tileIndex]: { ownerId: winnerId, houses: 0, mortgaged: false },
  };
  const log = appendLog(
    state,
    'auction',
    `${winner.name} memenangkan lelang ${tile.name} seharga $${amount}!`,
    winnerId,
  );
  return checkMonopolyVictory(
    {
      ...state,
      players,
      properties,
      auction: null,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
      ...log,
    },
    winnerId,
  );
}

export function placeAuctionBid(
  state: MonopolyHostState,
  playerId: string,
  amount: number,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing' || state.turnStage !== 'auction' || !state.auction) {
    return { state, error: 'Tidak ada lelang yang berlangsung.' };
  }
  const auction = state.auction;
  const currentBidderId = auction.activeBidderIds[auction.turnBidderIndex];
  if (currentBidderId !== playerId) {
    return { state, error: 'Bukan giliran Anda menawar.' };
  }
  const bidder = state.players.find((p) => p.id === playerId);
  if (!bidder) return { state, error: 'Pemain tidak ditemukan.' };

  const minBid = auction.highestBidderId ? auction.currentBid + 10 : 10;
  if (!Number.isInteger(amount) || amount < minBid) {
    return { state, error: `Tawaran minimal $${minBid}.` };
  }
  if (amount > bidder.cash) {
    return { state, error: 'Kas Anda tidak cukup untuk tawaran ini.' };
  }

  if (auction.activeBidderIds.length === 1) {
    return { state: finalizeAuction(state, playerId, amount, auction.tileIndex) };
  }

  const nextIdx = (auction.turnBidderIndex + 1) % auction.activeBidderIds.length;
  const log = appendLog(
    state,
    'auction',
    `${bidder.name} menawar $${amount} untuk ${BOARD_TILES[auction.tileIndex].name}.`,
    playerId,
  );
  return {
    state: {
      ...state,
      auction: {
        ...auction,
        currentBid: amount,
        highestBidderId: playerId,
        turnBidderIndex: nextIdx,
      },
      ...log,
    },
  };
}

export function passAuction(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing' || state.turnStage !== 'auction' || !state.auction) {
    return { state, error: 'Tidak ada lelang yang berlangsung.' };
  }
  const auction = state.auction;
  const currentBidderId = auction.activeBidderIds[auction.turnBidderIndex];
  if (currentBidderId !== playerId) {
    return { state, error: 'Bukan giliran Anda di lelang.' };
  }

  const remaining = auction.activeBidderIds.filter((id) => id !== playerId);
  if (remaining.length === 0) {
    return {
      state: finalizeAuction(
        state,
        auction.highestBidderId,
        auction.currentBid,
        auction.tileIndex,
      ),
    };
  }
  if (remaining.length === 1 && auction.highestBidderId === remaining[0]) {
    return {
      state: finalizeAuction(
        state,
        auction.highestBidderId,
        auction.currentBid,
        auction.tileIndex,
      ),
    };
  }

  const nextIdx = auction.turnBidderIndex % remaining.length;
  const bidder = state.players.find((p) => p.id === playerId)!;
  const log = appendLog(state, 'auction', `${bidder.name} mundur dari lelang.`, playerId);
  return {
    state: {
      ...state,
      auction: {
        ...auction,
        activeBidderIds: remaining,
        turnBidderIndex: nextIdx,
      },
      ...log,
    },
  };
}

export function buildHouse(
  state: MonopolyHostState,
  playerId: string,
  tileIndex: number,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) {
    return { state, error: 'Hanya bisa membangun saat giliran Anda.' };
  }
  if (state.turnStage === 'resolve_debt' || state.turnStage === 'auction') {
    return { state, error: 'Tidak bisa membangun rumah saat sedang melunasi utang atau lelang.' };
  }

  const tile = BOARD_TILES[tileIndex];
  const own = state.properties[tileIndex];
  if (!tile || tile.kind !== 'property' || !tile.group || !tile.houseCost || !own) {
    return { state, error: 'Petak ini tidak dapat dibangun rumah.' };
  }
  if (own.ownerId !== playerId) {
    return { state, error: 'Anda bukan pemilik properti ini.' };
  }
  if (!ownsFullColorGroup(state, playerId, tile.group)) {
    return { state, error: 'Anda harus memiliki seluruh kota dalam grup warna ini tanpa gadai terlebih dahulu.' };
  }
  if (own.houses >= 5) {
    return { state, error: 'Properti ini sudah memiliki Hotel.' };
  }

  const groupTiles = COLOR_GROUP_META[tile.group].tiles;
  const minHouses = Math.min(...groupTiles.map((idx) => state.properties[idx]?.houses ?? 0));
  if (own.houses > minHouses) {
    return {
      state,
      error: 'Aturan bangun merata: bangun kota lain di grup warna ini terlebih dahulu.',
    };
  }
  if (active.cash < tile.houseCost) {
    return { state, error: `Kas kurang (biaya bangunan $${tile.houseCost}).` };
  }

  const nextHouses = own.houses + 1;
  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash - tile.houseCost!,
  }));
  const properties = {
    ...state.properties,
    [tileIndex]: { ...own, houses: nextHouses },
  };
  const label = nextHouses === 5 ? 'Hotel' : `Rumah #${nextHouses}`;
  const log = appendLog(
    state,
    'build',
    `${active.name} membangun ${label} di ${tile.name} ($${tile.houseCost}).`,
    playerId,
  );
  return { state: { ...state, players, properties, ...log } };
}

export function sellHouse(
  state: MonopolyHostState,
  playerId: string,
  tileIndex: number,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const player = state.players.find((p) => p.id === playerId);
  const active = state.players[state.currentTurnIndex];
  if (!player || !active || active.id !== playerId) {
    return { state, error: 'Hanya bisa menjual bangunan pada giliran Anda.' };
  }

  const tile = BOARD_TILES[tileIndex];
  const own = state.properties[tileIndex];
  if (!tile || tile.kind !== 'property' || !tile.group || !tile.houseCost || !own) {
    return { state, error: 'Petak ini tidak memiliki bangunan.' };
  }
  if (own.ownerId !== playerId || own.houses <= 0) {
    return { state, error: 'Tidak ada rumah/hotel untuk dijual di properti ini.' };
  }

  const groupTiles = COLOR_GROUP_META[tile.group].tiles;
  const maxHouses = Math.max(...groupTiles.map((idx) => state.properties[idx]?.houses ?? 0));
  if (own.houses < maxHouses) {
    return {
      state,
      error: 'Aturan jual merata: jual bangunan pada kota yang lebih tinggi di grup warna ini dulu.',
    };
  }

  const refund = Math.floor(tile.houseCost / 2);
  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash + refund,
  }));
  const properties = {
    ...state.properties,
    [tileIndex]: { ...own, houses: own.houses - 1 },
  };
  const log = appendLog(
    state,
    'sell',
    `${player.name} menjual bangunan di ${tile.name} (+$${refund}).`,
    playerId,
  );
  return { state: { ...state, players, properties, ...log } };
}

export function mortgageProperty(
  state: MonopolyHostState,
  playerId: string,
  tileIndex: number,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) {
    return { state, error: 'Hanya bisa menggadaikan properti pada giliran Anda.' };
  }

  const tile = BOARD_TILES[tileIndex];
  const own = state.properties[tileIndex];
  if (!tile || !tile.price || !own || own.ownerId !== playerId) {
    return { state, error: 'Properti ini bukan milik Anda.' };
  }
  if (own.mortgaged) {
    return { state, error: 'Properti ini sudah digadaikan.' };
  }
  if (tile.group && groupHasAnyHouses(state, tile.group)) {
    return { state, error: 'Jual seluruh rumah/hotel di grup warna ini sebelum menggadai.' };
  }

  const payout = Math.floor(tile.price / 2);
  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash + payout,
  }));
  const properties = {
    ...state.properties,
    [tileIndex]: { ...own, mortgaged: true },
  };
  const log = appendLog(
    state,
    'mortgage',
    `${active.name} menggadaikan ${tile.name} (+$${payout}).`,
    playerId,
  );
  return { state: { ...state, players, properties, ...log } };
}

export function unmortgageProperty(
  state: MonopolyHostState,
  playerId: string,
  tileIndex: number,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) {
    return { state, error: 'Hanya bisa menebus gadai pada giliran Anda.' };
  }

  const tile = BOARD_TILES[tileIndex];
  const own = state.properties[tileIndex];
  if (!tile || !tile.price || !own || own.ownerId !== playerId || !own.mortgaged) {
    return { state, error: 'Properti ini tidak sedang digadaikan.' };
  }

  const cost = Math.ceil(tile.price * 0.55);
  if (active.cash < cost) {
    return { state, error: `Kas kurang untuk menebus gadai (butuh $${cost}).` };
  }

  const players = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: p.cash - cost,
  }));
  const properties = {
    ...state.properties,
    [tileIndex]: { ...own, mortgaged: false },
  };
  const log = appendLog(
    state,
    'unmortgage',
    `${active.name} menebus gadai ${tile.name} ($${cost}).`,
    playerId,
  );
  return { state: { ...state, players, properties, ...log } };
}

export function payPendingDebt(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing' || state.turnStage !== 'resolve_debt' || !state.pendingDebt) {
    return { state, error: 'Tidak ada tagihan tertunda.' };
  }
  const debt = state.pendingDebt;
  if (debt.playerId !== playerId) {
    return { state, error: 'Bukan tagihan Anda.' };
  }
  const player = state.players.find((p) => p.id === playerId)!;
  if (player.cash < debt.amount) {
    return {
      state,
      error: `Kas masih kurang ($${player.cash}/$${debt.amount}). Jual rumah atau gadai properti dulu.`,
    };
  }

  const settled = applyCashCharge(
    { ...state, pendingDebt: null },
    playerId,
    debt.amount,
    debt.creditorId,
    debt.reason,
    debt.creditorId === 'bank' ? 'tax' : 'rent',
    debt.creditorId === 'bank',
  );
  return { state: settled };
}

export function declareBankruptcy(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.bankrupt) return { state, error: 'Pemain sudah bangkrut.' };

  const creditorId =
    state.pendingDebt?.playerId === playerId ? state.pendingDebt.creditorId : 'bank';

  // Likuidasi bangunan yang mungkin tersisa lalu transfer seluruh aset ke kreditor / bank
  let cashRemaining = player.cash;
  const nextProps = { ...state.properties };

  for (const [idxStr, own] of Object.entries(nextProps)) {
    const idx = Number(idxStr);
    if (own.ownerId !== playerId) continue;
    const tile = BOARD_TILES[idx];
    if (own.houses > 0 && tile?.houseCost) {
      cashRemaining += own.houses * Math.floor(tile.houseCost / 2);
    }
    if (creditorId === 'bank') {
      delete nextProps[idx];
    } else {
      nextProps[idx] = { ownerId: creditorId, houses: 0, mortgaged: own.mortgaged };
    }
  }

  let players = state.players.map((p) => {
    if (p.id === playerId) {
      return { ...p, bankrupt: true, cash: 0, jailFreeCards: 0 };
    }
    if (creditorId !== 'bank' && p.id === creditorId) {
      return {
        ...p,
        cash: p.cash + cashRemaining,
        jailFreeCards: p.jailFreeCards + player.jailFreeCards,
      };
    }
    return p;
  });

  const activeSurvivors = players.filter((p) => !p.bankrupt);
  const targetLabel =
    creditorId === 'bank'
      ? 'Bank'
      : players.find((p) => p.id === creditorId)?.name ?? 'Kreditor';

  const log = appendLog(
    state,
    'bankrupt',
    `${player.name} dinyatakan BANGKRUT! Aset diserahkan kepada ${targetLabel}.`,
    playerId,
  );

  if (activeSurvivors.length === 1) {
    const winner = activeSurvivors[0];
    return {
      state: {
        ...state,
        phase: 'finished',
        players,
        properties: nextProps,
        pendingDebt: null,
        pendingCardDeck: null,
        pendingCardDiceTotal: 0,
        auction: null,
        pendingTrade: null,
        winnerId: winner.id,
        winReason: 'Semua lawan telah bangkrut!',
        ...log,
      },
    };
  }

  const currentPlayer = state.players[state.currentTurnIndex];
  let nextTurnIndex = state.currentTurnIndex;
  let nextRound = state.roundNumber;

  if (currentPlayer?.id === playerId) {
    nextTurnIndex = getNextActivePlayerIndex(players, state.currentTurnIndex);
    if (nextTurnIndex <= state.currentTurnIndex) {
      nextRound += 1;
    }
  }

  if (state.settings.maxRounds > 0 && nextRound > state.settings.maxRounds) {
    const winner = [...activeSurvivors].sort(
      (a, b) =>
        calculatePlayerNetWorth({ players, properties: nextProps }, b.id) -
        calculatePlayerNetWorth({ players, properties: nextProps }, a.id),
    )[0];
    return {
      state: {
        ...state,
        phase: 'finished',
        players,
        properties: nextProps,
        pendingDebt: null,
        pendingCardDeck: null,
        pendingCardDiceTotal: 0,
        auction: null,
        pendingTrade: null,
        winnerId: winner.id,
        winReason: `Skor Aset Tertinggi setelah ${state.settings.maxRounds} ronde!`,
        ...log,
      },
    };
  }

  return {
    state: {
      ...state,
      players,
      properties: nextProps,
      currentTurnIndex: nextTurnIndex,
      roundNumber: nextRound,
      turnStage: 'await_roll',
      doublesStreak: 0,
      canRollAgain: false,
      pendingCardDeck: null,
      pendingCardDiceTotal: 0,
      pendingDebt: null,
      auction: null,
      pendingTrade:
        state.pendingTrade &&
        (state.pendingTrade.fromPlayerId === playerId ||
          state.pendingTrade.toPlayerId === playerId)
          ? null
          : state.pendingTrade,
      ...log,
    },
  };
}

export function proposeTrade(
  state: MonopolyHostState,
  fromPlayerId: string,
  offer: Omit<TradeOffer, 'id' | 'fromPlayerId'>,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  if (state.pendingTrade) {
    return { state, error: 'Masih ada tawaran tukar yang menunggu respons.' };
  }
  const fromPlayer = state.players.find((p) => p.id === fromPlayerId);
  const toPlayer = state.players.find((p) => p.id === offer.toPlayerId);
  if (!fromPlayer || !toPlayer || fromPlayer.bankrupt || toPlayer.bankrupt || fromPlayerId === offer.toPlayerId) {
    return { state, error: 'Target pemain tukar tidak valid.' };
  }

  const offerCash = Math.max(0, Math.floor(offer.offerCash));
  const requestCash = Math.max(0, Math.floor(offer.requestCash));
  if (offerCash > fromPlayer.cash || requestCash > toPlayer.cash) {
    return { state, error: 'Jumlah uang dalam tawaran melebihi kas pemain.' };
  }

  for (const idx of offer.offerTileIndices) {
    const own = state.properties[idx];
    const tile = BOARD_TILES[idx];
    if (!own || own.ownerId !== fromPlayerId) {
      return { state, error: 'Anda hanya dapat menawarkan properti milik Anda.' };
    }
    if (tile?.group && groupHasAnyHouses(state, tile.group)) {
      return { state, error: 'Jual rumah di grup warna tersebut sebelum menukar properti.' };
    }
  }

  for (const idx of offer.requestTileIndices) {
    const own = state.properties[idx];
    const tile = BOARD_TILES[idx];
    if (!own || own.ownerId !== offer.toPlayerId) {
      return { state, error: 'Properti yang diminta bukan milik pemain tujuan.' };
    }
    if (tile?.group && groupHasAnyHouses(state, tile.group)) {
      return { state, error: 'Properti lawan memiliki rumah di grup warnanya dan tidak bisa ditukar.' };
    }
  }

  if (
    offerCash === 0 &&
    requestCash === 0 &&
    offer.offerTileIndices.length === 0 &&
    offer.requestTileIndices.length === 0
  ) {
    return { state, error: 'Tawaran tukar tidak boleh kosong.' };
  }

  const trade: TradeOffer = {
    id: `trade-${Date.now().toString(36)}`,
    fromPlayerId,
    toPlayerId: offer.toPlayerId,
    offerCash,
    requestCash,
    offerTileIndices: [...offer.offerTileIndices],
    requestTileIndices: [...offer.requestTileIndices],
  };

  const log = appendLog(
    state,
    'trade',
    `${fromPlayer.name} mengirim tawaran tukar aset ke ${toPlayer.name}.`,
    fromPlayerId,
  );
  return { state: { ...state, pendingTrade: trade, ...log } };
}

export function respondToTrade(
  state: MonopolyHostState,
  playerId: string,
  accept: boolean,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing' || !state.pendingTrade) {
    return { state, error: 'Tidak ada tawaran tukar yang aktif.' };
  }
  const trade = state.pendingTrade;
  if (trade.toPlayerId !== playerId) {
    return { state, error: 'Tawaran ini bukan ditujukan kepada Anda.' };
  }

  const fromPlayer = state.players.find((p) => p.id === trade.fromPlayerId);
  const toPlayer = state.players.find((p) => p.id === trade.toPlayerId);
  if (!fromPlayer || !toPlayer) {
    return { state: { ...state, pendingTrade: null }, error: 'Pemain tidak ditemukan.' };
  }

  if (!accept) {
    const log = appendLog(
      state,
      'trade',
      `${toPlayer.name} menolak tawaran tukar dari ${fromPlayer.name}.`,
      playerId,
    );
    return { state: { ...state, pendingTrade: null, ...log } };
  }

  if (trade.offerCash > fromPlayer.cash || trade.requestCash > toPlayer.cash) {
    return {
      state: { ...state, pendingTrade: null },
      error: 'Saldo kas tidak lagi mencukupi untuk menyelesaikan penukaran.',
    };
  }

  const nextProps = { ...state.properties };
  for (const idx of trade.offerTileIndices) {
    const own = nextProps[idx];
    if (!own || own.ownerId !== trade.fromPlayerId) {
      return { state: { ...state, pendingTrade: null }, error: 'Kepemilikan properti berubah.' };
    }
    nextProps[idx] = { ...own, ownerId: trade.toPlayerId };
  }
  for (const idx of trade.requestTileIndices) {
    const own = nextProps[idx];
    if (!own || own.ownerId !== trade.toPlayerId) {
      return { state: { ...state, pendingTrade: null }, error: 'Kepemilikan properti berubah.' };
    }
    nextProps[idx] = { ...own, ownerId: trade.fromPlayerId };
  }

  const players = state.players.map((p) => {
    if (p.id === trade.fromPlayerId) {
      return { ...p, cash: p.cash - trade.offerCash + trade.requestCash };
    }
    if (p.id === trade.toPlayerId) {
      return { ...p, cash: p.cash - trade.requestCash + trade.offerCash };
    }
    return p;
  });

  const log = appendLog(
    state,
    'trade',
    `${toPlayer.name} menerima penukaran aset dengan ${fromPlayer.name}!`,
    playerId,
  );
  let nextState: MonopolyHostState = {
    ...state,
    players,
    properties: nextProps,
    pendingTrade: null,
    ...log,
  };
  nextState = checkMonopolyVictory(nextState, trade.fromPlayerId);
  nextState = checkMonopolyVictory(nextState, trade.toPlayerId);
  return { state: nextState };
}

export function cancelTrade(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (!state.pendingTrade || state.pendingTrade.fromPlayerId !== playerId) {
    return { state, error: 'Tidak ada tawaran milik Anda untuk dibatalkan.' };
  }
  const fromPlayer = state.players.find((p) => p.id === playerId)!;
  const log = appendLog(state, 'trade', `${fromPlayer.name} membatalkan tawaran tukar.`, playerId);
  return { state: { ...state, pendingTrade: null, ...log } };
}

function executeMonopolyCardEffect(
  inputState: MonopolyHostState,
  playerId: string,
  card: MonopolyCard,
  diceTotal: number,
): MonopolyHostState {
  const state = inputState;
  const player = state.players.find((p) => p.id === playerId)!;
  const eff = card.effect;

  if (eff.kind === 'cash') {
    if (eff.delta >= 0) {
      const players = updatePlayer(state.players, playerId, (p) => ({
        ...p,
        cash: p.cash + eff.delta,
      }));
      return {
        ...state,
        players,
        turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
      };
    }
    return applyCashCharge(
      state,
      playerId,
      Math.abs(eff.delta),
      'bank',
      card.title,
      'tax',
      true,
    );
  }

  if (eff.kind === 'jail_free') {
    const players = updatePlayer(state.players, playerId, (p) => ({
      ...p,
      jailFreeCards: p.jailFreeCards + 1,
    }));
    return {
      ...state,
      players,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    };
  }

  if (eff.kind === 'go_to_jail') {
    return sendPlayerToJail(state, playerId, `masuk Penjara karena "${card.title}"`);
  }

  if (eff.kind === 'move_to') {
    const passedGo = eff.collectGo && eff.targetIndex < player.position;
    const players = updatePlayer(state.players, playerId, (p) => ({
      ...p,
      position: eff.targetIndex,
      cash: passedGo ? p.cash + GO_SALARY : p.cash,
    }));
    return resolveLanding({ ...state, players }, playerId, eff.targetIndex, diceTotal);
  }

  if (eff.kind === 'move_rel') {
    const newPos = (((player.position + eff.steps) % 40) + 40) % 40;
    const players = updatePlayer(state.players, playerId, (p) => ({
      ...p,
      position: newPos,
    }));
    return resolveLanding({ ...state, players }, playerId, newPos, diceTotal);
  }

  if (eff.kind === 'nearest_railroad') {
    const target =
      RAILROAD_INDICES.find((idx) => idx > player.position) ?? RAILROAD_INDICES[0];
    const passedGo = target < player.position;
    const players = updatePlayer(state.players, playerId, (p) => ({
      ...p,
      position: target,
      cash: passedGo ? p.cash + GO_SALARY : p.cash,
    }));
    return resolveLanding({ ...state, players }, playerId, target, diceTotal, 2);
  }

  if (eff.kind === 'nearest_utility') {
    const target =
      UTILITY_INDICES.find((idx) => idx > player.position) ?? UTILITY_INDICES[0];
    const passedGo = target < player.position;
    const players = updatePlayer(state.players, playerId, (p) => ({
      ...p,
      position: target,
      cash: passedGo ? p.cash + GO_SALARY : p.cash,
    }));
    return resolveLanding({ ...state, players }, playerId, target, diceTotal);
  }

  if (eff.kind === 'repairs') {
    let repairCost = 0;
    for (const own of Object.values(state.properties)) {
      if (own.ownerId !== playerId) continue;
      if (own.houses === 5) repairCost += eff.perHotel;
      else repairCost += own.houses * eff.perHouse;
    }
    if (repairCost === 0) {
      return {
        ...state,
        turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
      };
    }
    return applyCashCharge(state, playerId, repairCost, 'bank', card.title, 'tax', true);
  }

  if (eff.kind === 'from_all_players') {
    let gained = 0;
    const players = state.players.map((p) => {
      if (p.id === playerId || p.bankrupt) return p;
      const gift = Math.min(p.cash, eff.amount);
      gained += gift;
      return { ...p, cash: p.cash - gift };
    });
    const finalPlayers = updatePlayer(players, playerId, (p) => ({
      ...p,
      cash: p.cash + gained,
    }));
    return {
      ...state,
      players: finalPlayers,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    };
  }

  // to_all_players
  const others = state.players.filter((p) => p.id !== playerId && !p.bankrupt);
  const total = others.length * eff.amount;
  if (player.cash >= total) {
    const players = state.players.map((p) => {
      if (p.bankrupt) return p;
      if (p.id === playerId) return { ...p, cash: p.cash - total };
      return { ...p, cash: p.cash + eff.amount };
    });
    return {
      ...state,
      players,
      turnStage: state.canRollAgain ? 'await_roll' : 'turn_end',
    };
  }
  return applyCashCharge(state, playerId, total, 'bank', card.title, 'tax', false);
}

export function drawPendingCard(
  inputState: MonopolyHostState,
  playerId: string,
  rng: () => number = Math.random,
): { state: MonopolyHostState; error?: string } {
  if (inputState.phase !== 'playing') return { state: inputState, error: 'Permainan belum aktif.' };
  const active = inputState.players[inputState.currentTurnIndex];
  if (!active || active.id !== playerId) return { state: inputState, error: 'Belum giliran Anda.' };
  if (inputState.turnStage !== 'draw_card' || !inputState.pendingCardDeck) {
    return { state: inputState, error: 'Tidak ada kartu yang perlu diambil.' };
  }

  const deck = inputState.pendingCardDeck;
  const diceTotal = inputState.pendingCardDiceTotal || 7;
  const cleared: MonopolyHostState = {
    ...inputState,
    pendingCardDeck: null,
    pendingCardDiceTotal: 0,
  };

  const drawn = drawCard(cleared, deck, rng);
  let state = drawn.state;
  const card = drawn.card;
  const prefix = deck === 'chance' ? 'Kesempatan' : 'Dana Umum';
  const cardLog = appendLog(
    state,
    'card',
    `${active.name} menarik ${prefix}: "${card.title}" — ${card.description}`,
    playerId,
  );
  state = { ...state, ...cardLog };
  return { state: executeMonopolyCardEffect(state, playerId, card, diceTotal) };
}

export function endTurn(
  state: MonopolyHostState,
  playerId: string,
): { state: MonopolyHostState; error?: string } {
  if (state.phase !== 'playing') return { state, error: 'Permainan belum aktif.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== playerId) return { state, error: 'Belum giliran Anda.' };
  if (state.turnStage !== 'turn_end') {
    return { state, error: 'Masih ada langkah wajib sebelum mengakhiri giliran.' };
  }

  const nextIdx = getNextActivePlayerIndex(state.players, state.currentTurnIndex);
  const wrapped = nextIdx <= state.currentTurnIndex;
  const nextRound = wrapped ? state.roundNumber + 1 : state.roundNumber;

  if (state.settings.maxRounds > 0 && nextRound > state.settings.maxRounds) {
    const survivors = state.players.filter((p) => !p.bankrupt);
    const winner = [...survivors].sort(
      (a, b) => calculatePlayerNetWorth(state, b.id) - calculatePlayerNetWorth(state, a.id),
    )[0];
    const log = appendLog(
      state,
      'end_turn',
      `Batas ${state.settings.maxRounds} ronde tercapai! Pemenang kekayaan bersih tertinggi: ${winner.name}.`,
      winner.id,
    );
    return {
      state: {
        ...state,
        phase: 'finished',
        pendingTrade: null,
        winnerId: winner.id,
        winReason: `Skor Aset Tertinggi setelah ${state.settings.maxRounds} ronde!`,
        ...log,
      },
    };
  }

  const nextPlayer = state.players[nextIdx];
  const log = appendLog(
    state,
    'end_turn',
    `Giliran berpindah ke ${nextPlayer.name}.`,
    nextPlayer.id,
  );
  return {
    state: {
      ...state,
      currentTurnIndex: nextIdx,
      roundNumber: nextRound,
      turnStage: 'await_roll',
      doublesStreak: 0,
      canRollAgain: false,
      pendingCardDeck: null,
      pendingCardDiceTotal: 0,
      pendingTrade: null,
      ...log,
    },
  };
}

export function sanitizeMonopolyState(
  state: MonopolyHostState,
  viewerId: string,
): MonopolySanitizedState {
  const { chanceDeck, communityDeck, ...rest } = state;
  return {
    ...rest,
    myPlayerId: viewerId,
    chanceRemaining: chanceDeck.length,
    communityRemaining: communityDeck.length,
  };
}
