import {
  UNO_COLOR_META,
  calculateHandPoints,
  createUnoDeck,
  formatUnoCardLabel,
  shuffleCards,
} from './deck';
import type {
  UnoCard,
  UnoColor,
  UnoHostState,
  UnoPlayer,
  UnoPlayerScoreBreakdown,
  UnoPublicPlayer,
  UnoRoundSummary,
  UnoSanitizedState,
  UnoSettings,
} from './types';

export const MIN_UNO_PLAYERS = 2;
export const MAX_UNO_PLAYERS = 8;
export const INITIAL_UNO_HAND_SIZE = 7;

export const DEFAULT_UNO_SETTINGS: UnoSettings = {
  matchMode: 'single_round',
  targetScore: 500,
  stacking: true,
};

const BOT_NAMES = [
  'Bot Nala',
  'Bot Bima',
  'Bot Tari',
  'Bot Sena',
  'Bot Kiki',
  'Bot Rama',
  'Bot Dira',
];

function advanceTurnIndex(
  currentIndex: number,
  direction: 1 | -1,
  playerCount: number,
  steps = 1,
): number {
  if (playerCount <= 0) return 0;
  return (((currentIndex + direction * steps) % playerCount) + playerCount) % playerCount;
}

function isNumberCard(card: UnoCard): boolean {
  return card.color !== 'wild' && card.value >= '0' && card.value <= '9';
}

export function createWaitingUnoState(
  roomCode: string,
  hostPlayerId: string,
  hostName: string,
  settings?: Partial<UnoSettings>,
): UnoHostState {
  const cleanName = hostName.trim().slice(0, 20) || 'Host';
  return {
    roomCode,
    phase: 'waiting',
    players: [
      {
        id: hostPlayerId,
        name: cleanName,
        score: 0,
        isHost: true,
        isBot: false,
        connected: true,
      },
    ],
    hands: {},
    drawPile: [],
    discardPile: [],
    activeColor: 'red',
    direction: 1,
    currentTurnIndex: 0,
    pendingDrawCount: 0,
    pendingDrawType: null,
    drawnCardId: null,
    unoArmedByPlayer: {},
    unoVulnerablePlayerId: null,
    settings: { ...DEFAULT_UNO_SETTINGS, ...settings },
    roundNumber: 1,
    roundHistory: [],
    lastRoundSummary: null,
    winnerId: null,
    lastActionSeq: 0,
    lastAction: null,
  };
}

export function addUnoPlayer(
  state: UnoHostState,
  playerId: string,
  name: string,
  isBot = false,
): { state: UnoHostState; error?: string } {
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
    return { state, error: 'Permainan UNO sudah dimulai.' };
  }
  if (state.players.length >= MAX_UNO_PLAYERS) {
    return { state, error: `Maksimal ${MAX_UNO_PLAYERS} pemain per room UNO.` };
  }

  const fallbackName = `Pemain ${state.players.length + 1}`;
  const cleanName = name.trim().slice(0, 20) || fallbackName;
  const duplicate = state.players.some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  const finalName = duplicate ? `${cleanName} #${state.players.length + 1}` : cleanName;

  const newPlayer: UnoPlayer = {
    id: playerId,
    name: finalName,
    score: 0,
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

export function addUnoBot(state: UnoHostState): { state: UnoHostState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Tidak bisa menambah Bot setelah permainan dimulai.' };
  }
  if (state.players.length >= MAX_UNO_PLAYERS) {
    return { state, error: `Maksimal ${MAX_UNO_PLAYERS} pemain per room UNO.` };
  }

  const usedNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const botName =
    BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) ??
    `Bot ${state.players.filter((p) => p.isBot).length + 1}`;
  const botId = `bot-${Date.now().toString(36)}-${state.players.length + 1}`;
  return addUnoPlayer(state, botId, botName, true);
}

export function removeUnoPlayer(state: UnoHostState, playerId: string): UnoHostState {
  const target = state.players.find((p) => p.id === playerId);
  if (!target || target.isHost) return state;

  if (state.phase === 'waiting') {
    return {
      ...state,
      players: state.players.filter((p) => p.id !== playerId),
    };
  }

  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p,
    ),
  };
}

export function updateUnoSettings(
  state: UnoHostState,
  partial: Partial<UnoSettings>,
): UnoHostState {
  if (state.phase !== 'waiting') return state;
  const nextTarget =
    typeof partial.targetScore === 'number'
      ? Math.max(100, Math.min(1000, partial.targetScore))
      : state.settings.targetScore;
  return {
    ...state,
    settings: {
      matchMode: partial.matchMode ?? state.settings.matchMode,
      targetScore: nextTarget,
      stacking: partial.stacking ?? state.settings.stacking,
    },
  };
}

function dealRoundState(
  state: UnoHostState,
  roundNumber: number,
  resetScores: boolean,
  rng: () => number,
): { state: UnoHostState; error?: string } {
  if (state.players.length < MIN_UNO_PLAYERS) {
    return { state, error: `Minimal ${MIN_UNO_PLAYERS} pemain untuk memulai UNO.` };
  }

  const players = resetScores
    ? state.players.map((p) => ({ ...p, score: 0 }))
    : state.players;

  const shuffled = shuffleCards(createUnoDeck(), rng);
  const hands: Record<string, UnoCard[]> = {};
  let cursor = 0;

  for (const player of players) {
    hands[player.id] = shuffled.slice(cursor, cursor + INITIAL_UNO_HAND_SIZE);
    cursor += INITIAL_UNO_HAND_SIZE;
  }

  const remaining = shuffled.slice(cursor);
  const openerIndex = remaining.findIndex(isNumberCard);
  const chosenIndex = openerIndex >= 0 ? openerIndex : 0;
  const openingCard = remaining[chosenIndex];
  const drawPile = remaining.filter((_, idx) => idx !== chosenIndex);
  const activeColor: UnoColor =
    openingCard.color === 'wild' ? 'red' : openingCard.color;
  const firstPlayer = players[0];
  const seq = state.lastActionSeq + 1;

  return {
    state: {
      ...state,
      phase: 'playing',
      players,
      hands,
      drawPile,
      discardPile: [openingCard],
      activeColor,
      direction: 1,
      currentTurnIndex: 0,
      pendingDrawCount: 0,
      pendingDrawType: null,
      drawnCardId: null,
      unoArmedByPlayer: {},
      unoVulnerablePlayerId: null,
      roundNumber,
      roundHistory: resetScores ? [] : state.roundHistory,
      lastRoundSummary: null,
      winnerId: null,
      lastActionSeq: seq,
      lastAction: {
        seq,
        type: 'start',
        playerId: firstPlayer.id,
        playerName: firstPlayer.name,
        text: `Ronde ${roundNumber} dimulai! Kartu pembuka ${formatUnoCardLabel(openingCard)}. Giliran ${firstPlayer.name}.`,
        card: openingCard,
      },
    },
  };
}

export function startUnoGame(
  state: UnoHostState,
  rng: () => number = Math.random,
): { state: UnoHostState; error?: string } {
  return dealRoundState(state, 1, true, rng);
}

export function startNextUnoRound(
  state: UnoHostState,
  rng: () => number = Math.random,
): { state: UnoHostState; error?: string } {
  if (state.phase !== 'round_over') {
    return { state, error: 'Ronde saat ini belum selesai.' };
  }
  return dealRoundState(state, state.roundNumber + 1, false, rng);
}

export function canPlayCard(
  card: UnoCard,
  topCard: UnoCard | null,
  activeColor: UnoColor,
  pendingDrawCount: number,
  pendingDrawType: 'draw2' | 'wild4' | null,
): boolean {
  if (!topCard) return true;

  if (pendingDrawCount > 0 && pendingDrawType) {
    return card.value === pendingDrawType;
  }

  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (card.value === topCard.value) return true;
  return false;
}

export function getPlayableCardIds(state: UnoHostState, playerId: string): string[] {
  if (state.phase !== 'playing') return [];
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) return [];

  const hand = state.hands[playerId] ?? [];
  const topCard = state.discardPile[state.discardPile.length - 1] ?? null;

  if (state.drawnCardId) {
    const drawnCard = hand.find((c) => c.id === state.drawnCardId);
    if (
      drawnCard &&
      canPlayCard(
        drawnCard,
        topCard,
        state.activeColor,
        state.pendingDrawCount,
        state.pendingDrawType,
      )
    ) {
      return [drawnCard.id];
    }
    return [];
  }

  return hand
    .filter((card) =>
      canPlayCard(
        card,
        topCard,
        state.activeColor,
        state.pendingDrawCount,
        state.pendingDrawType,
      ),
    )
    .map((c) => c.id);
}

export function drawCardsReshuffling(
  drawPile: readonly UnoCard[],
  discardPile: readonly UnoCard[],
  count: number,
  rng: () => number = Math.random,
): { drawn: UnoCard[]; drawPile: UnoCard[]; discardPile: UnoCard[] } {
  let nextDraw = [...drawPile];
  let nextDiscard = [...discardPile];
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i++) {
    if (nextDraw.length === 0) {
      if (nextDiscard.length <= 1) break;
      const topCard = nextDiscard[nextDiscard.length - 1];
      const recycled = shuffleCards(nextDiscard.slice(0, -1), rng);
      nextDraw = recycled;
      nextDiscard = [topCard];
    }
    const card = nextDraw.shift();
    if (!card) break;
    drawn.push(card);
  }

  return { drawn, drawPile: nextDraw, discardPile: nextDiscard };
}

export function playUnoCard(
  state: UnoHostState,
  playerId: string,
  cardId: string,
  chosenColor?: UnoColor,
  rng: () => number = Math.random,
): { state: UnoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Belum giliran Anda.' };
  }

  const hand = state.hands[playerId] ?? [];
  const cardIndex = hand.findIndex((c) => c.id === cardId);
  if (cardIndex < 0) {
    return { state, error: 'Kartu tidak ditemukan di tangan Anda.' };
  }

  if (state.drawnCardId && state.drawnCardId !== cardId) {
    return {
      state,
      error: 'Setelah mengambil kartu, Anda hanya boleh memainkan kartu yang baru diambil atau menekan Lewati.',
    };
  }

  const card = hand[cardIndex];
  const topCard = state.discardPile[state.discardPile.length - 1] ?? null;

  if (
    !canPlayCard(
      card,
      topCard,
      state.activeColor,
      state.pendingDrawCount,
      state.pendingDrawType,
    )
  ) {
    if (state.pendingDrawCount > 0 && state.pendingDrawType) {
      const label = state.pendingDrawType === 'draw2' ? '+2' : 'Wild +4';
      return {
        state,
        error: `Anda sedang terkena penalti +${state.pendingDrawCount}. Mainkan kartu ${label} untuk menumpuk atau ambil kartu penalti.`,
      };
    }
    return { state, error: 'Kartu ini tidak cocok dengan warna atau angka kartu di meja.' };
  }

  if (card.color === 'wild' && !chosenColor) {
    return { state, error: 'Pilih warna baru untuk kartu Wild.' };
  }

  const nextActiveColor: UnoColor =
    card.color === 'wild' ? (chosenColor as UnoColor) : card.color;
  const remainingHand = hand.filter((_, idx) => idx !== cardIndex);
  let nextHands: Record<string, UnoCard[]> = {
    ...state.hands,
    [playerId]: remainingHand,
  };
  let nextDrawPile = [...state.drawPile];
  let nextDiscardPile = [...state.discardPile, card];
  let nextDirection: 1 | -1 = state.direction;
  let nextPendingDrawCount = state.pendingDrawCount;
  let nextPendingDrawType = state.pendingDrawType;
  let nextTurnIndex = state.currentTurnIndex;
  const playerCount = state.players.length;
  const nextArmed = { ...state.unoArmedByPlayer };

  // Cek kemenangan ronde jika kartu habis
  if (remainingHand.length === 0) {
    const endPenalty =
      card.value === 'draw2' ? 2 : card.value === 'wild4' ? 4 : 0;
    if (endPenalty > 0) {
      const victimIdx = advanceTurnIndex(
        state.currentTurnIndex,
        nextDirection,
        playerCount,
        1,
      );
      const victim = state.players[victimIdx];
      const drawnRes = drawCardsReshuffling(
        nextDrawPile,
        nextDiscardPile,
        endPenalty,
        rng,
      );
      nextDrawPile = drawnRes.drawPile;
      nextDiscardPile = drawnRes.discardPile;
      nextHands = {
        ...nextHands,
        [victim.id]: [...(nextHands[victim.id] ?? []), ...drawnRes.drawn],
      };
    }

    let pointsEarned = 0;
    const rawBreakdowns = state.players.map((p) => {
      const pHand = nextHands[p.id] ?? [];
      const contrib = p.id === playerId ? 0 : calculateHandPoints(pHand);
      pointsEarned += contrib;
      return { player: p, remainingCards: pHand.length, contrib };
    });

    const updatedPlayers = state.players.map((p) =>
      p.id === playerId ? { ...p, score: p.score + pointsEarned } : p,
    );
    const updatedWinner = updatedPlayers.find((p) => p.id === playerId)!;

    const playerBreakdowns: UnoPlayerScoreBreakdown[] = rawBreakdowns.map((b) => ({
      playerId: b.player.id,
      playerName: b.player.name,
      remainingCards: b.remainingCards,
      pointsContributed: b.contrib,
      totalScore: b.player.id === playerId ? updatedWinner.score : b.player.score,
    }));

    const roundSummary: UnoRoundSummary = {
      roundNumber: state.roundNumber,
      winnerId: playerId,
      winnerName: activePlayer.name,
      pointsEarned,
      playerBreakdowns,
    };

    const matchFinished =
      state.settings.matchMode === 'single_round' ||
      updatedWinner.score >= state.settings.targetScore;
    const seq = state.lastActionSeq + 1;

    return {
      state: {
        ...state,
        phase: matchFinished ? 'finished' : 'round_over',
        players: updatedPlayers,
        hands: nextHands,
        drawPile: nextDrawPile,
        discardPile: nextDiscardPile,
        activeColor: nextActiveColor,
        pendingDrawCount: 0,
        pendingDrawType: null,
        drawnCardId: null,
        unoArmedByPlayer: {},
        unoVulnerablePlayerId: null,
        roundHistory: [...state.roundHistory, roundSummary],
        lastRoundSummary: roundSummary,
        winnerId: matchFinished ? playerId : null,
        lastActionSeq: seq,
        lastAction: {
          seq,
          type: 'round_win',
          playerId,
          playerName: activePlayer.name,
          text: `${activePlayer.name} menghabiskan kartunya (+${pointsEarned} poin)!`,
          card,
          chosenColor: card.color === 'wild' ? nextActiveColor : undefined,
        },
      },
    };
  }

  // Terapkan efek kartu untuk giliran berikutnya
  let actionDetail = `memainkan ${formatUnoCardLabel(card)}`;
  if (card.color === 'wild') {
    actionDetail = `memainkan ${formatUnoCardLabel(card)} → warna ${UNO_COLOR_META[nextActiveColor].label}`;
  }

  if (card.value === 'skip') {
    const skipped =
      state.players[advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 1)];
    nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 2);
    actionDetail += ` (melewati ${skipped.name})`;
  } else if (card.value === 'reverse') {
    if (playerCount === 2) {
      nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 2);
      actionDetail += ' (giliran lanjut)';
    } else {
      nextDirection = nextDirection === 1 ? -1 : 1;
      nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 1);
      actionDetail += ' (arah putaran berbalik)';
    }
  } else if (card.value === 'draw2') {
    if (state.settings.stacking) {
      nextPendingDrawCount += 2;
      nextPendingDrawType = 'draw2';
      nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 1);
      actionDetail += ` (tumpukan penalti +${nextPendingDrawCount})`;
    } else {
      const victim =
        state.players[advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 1)];
      const drawnRes = drawCardsReshuffling(nextDrawPile, nextDiscardPile, 2, rng);
      nextDrawPile = drawnRes.drawPile;
      nextDiscardPile = drawnRes.discardPile;
      nextHands = {
        ...nextHands,
        [victim.id]: [...(nextHands[victim.id] ?? []), ...drawnRes.drawn],
      };
      nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 2);
      actionDetail += ` (${victim.name} menarik 2 kartu)`;
    }
  } else if (card.value === 'wild4') {
    if (state.settings.stacking) {
      nextPendingDrawCount += 4;
      nextPendingDrawType = 'wild4';
      nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 1);
      actionDetail += ` (tumpukan penalti +${nextPendingDrawCount})`;
    } else {
      const victim =
        state.players[advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 1)];
      const drawnRes = drawCardsReshuffling(nextDrawPile, nextDiscardPile, 4, rng);
      nextDrawPile = drawnRes.drawPile;
      nextDiscardPile = drawnRes.discardPile;
      nextHands = {
        ...nextHands,
        [victim.id]: [...(nextHands[victim.id] ?? []), ...drawnRes.drawn],
      };
      nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 2);
      actionDetail += ` (${victim.name} menarik 4 kartu)`;
    }
  } else {
    nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, nextDirection, playerCount, 1);
  }

  // Cek status UNO pemain saat kartu tersisa 1
  const wasPreArmed = Boolean(nextArmed[playerId]);
  nextArmed[playerId] = false;
  let nextVulnerablePlayerId: string | null = null;
  let actionType: 'play' | 'play_uno' = 'play';

  if (remainingHand.length === 1) {
    if (wasPreArmed) {
      actionType = 'play_uno';
      actionDetail += ' dan meneriakkan UNO!';
    } else {
      nextVulnerablePlayerId = playerId;
    }
  }

  const seq = state.lastActionSeq + 1;
  return {
    state: {
      ...state,
      hands: nextHands,
      drawPile: nextDrawPile,
      discardPile: nextDiscardPile,
      activeColor: nextActiveColor,
      direction: nextDirection,
      currentTurnIndex: nextTurnIndex,
      pendingDrawCount: nextPendingDrawCount,
      pendingDrawType: nextPendingDrawType,
      drawnCardId: null,
      unoArmedByPlayer: nextArmed,
      unoVulnerablePlayerId: nextVulnerablePlayerId,
      lastActionSeq: seq,
      lastAction: {
        seq,
        type: actionType,
        playerId,
        playerName: activePlayer.name,
        text: `${activePlayer.name} ${actionDetail}.`,
        card,
        chosenColor: card.color === 'wild' ? nextActiveColor : undefined,
      },
    },
  };
}

export function drawUnoCard(
  state: UnoHostState,
  playerId: string,
  rng: () => number = Math.random,
): { state: UnoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Belum giliran Anda.' };
  }

  if (state.drawnCardId) {
    return { state, error: 'Anda sudah mengambil kartu di giliran ini. Mainkan kartu baru tersebut atau tekan Lewati.' };
  }

  const nextArmed = { ...state.unoArmedByPlayer, [playerId]: false };
  const playerCount = state.players.length;
  const hand = state.hands[playerId] ?? [];

  if (state.pendingDrawCount > 0) {
    const penaltyCount = state.pendingDrawCount;
    const drawnRes = drawCardsReshuffling(state.drawPile, state.discardPile, penaltyCount, rng);
    const nextHand = [...hand, ...drawnRes.drawn];
    const nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, state.direction, playerCount, 1);
    const seq = state.lastActionSeq + 1;

    return {
      state: {
        ...state,
        hands: { ...state.hands, [playerId]: nextHand },
        drawPile: drawnRes.drawPile,
        discardPile: drawnRes.discardPile,
        currentTurnIndex: nextTurnIndex,
        pendingDrawCount: 0,
        pendingDrawType: null,
        drawnCardId: null,
        unoArmedByPlayer: nextArmed,
        unoVulnerablePlayerId: null,
        lastActionSeq: seq,
        lastAction: {
          seq,
          type: 'draw_penalty',
          playerId,
          playerName: activePlayer.name,
          text: `${activePlayer.name} menarik ${drawnRes.drawn.length} kartu penalti.`,
        },
      },
    };
  }

  const drawnRes = drawCardsReshuffling(state.drawPile, state.discardPile, 1, rng);
  if (drawnRes.drawn.length === 0) {
    const nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, state.direction, playerCount, 1);
    const seq = state.lastActionSeq + 1;
    return {
      state: {
        ...state,
        currentTurnIndex: nextTurnIndex,
        drawnCardId: null,
        unoArmedByPlayer: nextArmed,
        unoVulnerablePlayerId: null,
        lastActionSeq: seq,
        lastAction: {
          seq,
          type: 'pass',
          playerId,
          playerName: activePlayer.name,
          text: `Dek habis — giliran ${activePlayer.name} dilewati.`,
        },
      },
    };
  }

  const drawnCard = drawnRes.drawn[0];
  const nextHand = [...hand, drawnCard];
  const topCard = drawnRes.discardPile[drawnRes.discardPile.length - 1] ?? null;
  const playableImmediately = canPlayCard(drawnCard, topCard, state.activeColor, 0, null);
  const seq = state.lastActionSeq + 1;

  if (playableImmediately) {
    return {
      state: {
        ...state,
        hands: { ...state.hands, [playerId]: nextHand },
        drawPile: drawnRes.drawPile,
        discardPile: drawnRes.discardPile,
        drawnCardId: drawnCard.id,
        unoArmedByPlayer: nextArmed,
        unoVulnerablePlayerId: null,
        lastActionSeq: seq,
        lastAction: {
          seq,
          type: 'draw',
          playerId,
          playerName: activePlayer.name,
          text: `${activePlayer.name} mengambil 1 kartu yang bisa dimainkan.`,
        },
      },
    };
  }

  const nextTurnIndex = advanceTurnIndex(state.currentTurnIndex, state.direction, playerCount, 1);
  return {
    state: {
      ...state,
      hands: { ...state.hands, [playerId]: nextHand },
      drawPile: drawnRes.drawPile,
      discardPile: drawnRes.discardPile,
      currentTurnIndex: nextTurnIndex,
      drawnCardId: null,
      unoArmedByPlayer: nextArmed,
      unoVulnerablePlayerId: null,
      lastActionSeq: seq,
      lastAction: {
        seq,
        type: 'draw',
        playerId,
        playerName: activePlayer.name,
        text: `${activePlayer.name} mengambil 1 kartu.`,
      },
    },
  };
}

export function passAfterDraw(
  state: UnoHostState,
  playerId: string,
): { state: UnoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Belum giliran Anda.' };
  }
  if (!state.drawnCardId) {
    return { state, error: 'Anda belum mengambil kartu pada giliran ini.' };
  }

  const nextTurnIndex = advanceTurnIndex(
    state.currentTurnIndex,
    state.direction,
    state.players.length,
    1,
  );
  const seq = state.lastActionSeq + 1;

  return {
    state: {
      ...state,
      currentTurnIndex: nextTurnIndex,
      drawnCardId: null,
      unoVulnerablePlayerId: null,
      lastActionSeq: seq,
      lastAction: {
        seq,
        type: 'pass',
        playerId,
        playerName: activePlayer.name,
        text: `${activePlayer.name} memilih menyimpan kartu & melewati giliran.`,
      },
    },
  };
}

export function callUno(
  state: UnoHostState,
  playerId: string,
): { state: UnoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) return { state, error: 'Pemain tidak ditemukan.' };

  const hand = state.hands[playerId] ?? [];
  const activePlayer = state.players[state.currentTurnIndex];
  const isMyTurn = activePlayer?.id === playerId;

  // Kasus 1: pemain sudah tinggal 1 kartu & sedang rentan tertangkap -> selamatkan diri
  if (hand.length === 1 && state.unoVulnerablePlayerId === playerId) {
    const seq = state.lastActionSeq + 1;
    return {
      state: {
        ...state,
        unoVulnerablePlayerId: null,
        lastActionSeq: seq,
        lastAction: {
          seq,
          type: 'call_uno',
          playerId,
          playerName: player.name,
          text: `${player.name} berteriak UNO!`,
        },
      },
    };
  }

  // Kasus 2: pemain memiliki 2 kartu di gilirannya -> siapkan (arm) teriakan UNO sebelum membuang kartu
  if (hand.length === 2 && isMyTurn) {
    if (state.unoArmedByPlayer[playerId]) {
      return { state };
    }
    const seq = state.lastActionSeq + 1;
    return {
      state: {
        ...state,
        unoArmedByPlayer: { ...state.unoArmedByPlayer, [playerId]: true },
        lastActionSeq: seq,
        lastAction: {
          seq,
          type: 'call_uno',
          playerId,
          playerName: player.name,
          text: `${player.name} berteriak UNO!`,
        },
      },
    };
  }

  return {
    state,
    error: 'UNO! hanya bisa ditekan saat kartu tersisa 2 (di giliran Anda) atau saat tinggal 1 kartu sebelum tertangkap.',
  };
}

export function catchUno(
  state: UnoHostState,
  catcherId: string,
  rng: () => number = Math.random,
): { state: UnoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }

  const targetId = state.unoVulnerablePlayerId;
  if (!targetId) {
    return { state, error: 'Tidak ada pemain yang lupa meneriakkan UNO.' };
  }
  if (targetId === catcherId) {
    return { state, error: 'Anda tidak bisa menangkap diri sendiri. Tekan UNO! untuk mengamankan kartu.' };
  }

  const catcher = state.players.find((p) => p.id === catcherId);
  const target = state.players.find((p) => p.id === targetId);
  if (!catcher || !target) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }

  const drawnRes = drawCardsReshuffling(state.drawPile, state.discardPile, 2, rng);
  const nextTargetHand = [...(state.hands[targetId] ?? []), ...drawnRes.drawn];
  const seq = state.lastActionSeq + 1;

  return {
    state: {
      ...state,
      hands: { ...state.hands, [targetId]: nextTargetHand },
      drawPile: drawnRes.drawPile,
      discardPile: drawnRes.discardPile,
      unoArmedByPlayer: { ...state.unoArmedByPlayer, [targetId]: false },
      unoVulnerablePlayerId: null,
      lastActionSeq: seq,
      lastAction: {
        seq,
        type: 'catch_uno',
        playerId: catcherId,
        playerName: catcher.name,
        text: `${catcher.name} menangkap ${target.name} yang lupa UNO! (${target.name} +2 kartu)`,
      },
    },
  };
}

export function sanitizeUnoState(
  state: UnoHostState,
  viewerId: string,
): UnoSanitizedState {
  const myHand = [...(state.hands[viewerId] ?? [])];
  const playableCardIds = getPlayableCardIds(state, viewerId);
  const topCard = state.discardPile[state.discardPile.length - 1] ?? null;
  const discardPreview = state.discardPile.slice(-4);

  const players: UnoPublicPlayer[] = state.players.map((p) => {
    const count = (state.hands[p.id] ?? []).length;
    const hasCalledUno =
      (count === 1 && state.unoVulnerablePlayerId !== p.id) ||
      (count === 2 && Boolean(state.unoArmedByPlayer[p.id]));
    return {
      ...p,
      cardCount: count,
      hasCalledUno,
    };
  });

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    myPlayerId: viewerId,
    myHand,
    playableCardIds,
    players,
    drawPileCount: state.drawPile.length,
    discardPreview,
    topCard,
    activeColor: state.activeColor,
    direction: state.direction,
    currentTurnIndex: state.currentTurnIndex,
    pendingDrawCount: state.pendingDrawCount,
    pendingDrawType: state.pendingDrawType,
    drawnCardId: state.drawnCardId,
    unoArmed: Boolean(state.unoArmedByPlayer[viewerId]),
    unoVulnerablePlayerId: state.unoVulnerablePlayerId,
    settings: state.settings,
    roundNumber: state.roundNumber,
    roundHistory: state.roundHistory,
    lastRoundSummary: state.lastRoundSummary,
    winnerId: state.winnerId,
    lastActionSeq: state.lastActionSeq,
    lastAction: state.lastAction,
  };
}
