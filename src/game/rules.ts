import type {
  BoardCell,
  Card,
  Coord,
  HostGameState,
  Player,
  PublicPlayer,
  SanitizedGameState,
  TeamColor,
} from '../types/game';
import { SUIT_SYMBOLS, TEAM_LABELS } from '../types/game';
import { BOARD_SIZE, createInitialBoard, isCornerCell } from './boardLayout';
import {
  createDoubleDeck,
  drawOneCard,
  isOneEyedJack,
  isTwoEyedJack,
  shuffleCards,
} from './deck';
import {
  applySequenceLocksToBoard,
  detectSequencesAfterPlacement,
} from './sequenceDetector';

export const VALID_PLAYER_COUNTS = [2, 3, 4, 6, 8, 9, 10, 12] as const;
export const MAX_BOTS = 2;
const MAX_ACTION_LOG = 25;

export function getCardsPerPlayer(playerCount: number): number {
  if (playerCount === 2) return 7;
  if (playerCount === 3 || playerCount === 4) return 6;
  if (playerCount === 6) return 5;
  if (playerCount === 8 || playerCount === 9) return 4;
  if (playerCount === 10 || playerCount === 12) return 3;
  throw new Error(`Jumlah pemain tidak valid: ${playerCount}`);
}

export function getAllowedTeamCounts(playerCount: number): (2 | 3)[] {
  if (playerCount === 6 || playerCount === 12) return [2, 3];
  if (playerCount === 3 || playerCount === 9) return [3];
  if (playerCount === 2 || playerCount === 4 || playerCount === 8 || playerCount === 10) {
    return [2];
  }
  return [2, 3];
}

export function getTeamsForCount(teamCount: 2 | 3): TeamColor[] {
  return teamCount === 2 ? ['blue', 'green'] : ['blue', 'green', 'red'];
}

export function getTargetSequencesForTeams(teamCount: 2 | 3): 1 | 2 {
  return teamCount === 2 ? 2 : 1;
}

export function formatCardLabel(card: Pick<Card, 'rank' | 'suit'>): string {
  return `${card.rank}${SUIT_SYMBOLS[card.suit]}`;
}

export function createInitialHostState(
  roomCode: string,
  hostPlayer: { id: string; name: string },
): HostGameState {
  return {
    roomCode,
    phase: 'waiting',
    teamCount: 2,
    targetSequences: 2,
    players: [
      {
        id: hostPlayer.id,
        name: hostPlayer.name,
        team: 'blue',
        isHost: true,
        connected: true,
      },
    ],
    board: createInitialBoard(),
    deck: [],
    discardPile: [],
    hands: {},
    sequences: [],
    currentTurnIndex: 0,
    hasExchangedDeadCardThisTurn: false,
    winnerTeam: null,
    lastPlayedCard: null,
    lastMove: null,
    actionLog: [`Room ${roomCode} dibuat oleh ${hostPlayer.name}.`],
  };
}

function appendLog(log: readonly string[], entry: string): string[] {
  const next = [...log, entry];
  return next.length > MAX_ACTION_LOG ? next.slice(next.length - MAX_ACTION_LOG) : next;
}

function pickBalancedTeam(players: readonly Player[], teamCount: 2 | 3): TeamColor {
  const teams = getTeamsForCount(teamCount);
  const counts = new Map<TeamColor, number>(teams.map((t) => [t, 0]));
  for (const p of players) {
    if (counts.has(p.team)) {
      counts.set(p.team, (counts.get(p.team) ?? 0) + 1);
    }
  }
  let bestTeam = teams[0];
  let bestCount = Infinity;
  for (const t of teams) {
    const c = counts.get(t) ?? 0;
    if (c < bestCount) {
      bestCount = c;
      bestTeam = t;
    }
  }
  return bestTeam;
}

export function addOrReconnectPlayer(
  state: HostGameState,
  playerId: string,
  rawName: string,
): { state: HostGameState; error?: string } {
  const name = rawName.trim().slice(0, 20);
  if (!name) {
    return { state, error: 'Nama pemain tidak boleh kosong.' };
  }

  const existingIndex = state.players.findIndex((p) => p.id === playerId);
  if (existingIndex !== -1) {
    const updatedPlayers = state.players.map((p, idx) =>
      idx === existingIndex ? { ...p, connected: true } : p,
    );
    return {
      state: {
        ...state,
        players: updatedPlayers,
        actionLog: appendLog(
          state.actionLog,
          `${state.players[existingIndex].name} terhubung kembali.`,
        ),
      },
    };
  }

  if (state.phase !== 'waiting') {
    return { state, error: 'Permainan sudah dimulai. Tidak dapat bergabung sekarang.' };
  }

  if (state.players.length >= 12) {
    return { state, error: 'Room sudah penuh (maksimal 12 pemain).' };
  }

  const duplicateName = state.players.some(
    (p) => p.name.toLowerCase() === name.toLowerCase(),
  );
  if (duplicateName) {
    return { state, error: 'Nama tersebut sudah digunakan di room ini.' };
  }

  const nextCount = state.players.length + 1;
  let teamCount = state.teamCount;
  if (nextCount === 3 || nextCount === 9) {
    teamCount = 3;
  } else if (nextCount === 2 || nextCount === 4 || nextCount === 8 || nextCount === 10) {
    teamCount = 2;
  }

  // Jika teamCount berubah dari 3 ke 2, pindahkan pemain tim merah ke tim yang paling sedikit
  let currentPlayers = [...state.players];
  if (teamCount === 2 && state.teamCount === 3) {
    currentPlayers = rebalancePlayers(currentPlayers, 2);
  }

  const assignedTeam = pickBalancedTeam(currentPlayers, teamCount);
  const newPlayer: Player = {
    id: playerId,
    name,
    team: assignedTeam,
    isHost: false,
    connected: true,
  };

  return {
    state: {
      ...state,
      teamCount,
      targetSequences: getTargetSequencesForTeams(teamCount),
      players: [...currentPlayers, newPlayer],
      actionLog: appendLog(state.actionLog, `${name} bergabung ke ${TEAM_LABELS[assignedTeam]}.`),
    },
  };
}

export function markPlayerDisconnected(
  state: HostGameState,
  playerId: string,
): HostGameState {
  const target = state.players.find((p) => p.id === playerId);
  if (!target) return state;

  // Saat masih di ruang tunggu, keluarkan pemain non-host agar slot langsung bersih
  if (state.phase === 'waiting' && !target.isHost) {
    const remaining = state.players.filter((p) => p.id !== playerId);
    return {
      ...state,
      players: remaining,
      actionLog: appendLog(state.actionLog, `${target.name} meninggalkan ruang tunggu.`),
    };
  }

  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p,
    ),
    actionLog: appendLog(state.actionLog, `${target.name} terputus dari room.`),
  };
}

export function addBotPlayer(
  state: HostGameState,
): { state: HostGameState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Bot hanya dapat ditambahkan sebelum permainan dimulai.' };
  }

  const existingBots = state.players.filter((p) => p.isBot);
  if (existingBots.length >= MAX_BOTS) {
    return { state, error: `Maksimal ${MAX_BOTS} Bot AI per room.` };
  }

  if (state.players.length >= 12) {
    return { state, error: 'Room sudah penuh (maksimal 12 pemain).' };
  }

  // Pilih nomor bot yang belum terpakai (1 atau 2)
  let botNumber = 1;
  while (state.players.some((p) => p.id === `bot-${botNumber}`)) {
    botNumber++;
  }

  const nextCount = state.players.length + 1;
  let teamCount = state.teamCount;
  if (nextCount === 3 || nextCount === 9) {
    teamCount = 3;
  } else if (nextCount === 2 || nextCount === 4 || nextCount === 8 || nextCount === 10) {
    teamCount = 2;
  }

  let currentPlayers = [...state.players];
  if (teamCount === 2 && state.teamCount === 3) {
    currentPlayers = rebalancePlayers(currentPlayers, 2);
  }

  const assignedTeam = pickBalancedTeam(currentPlayers, teamCount);
  const botPlayer: Player = {
    id: `bot-${botNumber}`,
    name: `Bot ${botNumber}`,
    team: assignedTeam,
    isHost: false,
    isBot: true,
    connected: true,
  };

  return {
    state: {
      ...state,
      teamCount,
      targetSequences: getTargetSequencesForTeams(teamCount),
      players: [...currentPlayers, botPlayer],
      actionLog: appendLog(
        state.actionLog,
        `${botPlayer.name} (AI) ditambahkan ke ${TEAM_LABELS[assignedTeam]}.`,
      ),
    },
  };
}

export function removeBotPlayer(
  state: HostGameState,
  botId: string,
): { state: HostGameState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Bot hanya dapat dihapus sebelum permainan dimulai.' };
  }

  const target = state.players.find((p) => p.id === botId && p.isBot);
  if (!target) {
    return { state, error: 'Bot tidak ditemukan.' };
  }

  let remaining = state.players.filter((p) => p.id !== botId);
  let teamCount = state.teamCount;
  if (remaining.length <= 2 || remaining.length === 4 || remaining.length === 8 || remaining.length === 10) {
    teamCount = 2;
  } else if (remaining.length === 3 || remaining.length === 9) {
    teamCount = 3;
  }

  if (teamCount === 2 && state.teamCount === 3) {
    remaining = rebalancePlayers(remaining, 2);
  }

  return {
    state: {
      ...state,
      teamCount,
      targetSequences: getTargetSequencesForTeams(teamCount),
      players: remaining,
      actionLog: appendLog(state.actionLog, `${target.name} dihapus dari ruang tunggu.`),
    },
  };
}

export function setTeamCount(
  state: HostGameState,
  teamCount: 2 | 3,
): { state: HostGameState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Jumlah tim hanya dapat diubah sebelum permainan dimulai.' };
  }
  const players = rebalancePlayers(state.players, teamCount);
  return {
    state: {
      ...state,
      teamCount,
      targetSequences: getTargetSequencesForTeams(teamCount),
      players,
      actionLog: appendLog(
        state.actionLog,
        `Mode diubah ke ${teamCount} tim (target ${getTargetSequencesForTeams(teamCount)} Sequence).`,
      ),
    },
  };
}

export function rebalancePlayers(players: readonly Player[], teamCount: 2 | 3): Player[] {
  const teams = getTeamsForCount(teamCount);
  return players.map((p, idx) => ({
    ...p,
    team: teams[idx % teams.length],
  }));
}

export function autoBalanceTeams(state: HostGameState): HostGameState {
  if (state.phase !== 'waiting') return state;
  const players = rebalancePlayers(state.players, state.teamCount);
  return {
    ...state,
    players,
    actionLog: appendLog(state.actionLog, 'Tim diseimbangkan secara otomatis.'),
  };
}

export function selectPlayerTeam(
  state: HostGameState,
  playerId: string,
  team: TeamColor,
): { state: HostGameState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Tidak dapat pindah tim setelah permainan dimulai.' };
  }
  const allowedTeams = getTeamsForCount(state.teamCount);
  if (!allowedTeams.includes(team)) {
    return { state, error: 'Tim tersebut tidak tersedia pada mode saat ini.' };
  }
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }
  if (player.team === team) return { state };

  return {
    state: {
      ...state,
      players: state.players.map((p) => (p.id === playerId ? { ...p, team } : p)),
      actionLog: appendLog(state.actionLog, `${player.name} pindah ke ${TEAM_LABELS[team]}.`),
    },
  };
}

/**
 * Validasi apakah permainan bisa dimulai & susunan tim seimbang.
 */
export function validateStartGame(state: HostGameState): string | null {
  const count = state.players.length;
  if (!(VALID_PLAYER_COUNTS as readonly number[]).includes(count)) {
    return `Jumlah pemain saat ini ${count}. Sequence mendukung 2, 3, 4, 6, 8, 9, 10, atau 12 pemain.`;
  }
  const allowedTeamCounts = getAllowedTeamCounts(count);
  if (!allowedTeamCounts.includes(state.teamCount)) {
    return `Untuk ${count} pemain, gunakan ${allowedTeamCounts.join(' atau ')} tim.`;
  }
  const teams = getTeamsForCount(state.teamCount);
  const expectedPerTeam = count / state.teamCount;
  for (const t of teams) {
    const memberCount = state.players.filter((p) => p.team === t).length;
    if (memberCount !== expectedPerTeam) {
      return `Setiap tim harus memiliki tepat ${expectedPerTeam} pemain. Gunakan tombol "Seimbangkan Tim" atau atur tim terlebih dahulu.`;
    }
  }
  return null;
}

/**
 * Menyusun urutan giliran secara selang-seling antar tim (misal: Biru, Hijau, Biru, Hijau).
 */
export function buildAlternatingTurnOrder(
  players: readonly Player[],
  teamCount: 2 | 3,
): Player[] {
  const teams = getTeamsForCount(teamCount);
  const buckets = teams.map((t) => players.filter((p) => p.team === t));
  const perTeam = buckets[0]?.length ?? 0;
  const ordered: Player[] = [];
  for (let round = 0; round < perTeam; round++) {
    for (let t = 0; t < teams.length; t++) {
      const player = buckets[t][round];
      if (player) ordered.push(player);
    }
  }
  return ordered;
}

export function startGame(
  state: HostGameState,
  rng: () => number = Math.random,
): { state: HostGameState; error?: string } {
  const validationError = validateStartGame(state);
  if (validationError) {
    return { state, error: validationError };
  }

  const orderedPlayers = buildAlternatingTurnOrder(state.players, state.teamCount);
  const cardsPerPlayer = getCardsPerPlayer(orderedPlayers.length);
  const deck = shuffleCards(createDoubleDeck(), rng);
  const hands: Record<string, Card[]> = {};

  for (const player of orderedPlayers) {
    hands[player.id] = [];
  }
  for (let i = 0; i < cardsPerPlayer; i++) {
    for (const player of orderedPlayers) {
      const card = deck.pop();
      if (card) hands[player.id].push(card);
    }
  }

  const targetSequences = getTargetSequencesForTeams(state.teamCount);

  return {
    state: {
      ...state,
      phase: 'playing',
      targetSequences,
      players: orderedPlayers,
      board: createInitialBoard(),
      deck,
      discardPile: [],
      hands,
      sequences: [],
      currentTurnIndex: 0,
      hasExchangedDeadCardThisTurn: false,
      winnerTeam: null,
      lastPlayedCard: null,
      lastMove: null,
      actionLog: appendLog(
        state.actionLog,
        `Permainan dimulai! ${orderedPlayers.length} pemain (${state.teamCount} tim), target ${targetSequences} Sequence. Giliran ${orderedPlayers[0].name}.`,
      ),
    },
  };
}

export function resetToWaitingRoom(state: HostGameState): HostGameState {
  const connectedPlayers = state.players.filter((p) => p.connected || p.isHost);
  return {
    ...state,
    phase: 'waiting',
    players: connectedPlayers,
    board: createInitialBoard(),
    deck: [],
    discardPile: [],
    hands: {},
    sequences: [],
    currentTurnIndex: 0,
    hasExchangedDeadCardThisTurn: false,
    winnerTeam: null,
    lastPlayedCard: null,
    lastMove: null,
    actionLog: appendLog(state.actionLog, 'Kembali ke ruang tunggu untuk permainan baru.'),
  };
}

/**
 * Mengecek apakah sebuah kartu termasuk Dead Card (bukan Jack dan kedua kotak papan sudah terisi chip).
 */
export function isDeadCard(board: BoardCell[][], card: Card): boolean {
  if (card.rank === 'J') return false;
  let matchingCells = 0;
  let occupiedCells = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c].card === card.code) {
        matchingCells++;
        if (board[r][c].chip !== null) {
          occupiedCells++;
        }
      }
    }
  }
  return matchingCells > 0 && matchingCells === occupiedCells;
}

/**
 * Mengembalikan seluruh koordinat papan yang valid dimainkan untuk kartu tertentu.
 */
export function getValidTargets(
  board: BoardCell[][],
  card: Card,
  playerTeam: TeamColor,
): Coord[] {
  const targets: Coord[] = [];

  if (isTwoEyedJack(card)) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (!isCornerCell(r, c) && board[r][c].chip === null) {
          targets.push({ row: r, col: c });
        }
      }
    }
    return targets;
  }

  if (isOneEyedJack(card)) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = board[r][c];
        if (
          !isCornerCell(r, c) &&
          cell.chip !== null &&
          cell.chip !== playerTeam &&
          !cell.locked
        ) {
          targets.push({ row: r, col: c });
        }
      }
    }
    return targets;
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (cell.card === card.code && cell.chip === null) {
        targets.push({ row: r, col: c });
      }
    }
  }
  return targets;
}

export function hasAnyLegalMove(
  board: BoardCell[][],
  hand: readonly Card[],
  playerTeam: TeamColor,
): boolean {
  return hand.some((card) => getValidTargets(board, card, playerTeam).length > 0);
}

/**
 * Aksi menukar 1 Dead Card (maksimal 1 kali per giliran sebelum langkah utama).
 */
export function exchangeDeadCard(
  state: HostGameState,
  playerId: string,
  cardId: string,
  rng: () => number = Math.random,
): { state: HostGameState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }

  const currentPlayer = state.players[state.currentTurnIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  if (state.hasExchangedDeadCardThisTurn) {
    return { state, error: 'Anda sudah menukar Dead Card pada giliran ini (maksimal 1 kali).' };
  }

  const hand = state.hands[playerId] ?? [];
  const cardIndex = hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) {
    return { state, error: 'Kartu tidak ditemukan di tangan Anda.' };
  }

  const card = hand[cardIndex];
  if (!isDeadCard(state.board, card)) {
    return { state, error: 'Kartu ini bukan Dead Card karena masih ada kotak kosong di papan.' };
  }

  const discardAfterPlay = [...state.discardPile, card];
  const drawn = drawOneCard(state.deck, discardAfterPlay, rng);
  const nextHand = [...hand.slice(0, cardIndex), ...hand.slice(cardIndex + 1)];
  if (drawn.card) {
    nextHand.push(drawn.card);
  }

  let nextLog = appendLog(
    state.actionLog,
    `${currentPlayer.name} menukar Dead Card (${formatCardLabel(card)}).`,
  );
  if (drawn.reshuffled) {
    nextLog = appendLog(nextLog, 'Dek habis — kartu buangan dikocok ulang menjadi dek baru.');
  }

  return {
    state: {
      ...state,
      deck: drawn.deck,
      discardPile: drawn.discardPile,
      hands: {
        ...state.hands,
        [playerId]: nextHand,
      },
      hasExchangedDeadCardThisTurn: true,
      lastPlayedCard: card,
      lastMove: {
        playerId: currentPlayer.id,
        playerName: currentPlayer.name,
        team: currentPlayer.team,
        card,
        action: 'exchange_dead',
        timestamp: Date.now(),
      },
      actionLog: nextLog,
    },
  };
}

/**
 * Aksi utama memainkan kartu ke kotak papan (row, col).
 */
export function playCard(
  state: HostGameState,
  playerId: string,
  cardId: string,
  row: number,
  col: number,
  rng: () => number = Math.random,
): { state: HostGameState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }

  const currentPlayer = state.players[state.currentTurnIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
    return { state, error: 'Koordinat papan tidak valid.' };
  }

  const hand = state.hands[playerId] ?? [];
  const cardIndex = hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) {
    return { state, error: 'Kartu tidak ditemukan di tangan Anda.' };
  }

  const card = hand[cardIndex];
  const targetCell = state.board[row][col];

  if (isCornerCell(row, col)) {
    return { state, error: 'Kotak sudut FREE tidak dapat ditempati atau dicabut.' };
  }

  const twoEyed = isTwoEyedJack(card);
  const oneEyed = isOneEyedJack(card);

  if (twoEyed) {
    if (targetCell.chip !== null) {
      return { state, error: 'Two-Eyed Jack hanya dapat diletakkan di kotak kosong.' };
    }
  } else if (oneEyed) {
    if (targetCell.chip === null) {
      return { state, error: 'One-Eyed Jack harus memilih kotak yang berisi chip lawan.' };
    }
    if (targetCell.chip === currentPlayer.team) {
      return { state, error: 'One-Eyed Jack tidak dapat mencabut chip tim sendiri.' };
    }
    if (targetCell.locked) {
      return {
        state,
        error: 'Chip tersebut sudah terkunci dalam Sequence dan tidak dapat dicabut.',
      };
    }
  } else {
    if (targetCell.card !== card.code) {
      return { state, error: 'Kotak papan tidak cocok dengan kartu yang dipilih.' };
    }
    if (targetCell.chip !== null) {
      return { state, error: 'Kotak tersebut sudah terisi chip.' };
    }
  }

  // Terapkan aksi ke papan
  let nextBoard: BoardCell[][] = state.board.map((r) => r.map((c) => ({ ...c })));
  let nextSequences = [...state.sequences];
  let actionType: 'place' | 'remove';
  let logMessage: string;

  if (oneEyed) {
    const removedTeam = targetCell.chip!;
    nextBoard[row][col].chip = null;
    actionType = 'remove';
    logMessage = `${currentPlayer.name} memainkan ${formatCardLabel(card)} (One-Eyed Jack) dan mencabut chip ${TEAM_LABELS[removedTeam]}.`;
  } else {
    nextBoard[row][col].chip = currentPlayer.team;
    actionType = 'place';
    logMessage = twoEyed
      ? `${currentPlayer.name} memainkan ${formatCardLabel(card)} (Two-Eyed Jack) di kotak ${targetCell.card}.`
      : `${currentPlayer.name} memainkan ${formatCardLabel(card)}.`;

    const detected = detectSequencesAfterPlacement(
      nextBoard,
      nextSequences,
      currentPlayer.team,
      row,
      col,
      state.targetSequences,
    );
    nextSequences = detected.sequences;
    nextBoard = applySequenceLocksToBoard(nextBoard, nextSequences);

    if (detected.newlyFormedCount > 0) {
      const teamTotal = nextSequences.filter((s) => s.team === currentPlayer.team).length;
      logMessage += ` ${TEAM_LABELS[currentPlayer.team]} membentuk Sequence (${teamTotal}/${state.targetSequences})!`;
    }
  }

  // Buang kartu & tarik kartu pengganti
  const discardAfterPlay = [...state.discardPile, card];
  const drawn = drawOneCard(state.deck, discardAfterPlay, rng);
  const nextHand = [...hand.slice(0, cardIndex), ...hand.slice(cardIndex + 1)];
  if (drawn.card) {
    nextHand.push(drawn.card);
  }

  let nextLog = appendLog(state.actionLog, logMessage);
  if (drawn.reshuffled) {
    nextLog = appendLog(nextLog, 'Dek habis — kartu buangan dikocok ulang menjadi dek baru.');
  }

  // Cek kemenangan
  const teamSequenceCount = nextSequences.filter((s) => s.team === currentPlayer.team).length;
  const isWinner = teamSequenceCount >= state.targetSequences;

  const nextTurnIndex = isWinner
    ? state.currentTurnIndex
    : (state.currentTurnIndex + 1) % state.players.length;

  if (isWinner) {
    nextLog = appendLog(
      nextLog,
      `${TEAM_LABELS[currentPlayer.team]} memenangkan permainan!`,
    );
  }

  return {
    state: {
      ...state,
      phase: isWinner ? 'finished' : 'playing',
      board: nextBoard,
      deck: drawn.deck,
      discardPile: drawn.discardPile,
      hands: {
        ...state.hands,
        [playerId]: nextHand,
      },
      sequences: nextSequences,
      currentTurnIndex: nextTurnIndex,
      hasExchangedDeadCardThisTurn: false,
      winnerTeam: isWinner ? currentPlayer.team : null,
      lastPlayedCard: card,
      lastMove: {
        playerId: currentPlayer.id,
        playerName: currentPlayer.name,
        team: currentPlayer.team,
        card,
        action: actionType,
        row,
        col,
        timestamp: Date.now(),
      },
      actionLog: nextLog,
    },
  };
}

/**
 * Lewati giliran hanya diizinkan apabila pemain benar-benar tidak punya langkah legal
 * dan tidak dapat menukar Dead Card lagi pada giliran ini.
 */
export function passTurn(
  state: HostGameState,
  playerId: string,
): { state: HostGameState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan sedang tidak berlangsung.' };
  }

  const currentPlayer = state.players[state.currentTurnIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const hand = state.hands[playerId] ?? [];
  if (hasAnyLegalMove(state.board, hand, currentPlayer.team)) {
    return { state, error: 'Anda masih memiliki langkah valid yang dapat dimainkan.' };
  }

  const hasDead = hand.some((c) => isDeadCard(state.board, c));
  if (hasDead && !state.hasExchangedDeadCardThisTurn) {
    return { state, error: 'Tukar Dead Card Anda terlebih dahulu sebelum melewati giliran.' };
  }

  const nextTurnIndex = (state.currentTurnIndex + 1) % state.players.length;
  return {
    state: {
      ...state,
      currentTurnIndex: nextTurnIndex,
      hasExchangedDeadCardThisTurn: false,
      lastMove: {
        playerId: currentPlayer.id,
        playerName: currentPlayer.name,
        team: currentPlayer.team,
        action: 'pass',
        timestamp: Date.now(),
      },
      actionLog: appendLog(
        state.actionLog,
        `${currentPlayer.name} melewati giliran (tidak ada langkah valid).`,
      ),
    },
  };
}

/**
 * Menghasilkan state tersanitasi untuk satu pemain tertentu:
 * pemain hanya menerima kartu tangannya sendiri + state publik papan & permainan.
 */
export function sanitizeStateForPlayer(
  state: HostGameState,
  playerId: string,
): SanitizedGameState {
  const publicPlayers: PublicPlayer[] = state.players.map((p) => ({
    ...p,
    cardCount: (state.hands[p.id] ?? []).length,
  }));

  const currentTurnPlayerId =
    state.phase === 'playing' && state.players[state.currentTurnIndex]
      ? state.players[state.currentTurnIndex].id
      : null;

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    teamCount: state.teamCount,
    targetSequences: state.targetSequences,
    players: publicPlayers,
    board: state.board,
    deckCount: state.deck.length,
    discardPileCount: state.discardPile.length,
    myPlayerId: playerId,
    myHand: state.hands[playerId] ? [...state.hands[playerId]] : [],
    sequences: state.sequences,
    currentTurnPlayerId,
    hasExchangedDeadCardThisTurn: state.hasExchangedDeadCardThisTurn,
    winnerTeam: state.winnerTeam,
    lastPlayedCard: state.lastPlayedCard,
    lastMove: state.lastMove,
    actionLog: state.actionLog,
  };
}
