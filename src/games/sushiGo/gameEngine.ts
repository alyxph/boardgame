import { cardsPerPlayer, createSushiDeck, dealHands, shuffleDeck } from './deck';
import { determineWinners, scoreRound } from './scoring';
import {
  isNigiri,
  type PlayedCard,
  type SushiGameState,
  type SushiPlayerState,
  type SushiSanitizedState,
} from './types';

export interface EngineResult {
  state: SushiGameState;
  error?: string;
  shouldResolve?: boolean;
}

export function createWaitingGame(roomCode: string, hostId: string, hostName: string): SushiGameState {
  return {
    roomCode,
    hostId,
    phase: 'waiting',
    round: 0,
    turn: 0,
    deck: [],
    players: [createPlayer(hostId, hostName, false)],
    recentReveal: {},
    winners: [],
  };
}

export function createPlayer(id: string, name: string, isBot: boolean): SushiPlayerState {
  return {
    id,
    name: name.trim().slice(0, 20) || (isBot ? 'Bot' : 'Pemain'),
    isBot,
    connected: true,
    hand: [],
    tableau: [],
    pendingPick: null,
    totalScore: 0,
    roundScores: [],
  };
}

export function addPlayer(state: SushiGameState, player: SushiPlayerState): EngineResult {
  if (state.phase !== 'waiting') return { state, error: 'Permainan sudah dimulai.' };
  if (state.players.length >= 5) return { state, error: 'Room sudah penuh (maksimal 5 pemain).' };
  if (state.players.some((entry) => entry.id === player.id)) {
    return {
      state: {
        ...state,
        players: state.players.map((entry) =>
          entry.id === player.id
            ? { ...entry, name: player.name, isBot: player.isBot, connected: true }
            : entry,
        ),
      },
    };
  }
  return { state: { ...state, players: [...state.players, player] } };
}

export function removePlayer(state: SushiGameState, playerId: string): SushiGameState {
  if (state.phase === 'waiting') {
    return { ...state, players: state.players.filter((player) => player.id !== playerId) };
  }
  return {
    ...state,
    players: state.players.map((player) =>
      player.id === playerId ? { ...player, isBot: true, connected: false } : player,
    ),
  };
}

export function startGame(state: SushiGameState, random: () => number = Math.random): EngineResult {
  if (state.phase !== 'waiting') return { state, error: 'Permainan sudah dimulai.' };
  if (state.players.length < 2 || state.players.length > 5) {
    return { state, error: 'Sushi Go membutuhkan 2 sampai 5 pemain.' };
  }
  const deck = shuffleDeck(createSushiDeck(), random);
  const { hands, remainingDeck } = dealHands(deck, state.players.length);
  return {
    state: {
      ...state,
      phase: 'picking',
      round: 1,
      turn: 1,
      deck: remainingDeck,
      recentReveal: {},
      winners: [],
      players: state.players.map((player, index) => ({
        ...player,
        hand: hands[index],
        tableau: [],
        pendingPick: null,
        totalScore: 0,
        roundScores: [],
      })),
    },
  };
}

function hasAvailableChopsticks(player: SushiPlayerState): boolean {
  return player.tableau.some((card) => card.type === 'chopsticks');
}

export function pickCards(state: SushiGameState, playerId: string, cardIds: string[]): EngineResult {
  if (state.phase !== 'picking') return { state, error: 'Belum waktunya memilih kartu.' };
  const player = state.players.find((entry) => entry.id === playerId);
  if (!player) return { state, error: 'Pemain tidak ditemukan.' };
  if (player.pendingPick) return { state, error: 'Pilihan sudah dikunci.' };
  if (cardIds.length !== 1 && cardIds.length !== 2) return { state, error: 'Pilih satu kartu.' };
  if (new Set(cardIds).size !== cardIds.length) return { state, error: 'Kartu yang dipilih harus berbeda.' };
  if (!cardIds.every((id) => player.hand.some((card) => card.id === id))) {
    return { state, error: 'Kartu tidak ada di tangan Anda.' };
  }
  if (cardIds.length === 2) {
    if (player.hand.length < 2 || !hasAvailableChopsticks(player)) {
      return { state, error: 'Chopsticks belum tersedia untuk mengambil dua kartu.' };
    }
  }
  const nextState = {
    ...state,
    players: state.players.map((entry) =>
      entry.id === playerId ? { ...entry, pendingPick: [...cardIds] } : entry,
    ),
  };
  return {
    state: nextState,
    shouldResolve: nextState.players.every((entry) => entry.pendingPick !== null),
  };
}

function orderPickedCards(cards: PlayedCard[]): PlayedCard[] {
  if (cards.length !== 2) return cards;
  if (cards.some((card) => card.type === 'wasabi') && cards.some((card) => isNigiri(card.type))) {
    return [...cards].sort((a) => (a.type === 'wasabi' ? -1 : 1));
  }
  return cards;
}

function playCard(tableau: PlayedCard[], card: PlayedCard): PlayedCard[] {
  if (!isNigiri(card.type)) return [...tableau, card];
  const freeWasabiIndex = tableau.findIndex(
    (entry) => entry.type === 'wasabi' && !entry.usedByNigiriId,
  );
  if (freeWasabiIndex < 0) return [...tableau, card];
  const next = tableau.map((entry, index) =>
    index === freeWasabiIndex ? { ...entry, usedByNigiriId: card.id } : entry,
  );
  next.push({ ...card, wasabiAttached: true });
  return next;
}

export function revealPicks(state: SushiGameState): EngineResult {
  if (state.phase !== 'picking' || state.players.some((player) => !player.pendingPick)) {
    return { state, error: 'Masih ada pemain yang belum memilih.' };
  }
  const recentReveal: Record<string, PlayedCard[]> = {};
  const players = state.players.map((player) => {
    const pickedIds = player.pendingPick ?? [];
    const picked = orderPickedCards(
      pickedIds.map((id) => player.hand.find((card) => card.id === id)!).filter(Boolean),
    );
    let tableau = [...player.tableau];
    for (const card of picked) tableau = playCard(tableau, card);

    let hand = player.hand.filter((card) => !pickedIds.includes(card.id));
    if (picked.length === 2) {
      const chopsticksIndex = tableau.findIndex((card) => card.type === 'chopsticks');
      if (chopsticksIndex >= 0) {
        const [returned] = tableau.splice(chopsticksIndex, 1);
        hand = [...hand, { id: returned.id, type: returned.type }];
      }
    }
    recentReveal[player.id] = picked.map((card) =>
      tableau.find((played) => played.id === card.id) ?? card,
    );
    return { ...player, hand, tableau, pendingPick: null };
  });
  return { state: { ...state, phase: 'revealing', players, recentReveal } };
}

export function finishReveal(state: SushiGameState): EngineResult {
  if (state.phase !== 'revealing') return { state, error: 'Tidak ada kartu yang sedang dibuka.' };
  if (state.players.every((player) => player.hand.length === 0)) {
    const breakdowns = scoreRound(state.players, state.round);
    return {
      state: {
        ...state,
        phase: 'roundScore',
        recentReveal: {},
        players: state.players.map((player) => {
          const breakdown = breakdowns[player.id];
          return {
            ...player,
            totalScore: player.totalScore + breakdown.total,
            roundScores: [...player.roundScores, breakdown],
          };
        }),
      },
    };
  }

  const passedHands = state.players.map(
    (_, index) => state.players[(index - 1 + state.players.length) % state.players.length].hand,
  );
  return {
    state: {
      ...state,
      phase: 'picking',
      turn: state.turn + 1,
      recentReveal: {},
      players: state.players.map((player, index) => ({ ...player, hand: passedHands[index] })),
    },
  };
}

export function advanceRound(state: SushiGameState): EngineResult {
  if (state.phase !== 'roundScore') return { state, error: 'Ronde belum selesai.' };
  if (state.round === 3) {
    const players = state.players;
    return {
      state: { ...state, phase: 'gameOver', winners: determineWinners(players) },
    };
  }
  const { hands, remainingDeck } = dealHands(state.deck, state.players.length);
  return {
    state: {
      ...state,
      phase: 'picking',
      round: state.round + 1,
      turn: 1,
      deck: remainingDeck,
      recentReveal: {},
      players: state.players.map((player, index) => ({
        ...player,
        hand: hands[index],
        tableau: player.tableau.filter((card) => card.type === 'pudding'),
        pendingPick: null,
      })),
    },
  };
}

export function autoPickLastCards(state: SushiGameState): EngineResult {
  if (state.phase !== 'picking') return { state };
  let next = state;
  for (const player of next.players) {
    if (!player.pendingPick && player.hand.length === 1) {
      next = pickCards(next, player.id, [player.hand[0].id]).state;
    }
  }
  return { state: next, shouldResolve: next.players.every((player) => player.pendingPick !== null) };
}

export function pickForBot(state: SushiGameState, playerId: string): string[] {
  const player = state.players.find((entry) => entry.id === playerId);
  if (!player || !player.hand.length) return [];
  const values: Record<string, number> = {
    nigiriSquid: 9,
    nigiriSalmon: 7,
    tempura: 6,
    sashimi: 6,
    dumpling: 6,
    maki3: 5,
    pudding: 5,
    nigiriEgg: 4,
    maki2: 4,
    wasabi: 3,
    maki1: 2,
    chopsticks: 2,
  };
  const ranked = [...player.hand].sort((a, b) => (values[b.type] ?? 0) - (values[a.type] ?? 0));
  const useChopsticks = hasAvailableChopsticks(player) && player.hand.length >= 3;
  return useChopsticks ? ranked.slice(0, 2).map((card) => card.id) : [ranked[0].id];
}

export function sanitizeState(state: SushiGameState, viewerId: string): SushiSanitizedState {
  const viewer = state.players.find((player) => player.id === viewerId);
  return {
    roomCode: state.roomCode,
    phase: state.phase,
    round: state.round,
    turn: state.turn,
    myPlayerId: viewerId,
    hostId: state.hostId,
    myHand: viewer?.hand ?? [],
    deckRemaining: state.deck.length,
    canStart: state.phase === 'waiting' && state.players.length >= 2 && state.players.length <= 5,
    winners: state.winners,
    players: state.players.map((player) => ({
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      connected: player.connected,
      isHost: player.id === state.hostId,
      handCount: player.hand.length,
      tableau: player.tableau,
      hasPicked: Boolean(player.pendingPick),
      totalScore: player.totalScore,
      roundScores: player.roundScores,
      recentReveal: state.recentReveal[player.id] ?? [],
    })),
  };
}

export { cardsPerPlayer };
