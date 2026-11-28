import {
  GW_THEME_META,
  evaluateThemeQuestion,
  getThemeItemMap,
  getThemeItems,
} from './themes';
import type {
  GWHistoryEntry,
  GWHostState,
  GWPlayer,
  GWPublicPlayer,
  GWSanitizedState,
  GWTheme,
} from './types';

const MAX_HISTORY = 30;

function appendHistory(
  history: readonly GWHistoryEntry[],
  entry: GWHistoryEntry,
): GWHistoryEntry[] {
  const next = [...history, entry];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export function createInitialGWHostState(
  roomCode: string,
  hostPlayer: { id: string; name: string },
  vsBot: boolean,
  theme: GWTheme = 'people',
): GWHostState {
  const players: GWPlayer[] = [
    {
      id: hostPlayer.id,
      name: hostPlayer.name.trim().slice(0, 20) || 'Pemain 1',
      boardColor: 'blue',
      isHost: true,
      connected: true,
    },
  ];

  if (vsBot) {
    players.push({
      id: 'gw-bot',
      name: 'Bot AI',
      boardColor: 'red',
      isHost: false,
      isBot: true,
      connected: true,
    });
  }

  return {
    roomCode,
    theme,
    phase: 'waiting',
    vsBot,
    players,
    secretCharacters: {},
    flippedByPlayer: {},
    botCandidates: getThemeItems(theme).map((c) => c.id),
    usedPresetQuestionIds: [],
    askedPresetIdsByPlayer: {},
    currentTurnIndex: 0,
    turnNumber: 1,
    turnStage: 'asking',
    activeQuestion: null,
    history: [],
    winnerPlayerId: null,
    winReason: null,
  };
}

export function setGWTheme(state: GWHostState, theme: GWTheme): GWHostState {
  if (state.phase !== 'waiting') return state;
  return {
    ...state,
    theme,
    botCandidates: getThemeItems(theme).map((c) => c.id),
  };
}

export function joinGWPlayer(
  state: GWHostState,
  playerId: string,
  rawName: string,
): { state: GWHostState; error?: string } {
  const name = rawName.trim().slice(0, 20);
  if (!name) {
    return { state, error: 'Nama pemain tidak boleh kosong.' };
  }

  const existingIndex = state.players.findIndex((p) => p.id === playerId);
  if (existingIndex !== -1) {
    const players = state.players.map((p, idx) =>
      idx === existingIndex ? { ...p, connected: true } : p,
    );
    return { state: { ...state, players } };
  }

  if (state.phase !== 'waiting') {
    return { state, error: 'Permainan sudah berlangsung.' };
  }

  if (state.players.length >= 2) {
    return { state, error: 'Room Tebak Siapa penuh (maksimal 2 pemain).' };
  }

  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return { state, error: 'Nama tersebut sudah dipakai di room ini.' };
  }

  const newPlayer: GWPlayer = {
    id: playerId,
    name,
    boardColor: 'red',
    isHost: false,
    connected: true,
  };

  return {
    state: {
      ...state,
      players: [...state.players, newPlayer],
    },
  };
}

export function markGWPlayerDisconnected(
  state: GWHostState,
  playerId: string,
): GWHostState {
  const target = state.players.find((p) => p.id === playerId);
  if (!target) return state;

  if (state.phase === 'waiting' && !target.isHost) {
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

export function startGWGame(
  state: GWHostState,
  rng: () => number = Math.random,
): { state: GWHostState; error?: string } {
  if (state.players.length !== 2) {
    return { state, error: 'Guess What membutuhkan tepat 2 pemain.' };
  }

  const theme: GWTheme = state.theme ?? 'people';
  const ids = getThemeItems(theme).map((c) => c.id);
  const secretCharacters: Record<string, string> = {};
  const flippedByPlayer: Record<string, string[]> = {};

  for (const player of state.players) {
    flippedByPlayer[player.id] = [];
    if (player.isBot) {
      const botIdx = Math.floor(rng() * ids.length);
      secretCharacters[player.id] = ids[botIdx];
    }
  }

  return {
    state: {
      ...state,
      theme,
      phase: 'selecting',
      secretCharacters,
      flippedByPlayer,
      botCandidates: [...ids],
      usedPresetQuestionIds: [],
      askedPresetIdsByPlayer: {},
      currentTurnIndex: 0,
      turnNumber: 1,
      turnStage: 'asking',
      activeQuestion: null,
      history: [],
      winnerPlayerId: null,
      winReason: null,
    },
  };
}

export function selectGWSecretCharacter(
  state: GWHostState,
  playerId: string,
  characterId: string,
): { state: GWHostState; error?: string } {
  if (state.phase !== 'selecting') {
    return { state, error: 'Fase pemilihan kartu rahasia sudah selesai.' };
  }
  if (!state.players.some((p) => p.id === playerId)) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }
  const theme: GWTheme = state.theme ?? 'people';
  if (!getThemeItemMap(theme).has(characterId)) {
    return { state, error: `Pilihan ${GW_THEME_META[theme].noun} tidak valid.` };
  }

  const nextSecrets = {
    ...state.secretCharacters,
    [playerId]: characterId,
  };

  const allSelected = state.players.every((p) => Boolean(nextSecrets[p.id]));

  return {
    state: {
      ...state,
      phase: allSelected ? 'playing' : 'selecting',
      secretCharacters: nextSecrets,
      currentTurnIndex: 0,
      turnNumber: 1,
      turnStage: 'asking',
    },
  };
}

export function askGWQuestion(
  state: GWHostState,
  playerId: string,
  rawText: string,
  presetId?: string,
): { state: GWHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum dimulai.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }
  if (state.turnStage !== 'asking') {
    return { state, error: 'Anda tidak berada pada tahap bertanya.' };
  }

  const text = rawText.trim().slice(0, 120);
  if (!text) {
    return { state, error: 'Pertanyaan tidak boleh kosong.' };
  }

  const usedPresetQuestionIds =
    presetId && !state.usedPresetQuestionIds.includes(presetId)
      ? [...state.usedPresetQuestionIds, presetId]
      : state.usedPresetQuestionIds;

  const prevPlayerAsked = state.askedPresetIdsByPlayer?.[playerId] ?? [];
  const nextPlayerAsked =
    presetId && !prevPlayerAsked.includes(presetId)
      ? [...prevPlayerAsked, presetId]
      : prevPlayerAsked;

  return {
    state: {
      ...state,
      turnStage: 'answering',
      usedPresetQuestionIds,
      askedPresetIdsByPlayer: {
        ...(state.askedPresetIdsByPlayer ?? {}),
        [playerId]: nextPlayerAsked,
      },
      activeQuestion: {
        askedByPlayerId: playerId,
        text,
        presetId,
        answer: null,
      },
    },
  };
}

export function answerGWQuestion(
  state: GWHostState,
  playerId: string,
  answer: 'yes' | 'no',
): { state: GWHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }
  if (state.turnStage !== 'answering' || !state.activeQuestion) {
    return { state, error: 'Tidak ada pertanyaan yang perlu dijawab.' };
  }
  const asker = state.players[state.currentTurnIndex];
  const defender = state.players[(state.currentTurnIndex + 1) % 2];
  if (!defender || defender.id !== playerId) {
    return { state, error: 'Bukan giliran Anda untuk menjawab.' };
  }

  const nextQuestion = { ...state.activeQuestion, answer };
  const nextHistory = appendHistory(state.history, {
    turnNumber: state.turnNumber,
    playerName: asker.name,
    kind: 'question',
    text: nextQuestion.text,
    answer,
  });

  // Jika penanya adalah Bot AI, persempit kandidat Bot & tutup jendela yang gugur
  const theme: GWTheme = state.theme ?? 'people';
  const items = getThemeItems(theme);
  let botCandidates = state.botCandidates;
  let flippedByPlayer = state.flippedByPlayer;
  if (asker.isBot && nextQuestion.presetId) {
    const presetId = nextQuestion.presetId;
    const expectedYes = answer === 'yes';
    botCandidates = state.botCandidates.filter(
      (itemId) => evaluateThemeQuestion(theme, itemId, presetId) === expectedYes,
    );
    const candidateSet = new Set(botCandidates);
    flippedByPlayer = {
      ...state.flippedByPlayer,
      [asker.id]: items.filter((c) => !candidateSet.has(c.id)).map((c) => c.id),
    };
  }

  return {
    state: {
      ...state,
      turnStage: 'eliminating',
      activeQuestion: nextQuestion,
      history: nextHistory,
      botCandidates,
      flippedByPlayer,
    },
  };
}

export function toggleGWFlip(
  state: GWHostState,
  playerId: string,
  characterId: string,
): { state: GWHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }
  const theme: GWTheme = state.theme ?? 'people';
  if (!getThemeItemMap(theme).has(characterId)) {
    return { state, error: 'Kartu tidak ditemukan.' };
  }
  if (!state.players.some((p) => p.id === playerId)) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }

  const currentFlipped = state.flippedByPlayer[playerId] ?? [];
  const exists = currentFlipped.includes(characterId);
  const nextFlipped = exists
    ? currentFlipped.filter((id) => id !== characterId)
    : [...currentFlipped, characterId];

  return {
    state: {
      ...state,
      flippedByPlayer: {
        ...state.flippedByPlayer,
        [playerId]: nextFlipped,
      },
    },
  };
}

export function autoFlipByLastAnswer(
  state: GWHostState,
  playerId: string,
): { state: GWHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }
  if (
    state.turnStage !== 'eliminating' ||
    !state.activeQuestion?.presetId ||
    !state.activeQuestion.answer
  ) {
    return { state, error: 'Tutup otomatis hanya tersedia setelah jawaban pertanyaan pilihan.' };
  }

  const theme: GWTheme = state.theme ?? 'people';
  const presetId = state.activeQuestion.presetId;
  const expectedYes = state.activeQuestion.answer === 'yes';
  const currentSet = new Set(state.flippedByPlayer[playerId] ?? []);

  for (const item of getThemeItems(theme)) {
    if (evaluateThemeQuestion(theme, item.id, presetId) !== expectedYes) {
      currentSet.add(item.id);
    }
  }

  return {
    state: {
      ...state,
      flippedByPlayer: {
        ...state.flippedByPlayer,
        [playerId]: Array.from(currentSet),
      },
    },
  };
}

export function endGWTurn(
  state: GWHostState,
  playerId: string,
): { state: GWHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }
  if (state.turnStage !== 'eliminating') {
    return { state, error: 'Selesaikan tanya-jawab terlebih dahulu sebelum mengakhiri giliran.' };
  }

  return {
    state: {
      ...state,
      currentTurnIndex: (state.currentTurnIndex + 1) % 2,
      turnNumber: state.turnNumber + 1,
      turnStage: 'asking',
      activeQuestion: null,
    },
  };
}

export function makeGWGuess(
  state: GWHostState,
  playerId: string,
  guessedCharacterId: string,
): { state: GWHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }
  if (state.turnStage === 'answering') {
    return { state, error: 'Tunggu lawan menjawab pertanyaan terlebih dahulu.' };
  }

  const theme: GWTheme = state.theme ?? 'people';
  const itemMap = getThemeItemMap(theme);
  const guessedChar = itemMap.get(guessedCharacterId);
  if (!guessedChar) {
    return { state, error: `Tebakan ${GW_THEME_META[theme].noun} tidak valid.` };
  }

  const opponent = state.players[(state.currentTurnIndex + 1) % 2];
  const opponentSecretId = state.secretCharacters[opponent.id];
  const opponentSecretChar = itemMap.get(opponentSecretId);
  const isCorrect = guessedCharacterId === opponentSecretId;

  const winner = isCorrect ? activePlayer : opponent;
  const winReason = isCorrect
    ? `${activePlayer.name} menebak dengan tepat: ${guessedChar.name}!`
    : `${activePlayer.name} salah menebak (${guessedChar.name}). Kartu rahasia ${opponent.name} adalah ${opponentSecretChar?.name ?? '-'}.`;

  const nextHistory = appendHistory(state.history, {
    turnNumber: state.turnNumber,
    playerName: activePlayer.name,
    kind: 'guess',
    text: `Menebak ${guessedChar.name}`,
    correct: isCorrect,
  });

  return {
    state: {
      ...state,
      phase: 'finished',
      activeQuestion: null,
      history: nextHistory,
      winnerPlayerId: winner.id,
      winReason,
    },
  };
}

export function resetGWToWaiting(state: GWHostState): GWHostState {
  const theme: GWTheme = state.theme ?? 'people';
  const players = state.players.filter((p) => p.connected || p.isHost || p.isBot);
  return {
    ...state,
    theme,
    phase: 'waiting',
    players,
    secretCharacters: {},
    flippedByPlayer: {},
    botCandidates: getThemeItems(theme).map((c) => c.id),
    usedPresetQuestionIds: [],
    askedPresetIdsByPlayer: {},
    currentTurnIndex: 0,
    turnNumber: 1,
    turnStage: 'asking',
    activeQuestion: null,
    history: [],
    winnerPlayerId: null,
    winReason: null,
  };
}

/**
 * Sanitasi state Guess What:
 * Kartu rahasia lawan tidak pernah dikirim sebelum permainan selesai (phase === 'finished').
 */
export function sanitizeGWStateForPlayer(
  state: GWHostState,
  playerId: string,
): GWSanitizedState {
  const theme: GWTheme = state.theme ?? 'people';
  const totalChars = getThemeItems(theme).length;
  const publicPlayers: GWPublicPlayer[] = state.players.map((p) => ({
    ...p,
    remainingCount: totalChars - (state.flippedByPlayer[p.id]?.length ?? 0),
  }));

  const opponent = publicPlayers.find((p) => p.id !== playerId);
  const currentTurnPlayerId =
    state.phase === 'playing' && state.players[state.currentTurnIndex]
      ? state.players[state.currentTurnIndex].id
      : null;

  return {
    roomCode: state.roomCode,
    theme,
    phase: state.phase,
    vsBot: state.vsBot,
    players: publicPlayers,
    myPlayerId: playerId,
    mySecretCharacterId: state.secretCharacters[playerId] ?? null,
    myFlippedIds: state.flippedByPlayer[playerId]
      ? [...state.flippedByPlayer[playerId]]
      : [],
    opponentHasSelectedSecret: Boolean(opponent && state.secretCharacters[opponent.id]),
    opponentRemainingCount: opponent ? opponent.remainingCount : totalChars,
    currentTurnPlayerId,
    turnNumber: state.turnNumber,
    turnStage: state.turnStage,
    activeQuestion: state.activeQuestion,
    usedPresetQuestionIds: [...(state.askedPresetIdsByPlayer?.[playerId] ?? [])],
    history: [...state.history],
    winnerPlayerId: state.winnerPlayerId,
    winReason: state.winReason,
    revealedSecrets:
      state.phase === 'finished' ? { ...state.secretCharacters } : undefined,
  };
}
