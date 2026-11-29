import {
  STARTER_CARD_TEMPLATE,
  getCardTemplate,
  getTemplatesForSuitCount,
} from './cardTemplates';
import {
  computeBoardScores,
  computeSnapCandidates,
  computeVisibleDots,
  findFreeAreaPosition,
  isPointInCardOBB,
  isShapeVisible,
  normalizeAngleDeg,
  validateFreeAreaPlacement,
  type PlacementValidationOptions,
} from './geometry';
import {
  TACTA_PLAYER_COLORS,
  type BoardCard,
  type DeckCard,
  type PlaceCardAction,
  type PlaceFreeAreaAction,
  type PlayerColor,
  type SnapCandidate,
  type TactaHostState,
  type TactaPlayStyle,
  type TactaPlayer,
  type TactaPublicPlayer,
  type TactaSanitizedState,
  type TactaSuitCount,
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

function createPlayerDeck(playerId: string, suitCount: TactaSuitCount): DeckCard[] {
  const templates = getTemplatesForSuitCount(suitCount);
  const shuffled = shuffleArray(templates);
  return shuffled.map((tpl, idx) => ({
    id: `${playerId}-c${idx + 1}-${tpl.id}`,
    templateId: tpl.id,
  }));
}

/**
 * Tumpukan kartu pemain bersifat tertutup dan hanya 2 kartu terluar (Atas & Bawah) yang boleh dipilih.
 */
export function getPlayableOuterCards(deck: readonly DeckCard[]): DeckCard[] {
  if (deck.length === 0) return [];
  if (deck.length === 1) return [deck[0]];
  return [deck[0], deck[deck.length - 1]];
}

/**
 * Penentu pemain pertama resmi Tacta:
 * pemain dengan nilai titik (value) terkecil di salah satu dari 2 kartu terluarnya jalan dulu;
 * jika seri, bandingkan jumlah gabungan kedua kartu terluarnya yang paling kecil.
 */
export function determineFirstPlayerIndex(
  players: readonly TactaPlayer[],
  decks: Record<string, DeckCard[]>,
): { index: number; minValue: number; sumValue: number } {
  let bestIdx = 0;
  let bestMin = Infinity;
  let bestSum = Infinity;

  for (let i = 0; i < players.length; i++) {
    const outer = getPlayableOuterCards(decks[players[i].id] ?? []);
    if (outer.length === 0) continue;
    const values = outer.map((c) => getCardTemplate(c.templateId).value);
    const minVal = Math.min(...values);
    const sumVal = values.reduce((a, b) => a + b, 0);

    if (minVal < bestMin || (minVal === bestMin && sumVal < bestSum)) {
      bestIdx = i;
      bestMin = minVal;
      bestSum = sumVal;
    }
  }

  return {
    index: bestIdx,
    minValue: bestMin === Infinity ? 0 : bestMin,
    sumValue: bestSum === Infinity ? 0 : bestSum,
  };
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
    playStyle: 'standard',
    suitCount: 3,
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
    turnNumber: 1,
    lastPlacedCardId: null,
    firstFinisherId: null,
    winnerIds: [],
    wonByTieBreaker: false,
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

export function setPlayStyle(
  state: TactaHostState,
  playStyle: TactaPlayStyle,
): TactaHostState {
  if (state.phase !== 'waiting') return state;
  return {
    ...state,
    playStyle,
  };
}

export function setSuitCount(
  state: TactaHostState,
  suitCount: TactaSuitCount,
): TactaHostState {
  if (state.phase !== 'waiting') return state;
  return {
    ...state,
    suitCount,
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

  const suitCount: TactaSuitCount = state.suitCount ?? 3;
  const playStyle: TactaPlayStyle = state.playStyle ?? 'standard';
  const decks: Record<string, DeckCard[]> = {};
  for (const player of state.players) {
    decks[player.id] = createPlayerDeck(player.id, suitCount);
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

  const first = determineFirstPlayerIndex(state.players, decks);
  const firstPlayer = state.players[first.index];
  const startLog =
    playStyle === 'free_play'
      ? `Mode Bebas dimulai (${suitCount * 6} kartu/pemain)! Siap-siap adu cepat.`
      : `Permainan dimulai! ${firstPlayer.name} jalan duluan (kartu terluar nilai ${first.minValue}).`;

  return {
    state: {
      ...state,
      phase: 'playing',
      suitCount,
      playStyle,
      decks,
      boardCards: [starterCard],
      currentTurnIndex: first.index,
      turnNumber: 1,
      lastPlacedCardId: starterCard.id,
      firstFinisherId: null,
      winnerIds: [],
      wonByTieBreaker: false,
      logs: appendLog(state.logs, startLog),
      lastActionSeq: state.lastActionSeq + 1,
      lastActionType: null,
    },
  };
}

export function hasAnyLegalMoveForCard(
  card: DeckCard | null,
  boardCards: readonly BoardCard[],
  options: PlacementValidationOptions = {},
): boolean {
  if (!card) return false;
  const playedTemplate = getCardTemplate(card.templateId);
  for (const boardCard of boardCards) {
    if (options.forbidOwnerId && boardCard.ownerId === options.forbidOwnerId) {
      continue;
    }
    const boardTemplate = getCardTemplate(boardCard.templateId);
    for (const shape of boardTemplate.shapes) {
      const candidates = computeSnapCandidates(
        playedTemplate,
        boardCard,
        shape.id,
        boardCards,
        options,
      );
      if (candidates.length > 0) return true;
    }
  }
  return false;
}

export function hasAnyLegalMoveForOuterCards(
  deck: readonly DeckCard[] | undefined,
  boardCards: readonly BoardCard[],
  options: PlacementValidationOptions = {},
): boolean {
  const outer = getPlayableOuterCards(deck ?? []);
  if (outer.length === 0) return false;
  return outer.some((card) => hasAnyLegalMoveForCard(card, boardCards, options));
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

  const topIds = playerIds.filter((id) => scores[id].score === bestScore);
  let winnerIds = topIds;
  let wonByTieBreaker = false;

  if (
    topIds.length > 1 &&
    state.firstFinisherId &&
    topIds.includes(state.firstFinisherId)
  ) {
    winnerIds = [state.firstFinisherId];
    wonByTieBreaker = true;
  }

  const winnerNames = winnerIds
    .map((id) => state.players.find((p) => p.id === id)?.name ?? id)
    .join(', ');
  const tieNote = wonByTieBreaker ? ' (unggul tie-breaker habis kartu duluan)' : '';

  return {
    ...state,
    phase: 'finished',
    winnerIds,
    wonByTieBreaker,
    logs: appendLog(
      state.logs,
      `${reasonLog} Pemenang: ${winnerNames} (${bestScore} titik)${tieNote}.`,
    ),
  };
}

function validateTurnAndOuterCard(
  state: TactaHostState,
  playerId: string,
  cardId: string,
): { player: TactaPlayer; deck: DeckCard[]; card: DeckCard; error?: string } | { error: string } {
  if (state.phase !== 'playing') {
    return { error: 'Permainan belum aktif.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { error: 'Pemain tidak ditemukan di room.' };
  }

  if (state.playStyle !== 'free_play') {
    const activePlayer = state.players[state.currentTurnIndex];
    if (!activePlayer || activePlayer.id !== playerId) {
      return { error: 'Bukan giliran Anda.' };
    }
  }

  const deck = state.decks[playerId] ?? [];
  if (deck.length === 0) {
    return { error: 'Seluruh kartu Anda sudah habis.' };
  }

  const outerCards = getPlayableOuterCards(deck);
  const chosenCard = outerCards.find((c) => c.id === cardId) ?? null;
  if (!chosenCard) {
    return {
      error: 'Hanya kartu terluar (Atas atau Bawah tumpukan) yang boleh dimainkan.',
    };
  }

  return { player, deck, card: chosenCard };
}

function finishAfterPlacement(
  baseState: TactaHostState,
  placedPlayerId: string,
  remainingCount: number,
  placedTurnIndex: number,
): TactaHostState {
  if (baseState.playStyle === 'free_play' && remainingCount === 0) {
    const finisher = baseState.players.find((p) => p.id === placedPlayerId);
    return finalizeGame(
      baseState,
      `${finisher?.name ?? 'Pemain'} menghabiskan seluruh kartunya!`,
    );
  }

  const nextPlayerIndex = findNextActivePlayerIndex(
    baseState.players,
    baseState.decks,
    placedTurnIndex,
  );
  if (nextPlayerIndex === null) {
    return finalizeGame(baseState, 'Semua pemain telah menghabiskan kartunya.');
  }

  return {
    ...baseState,
    currentTurnIndex: nextPlayerIndex,
    turnNumber: baseState.turnNumber + 1,
  };
}

export function applyPlaceCard(
  state: TactaHostState,
  playerId: string,
  action: PlaceCardAction,
): { state: TactaHostState; error?: string } {
  const checked = validateTurnAndOuterCard(state, playerId, action.cardId);
  if ('error' in checked && checked.error) {
    return { state, error: checked.error };
  }
  const { player: activePlayer, deck, card: chosenCard } = checked as {
    player: TactaPlayer;
    deck: DeckCard[];
    card: DeckCard;
  };

  const targetBoardCard = state.boardCards.find((c) => c.id === action.targetCardId);
  if (!targetBoardCard) {
    return { state, error: 'Kartu target di papan tidak ditemukan.' };
  }

  const snapOptions: PlacementValidationOptions =
    state.playStyle === 'free_play' ? { forbidOwnerId: playerId } : {};

  if (snapOptions.forbidOwnerId && targetBoardCard.ownerId === snapOptions.forbidOwnerId) {
    return { state, error: 'Mode Bebas melarang menutup kartu warna sendiri.' };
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
    snapOptions,
  );

  if (candidates.length === 0) {
    return { state, error: 'Tidak ada penempatan legal pada bentuk target ini.' };
  }

  const candidate = candidates[action.candidateIndex];
  if (!candidate) {
    return { state, error: 'Indeks opsi rotasi/flip tidak valid.' };
  }

  const nextDeck = deck.filter((c) => c.id !== chosenCard.id);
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
  const firstFinisherId =
    state.firstFinisherId ?? (nextDeck.length === 0 ? playerId : null);

  const baseState: TactaHostState = {
    ...state,
    decks: nextDecks,
    boardCards: [...state.boardCards, placedCard],
    lastPlacedCardId: placedCard.id,
    firstFinisherId,
    lastActionSeq: state.lastActionSeq + 1,
    lastActionType: 'place',
    logs: appendLog(
      state.logs,
      `${activePlayer.name} memasang ${playedTemplate.name} (+${playedTemplate.value} titik).`,
    ),
  };

  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  return {
    state: finishAfterPlacement(baseState, playerId, nextDeck.length, playerIndex),
  };
}

/**
 * Penempatan "Area Kosong" ketika kedua kartu terluar tidak memiliki langkah snap legal:
 * kartu diletakkan di ruang kosong dalam batas meja tanpa menyentuh kartu lain.
 */
export function applyPlaceFreeArea(
  state: TactaHostState,
  playerId: string,
  action: PlaceFreeAreaAction,
): { state: TactaHostState; error?: string } {
  const checked = validateTurnAndOuterCard(state, playerId, action.cardId);
  if ('error' in checked && checked.error) {
    return { state, error: checked.error };
  }
  const { player: activePlayer, deck, card: chosenCard } = checked as {
    player: TactaPlayer;
    deck: DeckCard[];
    card: DeckCard;
  };

  const snapOptions: PlacementValidationOptions =
    state.playStyle === 'free_play' ? { forbidOwnerId: playerId } : {};

  if (hasAnyLegalMoveForOuterCards(deck, state.boardCards, snapOptions)) {
    return {
      state,
      error: 'Masih ada langkah snap legal; mode Area Kosong hanya aktif saat buntu.',
    };
  }

  const normRot = normalizeAngleDeg(Math.round(action.rotationDeg / 45) * 45);
  const freeCheck = validateFreeAreaPlacement(
    {
      x: action.x,
      y: action.y,
      rotationDeg: normRot,
      flipped: action.flipped,
    },
    state.boardCards,
  );
  if (!freeCheck.valid) {
    return { state, error: freeCheck.reason ?? 'Posisi area kosong tidak valid.' };
  }

  const playedTemplate = getCardTemplate(chosenCard.templateId);
  const nextDeck = deck.filter((c) => c.id !== chosenCard.id);
  const maxZ = state.boardCards.reduce((max, c) => (c.zIndex > max ? c.zIndex : max), 0);
  const placedCard: BoardCard = {
    id: chosenCard.id,
    templateId: chosenCard.templateId,
    ownerId: activePlayer.id,
    color: activePlayer.color,
    x: Math.round(action.x * 100) / 100,
    y: Math.round(action.y * 100) / 100,
    rotationDeg: normRot,
    flipped: action.flipped,
    zIndex: maxZ + 1,
  };

  const nextDecks = {
    ...state.decks,
    [playerId]: nextDeck,
  };
  const firstFinisherId =
    state.firstFinisherId ?? (nextDeck.length === 0 ? playerId : null);

  const baseState: TactaHostState = {
    ...state,
    decks: nextDecks,
    boardCards: [...state.boardCards, placedCard],
    lastPlacedCardId: placedCard.id,
    firstFinisherId,
    lastActionSeq: state.lastActionSeq + 1,
    lastActionType: 'place_free',
    logs: appendLog(
      state.logs,
      `${activePlayer.name} menaruh ${playedTemplate.name} di area kosong (+${playedTemplate.value} titik).`,
    ),
  };

  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  return {
    state: finishAfterPlacement(baseState, playerId, nextDeck.length, playerIndex),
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

  const viewerDeck = state.decks[viewerId] ?? [];
  const myHand = getPlayableOuterCards(viewerDeck);
  const playStyle = state.playStyle ?? 'standard';
  const canAct =
    state.phase === 'playing' &&
    viewerDeck.length > 0 &&
    (playStyle === 'free_play' ||
      state.players[state.currentTurnIndex]?.id === viewerId);

  const snapOptions: PlacementValidationOptions =
    playStyle === 'free_play' ? { forbidOwnerId: viewerId } : {};

  const mustPlaceFreeArea =
    canAct && !hasAnyLegalMoveForOuterCards(viewerDeck, state.boardCards, snapOptions);

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    showLiveScore: state.showLiveScore,
    playStyle,
    suitCount: state.suitCount ?? 3,
    players: publicPlayers,
    boardCards: state.boardCards,
    currentTurnIndex: state.currentTurnIndex,
    turnNumber: state.turnNumber,
    lastPlacedCardId: state.lastPlacedCardId,
    firstFinisherId: state.firstFinisherId ?? null,
    winnerIds: state.winnerIds,
    wonByTieBreaker: state.wonByTieBreaker ?? false,
    logs: state.logs,
    lastActionSeq: state.lastActionSeq,
    lastActionType: state.lastActionType,
    myHand,
    myDeckCount: viewerDeck.length,
    scores,
    visibleDots,
    mustPlaceFreeArea,
  };
}

export type BotMoveDecision =
  | { type: 'PLACE_CARD'; action: PlaceCardAction }
  | { type: 'PLACE_FREE_AREA'; action: PlaceFreeAreaAction };

/**
 * AI Bot Tacta: hanya mengevaluasi 2 kartu terluar (Atas & Bawah).
 * Memaksimalkan selisih titik terlihat vs skor lawan tertinggi; bila buntu, memilih area kosong.
 */
export function chooseBotMove(state: TactaHostState, botId: string): BotMoveDecision {
  const deck = state.decks[botId] ?? [];
  const outer = getPlayableOuterCards(deck);
  if (outer.length === 0) {
    return {
      type: 'PLACE_FREE_AREA',
      action: { cardId: '', x: 0, y: 0, rotationDeg: 0, flipped: false },
    };
  }

  const snapOptions: PlacementValidationOptions =
    state.playStyle === 'free_play' ? { forbidOwnerId: botId } : {};

  const currentVisibleDots = computeVisibleDots(state.boardCards);
  const baseScores: Record<string, number> = {};
  for (const p of state.players) {
    baseScores[p.id] = 0;
  }
  for (const dot of currentVisibleDots) {
    baseScores[dot.ownerId] = (baseScores[dot.ownerId] ?? 0) + 1;
  }

  let bestScore = -Infinity;
  let bestAction: PlaceCardAction | null = null;

  for (const card of outer) {
    const playedTemplate = getCardTemplate(card.templateId);
    const botGain = playedTemplate.value;

    for (const boardCard of state.boardCards) {
      if (snapOptions.forbidOwnerId && boardCard.ownerId === snapOptions.forbidOwnerId) {
        continue;
      }
      const boardTemplate = getCardTemplate(boardCard.templateId);
      for (const shape of boardTemplate.shapes) {
        const candidates: SnapCandidate[] = computeSnapCandidates(
          playedTemplate,
          boardCard,
          shape.id,
          state.boardCards,
          snapOptions,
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

  if (bestAction) {
    return { type: 'PLACE_CARD', action: bestAction };
  }

  // Buntu: pilih kartu terluar dengan nilai tertinggi untuk ditaruh di area kosong
  const sortedOuter = [...outer].sort(
    (a, b) => getCardTemplate(b.templateId).value - getCardTemplate(a.templateId).value,
  );
  const freePos = findFreeAreaPosition(state.boardCards) ?? {
    x: 0,
    y: 0,
    rotationDeg: 0,
    flipped: false,
  };
  return {
    type: 'PLACE_FREE_AREA',
    action: {
      cardId: sortedOuter[0].id,
      x: freePos.x,
      y: freePos.y,
      rotationDeg: freePos.rotationDeg,
      flipped: freePos.flipped,
    },
  };
}
