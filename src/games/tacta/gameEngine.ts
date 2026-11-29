import { CARD_TEMPLATES, STARTER_CARD_TEMPLATE, getCardTemplate } from './cardTemplates';
import {
  computeBoardScores,
  computeSnapCandidates,
  computeVisibleDots,
  isPointInCardOBB,
  isShapeVisible,
} from './geometry';
import {
  TACTA_PLAYER_COLORS,
  type BoardCard,
  type DeckCard,
  type PlaceCardAction,
  type PlayerColor,
  type SnapCandidate,
  type TactaHostState,
  type TactaPlayer,
  type TactaPublicPlayer,
  type TactaSanitizedState,
} from './types';

export const MIN_TACTA_PLAYERS = 2;
export const MAX_TACTA_PLAYERS = 6;

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createPlayerDeck(playerId: string): DeckCard[] {
  const shuffled = shuffleArray(CARD_TEMPLATES);
  return shuffled.map((tpl, idx) => ({
    id: `${playerId}-c${idx + 1}-${tpl.id}`,
    templateId: tpl.id,
  }));
}

function pickNextAvailableColor(players: readonly TactaPlayer[]): PlayerColor | null {
  const used = new Set(players.map((p) => p.color));
  return TACTA_PLAYER_COLORS.find((color) => !used.has(color)) ?? null;
}

function appendLog(logs: readonly string[], entry: string): string[] {
  const next = [...logs, entry];
  return next.length > 30 ? next.slice(next.length - 30) : next;
}

export function createWaitingTactaState(
  roomCode: string,
  hostId: string,
  hostName: string,
  showLiveScore = false,
): TactaHostState {
  return {
    roomCode,
    phase: 'waiting',
    showLiveScore,
    players: [
      {
        id: hostId,
        name: hostName.trim() || 'Host',
        color: TACTA_PLAYER_COLORS[0],
        isHost: true,
        isBot: false,
        connected: true,
      },
    ],
    decks: {},
    boardCards: [],
    currentTurnIndex: 0,
    consecutivePasses: 0,
    turnNumber: 1,
    lastPlacedCardId: null,
    winnerIds: [],
    logs: [`Room ${roomCode} dibuat.`],
    lastActionSeq: 0,
    lastActionType: null,
  };
}

export function setShowLiveScore(
  state: TactaHostState,
  showLiveScore: boolean,
): TactaHostState {
  if (state.phase !== 'waiting') return state;
  return {
    ...state,
    showLiveScore,
  };
}

export function addTactaPlayer(
  state: TactaHostState,
  playerId: string,
  name: string,
  isBot = false,
): { state: TactaHostState; error?: string } {
  const cleanName = name.trim();
  if (!cleanName) {
    return { state, error: 'Nama pemain tidak boleh kosong.' };
  }

  const existingIndex = state.players.findIndex((p) => p.id === playerId);
  if (existingIndex !== -1) {
    const updated = state.players.map((p, idx) =>
      idx === existingIndex ? { ...p, name: cleanName, connected: true } : p,
    );
    return {
      state: {
        ...state,
        players: updated,
        logs: appendLog(state.logs, `${cleanName} terhubung kembali.`),
      },
    };
  }

  if (state.phase !== 'waiting') {
    return { state, error: 'Permainan sudah dimulai. Tidak bisa bergabung lagi.' };
  }
  if (state.players.length >= MAX_TACTA_PLAYERS) {
    return { state, error: `Room sudah penuh (maksimal ${MAX_TACTA_PLAYERS} pemain).` };
  }

  const color = pickNextAvailableColor(state.players);
  if (!color) {
    return { state, error: 'Tidak ada warna pemain tersisa.' };
  }

  const nextPlayer: TactaPlayer = {
    id: playerId,
    name: cleanName,
    color,
    isHost: false,
    isBot,
    connected: true,
  };

  return {
    state: {
      ...state,
      players: [...state.players, nextPlayer],
      logs: appendLog(state.logs, `${cleanName} bergabung ke room.`),
    },
  };
}

export function addTactaBot(state: TactaHostState): { state: TactaHostState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Bot hanya bisa ditambahkan di ruang tunggu.' };
  }
  const botIndex = state.players.filter((p) => p.isBot).length + 1;
  return addTactaPlayer(
    state,
    `bot-${Date.now()}-${botIndex}`,
    `Bot ${botIndex}`,
    true,
  );
}

export function removeTactaPlayer(
  state: TactaHostState,
  playerId: string,
): TactaHostState {
  const target = state.players.find((p) => p.id === playerId);
  if (!target || target.isHost) return state;

  if (state.phase === 'waiting') {
    return {
      ...state,
      players: state.players.filter((p) => p.id !== playerId),
      logs: appendLog(state.logs, `${target.name} keluar dari room.`),
    };
  }

  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p,
    ),
    logs: appendLog(state.logs, `${target.name} terputus.`),
  };
}

export function startTactaGame(state: TactaHostState): { state: TactaHostState; error?: string } {
  if (state.players.length < MIN_TACTA_PLAYERS) {
    return {
      state,
      error: `Minimal ${MIN_TACTA_PLAYERS} pemain dibutuhkan untuk memulai permainan.`,
    };
  }

  const decks: Record<string, DeckCard[]> = {};
  for (const player of state.players) {
    decks[player.id] = createPlayerDeck(player.id);
  }

  const starterCard: BoardCard = {
    id: 'starter-card',
    templateId: STARTER_CARD_TEMPLATE.id,
    ownerId: null,
    color: 'neutral',
    x: 0,
    y: 0,
    rotationDeg: 0,
    flipped: false,
    zIndex: 0,
  };

  return {
    state: {
      ...state,
      phase: 'playing',
      decks,
      boardCards: [starterCard],
      currentTurnIndex: 0,
      consecutivePasses: 0,
      turnNumber: 1,
      lastPlacedCardId: starterCard.id,
      winnerIds: [],
      logs: appendLog(
        state.logs,
        `Permainan dimulai! Giliran ${state.players[0].name}.`,
      ),
      lastActionSeq: state.lastActionSeq + 1,
      lastActionType: null,
    },
  };
}

export function hasAnyLegalMoveForCard(
  card: DeckCard | null,
  boardCards: readonly BoardCard[],
): boolean {
  if (!card) return false;
  const playedTemplate = getCardTemplate(card.templateId);
  for (const boardCard of boardCards) {
    const boardTemplate = getCardTemplate(boardCard.templateId);
    for (const shape of boardTemplate.shapes) {
      const candidates = computeSnapCandidates(playedTemplate, boardCard, shape.id, boardCards);
      if (candidates.length > 0) return true;
    }
  }
  return false;
}

export function hasAnyLegalMove(
  hand: readonly DeckCard[] | undefined,
  boardCards: readonly BoardCard[],
): boolean {
  if (!hand || hand.length === 0) return false;
  return hand.some((card) => hasAnyLegalMoveForCard(card, boardCards));
}

function findNextActivePlayerIndex(
  players: readonly TactaPlayer[],
  decks: Record<string, DeckCard[]>,
  fromIndex: number,
): number | null {
  const count = players.length;
  for (let offset = 1; offset <= count; offset++) {
    const idx = (fromIndex + offset) % count;
    const p = players[idx];
    if ((decks[p.id]?.length ?? 0) > 0) {
      return idx;
    }
  }
  return null;
}

function finalizeGame(state: TactaHostState, reasonLog: string): TactaHostState {
  const playerIds = state.players.map((p) => p.id);
  const scores = computeBoardScores(state.boardCards, playerIds);

  let bestScore = -1;
  for (const id of playerIds) {
    const s = scores[id].score;
    if (s > bestScore) bestScore = s;
  }
  const winnerIds = playerIds.filter((id) => scores[id].score === bestScore);
  const winnerNames = winnerIds
    .map((id) => state.players.find((p) => p.id === id)?.name ?? id)
    .join(', ');

  return {
    ...state,
    phase: 'finished',
    winnerIds,
    logs: appendLog(
      state.logs,
      `${reasonLog} Pemenang: ${winnerNames} (${bestScore} titik).`,
    ),
  };
}

export function applyPlaceCard(
  state: TactaHostState,
  playerId: string,
  action: PlaceCardAction,
): { state: TactaHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const deck = state.decks[playerId] ?? [];
  const chosenCard = deck.find((c) => c.id === action.cardId) ?? null;

  if (!chosenCard) {
    return { state, error: 'Kartu tidak tersedia di tangan Anda.' };
  }
  const nextDeck = deck.filter((c) => c.id !== chosenCard.id);

  const targetBoardCard = state.boardCards.find((c) => c.id === action.targetCardId);
  if (!targetBoardCard) {
    return { state, error: 'Kartu target di papan tidak ditemukan.' };
  }

  const targetTemplate = getCardTemplate(targetBoardCard.templateId);
  const targetShape = targetTemplate.shapes.find((s) => s.id === action.targetShapeId);
  if (!targetShape) {
    return { state, error: 'Bentuk target tidak valid.' };
  }

  if (!isShapeVisible(targetBoardCard, targetShape, state.boardCards)) {
    return { state, error: 'Bentuk target sudah tertutup oleh kartu lain.' };
  }

  const playedTemplate = getCardTemplate(chosenCard.templateId);
  const candidates = computeSnapCandidates(
    playedTemplate,
    targetBoardCard,
    action.targetShapeId,
    state.boardCards,
  );

  if (candidates.length === 0) {
    return { state, error: 'Tidak ada penempatan legal pada bentuk target ini.' };
  }

  const candidate = candidates[action.candidateIndex];
  if (!candidate) {
    return { state, error: 'Indeks opsi rotasi/flip tidak valid.' };
  }

  const maxZ = state.boardCards.reduce((max, c) => (c.zIndex > max ? c.zIndex : max), 0);
  const placedCard: BoardCard = {
    id: chosenCard.id,
    templateId: chosenCard.templateId,
    ownerId: activePlayer.id,
    color: activePlayer.color,
    x: candidate.x,
    y: candidate.y,
    rotationDeg: candidate.rotationDeg,
    flipped: candidate.flipped,
    zIndex: maxZ + 1,
  };

  const nextDecks = {
    ...state.decks,
    [playerId]: nextDeck,
  };
  const nextBoard = [...state.boardCards, placedCard];
  const nextSeq = state.lastActionSeq + 1;

  const baseState: TactaHostState = {
    ...state,
    decks: nextDecks,
    boardCards: nextBoard,
    consecutivePasses: 0,
    lastPlacedCardId: placedCard.id,
    lastActionSeq: nextSeq,
    lastActionType: 'place',
    logs: appendLog(
      state.logs,
      `${activePlayer.name} memasang ${playedTemplate.name} (+${playedTemplate.dots.length} titik).`,
    ),
  };

  const nextPlayerIndex = findNextActivePlayerIndex(
    baseState.players,
    nextDecks,
    state.currentTurnIndex,
  );
  if (nextPlayerIndex === null) {
    return {
      state: finalizeGame(baseState, 'Semua kartu telah dimainkan.'),
    };
  }

  return {
    state: {
      ...baseState,
      currentTurnIndex: nextPlayerIndex,
      turnNumber: state.turnNumber + 1,
    },
  };
}

export function applyPassTurn(
  state: TactaHostState,
  playerId: string,
): { state: TactaHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  if (hasAnyLegalMove(state.decks[playerId], state.boardCards)) {
    return { state, error: 'Masih ada langkah legal yang bisa dimainkan.' };
  }

  const nextPasses = state.consecutivePasses + 1;
  const remainingPlayers = state.players.filter(
    (p) => (state.decks[p.id]?.length ?? 0) > 0,
  ).length;

  const baseState: TactaHostState = {
    ...state,
    consecutivePasses: nextPasses,
    lastActionSeq: state.lastActionSeq + 1,
    lastActionType: 'pass',
    logs: appendLog(state.logs, `${activePlayer.name} melewati giliran.`),
  };

  if (nextPasses >= remainingPlayers) {
    return {
      state: finalizeGame(baseState, 'Semua pemain melewati giliran.'),
    };
  }

  const nextPlayerIndex = findNextActivePlayerIndex(
    baseState.players,
    baseState.decks,
    state.currentTurnIndex,
  );
  if (nextPlayerIndex === null) {
    return {
      state: finalizeGame(baseState, 'Permainan selesai.'),
    };
  }

  return {
    state: {
      ...baseState,
      currentTurnIndex: nextPlayerIndex,
      turnNumber: state.turnNumber + 1,
    },
  };
}

export function sanitizeTactaState(
  state: TactaHostState,
  viewerId: string,
): TactaSanitizedState {
  const exposeScores = state.showLiveScore || state.phase === 'finished';
  const playerIds = state.players.map((p) => p.id);
  const scores = exposeScores
    ? computeBoardScores(state.boardCards, playerIds)
    : null;
  const visibleDots = exposeScores ? computeVisibleDots(state.boardCards) : null;

  const publicPlayers: TactaPublicPlayer[] = state.players.map((p) => ({
    ...p,
    remainingCards: state.decks[p.id]?.length ?? 0,
    score: scores ? (scores[p.id]?.score ?? 0) : null,
  }));

  const myHand = [...(state.decks[viewerId] ?? [])];
  const isViewerTurn =
    state.phase === 'playing' &&
    state.players[state.currentTurnIndex]?.id === viewerId;

  const canPass =
    isViewerTurn && !hasAnyLegalMove(myHand, state.boardCards);

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    showLiveScore: state.showLiveScore,
    players: publicPlayers,
    boardCards: state.boardCards,
    currentTurnIndex: state.currentTurnIndex,
    consecutivePasses: state.consecutivePasses,
    turnNumber: state.turnNumber,
    lastPlacedCardId: state.lastPlacedCardId,
    winnerIds: state.winnerIds,
    logs: state.logs,
    lastActionSeq: state.lastActionSeq,
    lastActionType: state.lastActionType,
    myHand,
    myDeckCount: myHand.length,
    scores,
    visibleDots,
    canPass,
  };
}

export type BotMoveDecision =
  | { type: 'PLACE_CARD'; action: PlaceCardAction }
  | { type: 'PASS_TURN' };

/**
 * AI Bot sederhana: mencari kandidat snap legal yang memaksimalkan selisih titik terlihatnya
 * dibanding skor tertinggi lawan saat itu.
 */
export function chooseBotMove(state: TactaHostState, botId: string): BotMoveDecision {
  const deck = state.decks[botId] ?? [];
  if (deck.length === 0) {
    return { type: 'PASS_TURN' };
  }

  const currentVisibleDots = computeVisibleDots(state.boardCards);
  const baseScores: Record<string, number> = {};
  for (const p of state.players) {
    baseScores[p.id] = 0;
  }
  for (const dot of currentVisibleDots) {
    baseScores[dot.ownerId] = (baseScores[dot.ownerId] ?? 0) + 1;
  }

  // Sampel hingga 6 kartu tersebar merata agar evaluasi bot tetap cepat
  const sampleIndices = new Set<number>();
  if (deck.length <= 6) {
    for (let i = 0; i < deck.length; i++) sampleIndices.add(i);
  } else {
    for (let k = 0; k < 6; k++) {
      sampleIndices.add(Math.floor((k * (deck.length - 1)) / 5));
    }
  }
  const primaryCards = deck.filter((_, idx) => sampleIndices.has(idx));
  const fallbackCards = deck.filter((_, idx) => !sampleIndices.has(idx));

  const evaluateCards = (cards: readonly DeckCard[]): PlaceCardAction | null => {
    let bestScore = -Infinity;
    let bestAction: PlaceCardAction | null = null;

    for (const card of cards) {
      const playedTemplate = getCardTemplate(card.templateId);
      const botGain = playedTemplate.dots.length;

      for (const boardCard of state.boardCards) {
        const boardTemplate = getCardTemplate(boardCard.templateId);
        for (const shape of boardTemplate.shapes) {
          const candidates: SnapCandidate[] = computeSnapCandidates(
            playedTemplate,
            boardCard,
            shape.id,
            state.boardCards,
          );
          for (let idx = 0; idx < candidates.length; idx++) {
            const candidate = candidates[idx];
            const projected: Record<string, number> = { ...baseScores };
            projected[botId] = (projected[botId] ?? 0) + botGain;

            for (const dot of currentVisibleDots) {
              if (isPointInCardOBB({ x: dot.x, y: dot.y }, candidate, 0.01)) {
                projected[dot.ownerId] = Math.max(0, (projected[dot.ownerId] ?? 0) - 1);
              }
            }

            const myProjected = projected[botId] ?? 0;
            let maxOpponent = 0;
            let sumOpponent = 0;
            for (const p of state.players) {
              if (p.id === botId) continue;
              const s = projected[p.id] ?? 0;
              if (s > maxOpponent) maxOpponent = s;
              sumOpponent += s;
            }

            const heuristic =
              (myProjected - maxOpponent) * 10 +
              (myProjected - sumOpponent) +
              Math.random() * 0.25;

            if (heuristic > bestScore) {
              bestScore = heuristic;
              bestAction = {
                cardId: card.id,
                targetCardId: boardCard.id,
                targetShapeId: shape.id,
                candidateIndex: idx,
              };
            }
          }
        }
      }
    }

    return bestAction;
  };

  const bestAction = evaluateCards(primaryCards) ?? evaluateCards(fallbackCards);
  if (!bestAction) {
    return { type: 'PASS_TURN' };
  }
  return { type: 'PLACE_CARD', action: bestAction };
}
