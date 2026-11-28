import {
  BOARD_SIZE,
  computeAssamPath,
  isOppositeDirection,
} from './boardTransitions';
import {
  MARRAKECH_COLORS,
  MARRAKECH_COLOR_META,
  type BoardCellData,
  type Coord,
  type Direction,
  type MarrakechPlayer,
  type MarrakechState,
  type PlayerStanding,
  type RugPlacement,
} from './types';

export const STARTING_DIRHAMS = 30;
export const MARRAKECH_DIE_FACES = [1, 2, 2, 3, 3, 4] as const;

const BOT_NAMES = ['Bot Amir', 'Bot Layla', 'Bot Tariq', 'Bot Zayd'];
const DIRS: readonly Coord[] = [
  { r: -1, c: 0 },
  { r: 1, c: 0 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
];

const DIR_LABELS: Record<Direction, string> = {
  UP: 'Utara (Atas)',
  DOWN: 'Selatan (Bawah)',
  LEFT: 'Barat (Kiri)',
  RIGHT: 'Timur (Kanan)',
};

function appendLog(logs: string[], text: string): string[] {
  return [...logs.slice(-29), text];
}

export function createEmptyMarrakechBoard(): (BoardCellData | null)[][] {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );
}

export function getStartingRugs(
  playerCount: number,
  fastModeForTwo: boolean = false,
): number {
  if (playerCount <= 2) return fastModeForTwo ? 15 : 24;
  if (playerCount === 3) return 15;
  return 12;
}

export function rollMarrakechDie(): number {
  const idx = Math.floor(Math.random() * MARRAKECH_DIE_FACES.length);
  return MARRAKECH_DIE_FACES[idx];
}

export function createInitialMarrakechState(
  roomCode: string,
  hostId: string,
  hostName: string,
  fastModeForTwo: boolean = false,
): MarrakechState {
  const cleanName = hostName.trim().slice(0, 20) || 'Host';
  return {
    roomCode,
    phase: 'waiting',
    turnPhase: 'CHOOSE_DIRECTION',
    fastModeForTwo,
    players: [
      {
        id: hostId,
        name: cleanName,
        color: MARRAKECH_COLORS[0],
        dirhams: STARTING_DIRHAMS,
        rugsLeft: 0,
        isHost: true,
        isBot: false,
        connected: true,
        eliminated: false,
      },
    ],
    board: createEmptyMarrakechBoard(),
    assam: { r: 3, c: 3, dir: 'UP' },
    currentTurnIndex: 0,
    nextRugSeq: 1,
    eventCounter: 0,
    lastRollEvent: null,
    lastRentEvent: null,
    standings: null,
    winnerId: null,
    logs: [`Room ${roomCode} dibuat oleh ${cleanName}.`],
  };
}

export function joinMarrakechPlayer(
  state: MarrakechState,
  playerId: string,
  rawName: string,
): { state: MarrakechState; assignedPlayerId: string; error?: string } {
  const cleanName = rawName.trim().slice(0, 20);
  if (!cleanName) {
    return { state, assignedPlayerId: playerId, error: 'Nama pemain tidak boleh kosong.' };
  }

  const byId = state.players.find((p) => p.id === playerId);
  if (byId) {
    return {
      state: {
        ...state,
        players: state.players.map((p) =>
          p.id === playerId ? { ...p, name: cleanName, connected: true } : p,
        ),
        logs: appendLog(state.logs, `${cleanName} terhubung kembali.`),
      },
      assignedPlayerId: playerId,
    };
  }

  const byDisconnectedName = state.players.find(
    (p) => !p.connected && !p.isBot && p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  if (byDisconnectedName) {
    return {
      state: {
        ...state,
        players: state.players.map((p) =>
          p.id === byDisconnectedName.id ? { ...p, connected: true } : p,
        ),
        logs: appendLog(state.logs, `${byDisconnectedName.name} terhubung kembali.`),
      },
      assignedPlayerId: byDisconnectedName.id,
    };
  }

  if (state.phase !== 'waiting') {
    return {
      state,
      assignedPlayerId: playerId,
      error: 'Permainan sudah dimulai. Tidak dapat menambah pemain baru.',
    };
  }

  if (state.players.length >= 4) {
    return { state, assignedPlayerId: playerId, error: 'Room sudah penuh (maksimal 4 pemain).' };
  }

  if (state.players.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
    return {
      state,
      assignedPlayerId: playerId,
      error: 'Nama pemain sudah digunakan di room ini.',
    };
  }

  const usedColors = new Set(state.players.map((p) => p.color));
  const assignedColor =
    MARRAKECH_COLORS.find((c) => !usedColors.has(c)) ??
    MARRAKECH_COLORS[state.players.length % 4];

  const newPlayer: MarrakechPlayer = {
    id: playerId,
    name: cleanName,
    color: assignedColor,
    dirhams: STARTING_DIRHAMS,
    rugsLeft: 0,
    isHost: false,
    isBot: false,
    connected: true,
    eliminated: false,
  };

  return {
    state: {
      ...state,
      players: [...state.players, newPlayer],
      logs: appendLog(
        state.logs,
        `${cleanName} bergabung (${MARRAKECH_COLOR_META[assignedColor].label}).`,
      ),
    },
    assignedPlayerId: playerId,
  };
}

export function markMarrakechPlayerDisconnected(
  state: MarrakechState,
  playerId: string,
): MarrakechState {
  const target = state.players.find((p) => p.id === playerId);
  if (!target || !target.connected) return state;
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected: false } : p,
    ),
    logs: appendLog(state.logs, `${target.name} terputus.`),
  };
}

export function addMarrakechBot(
  state: MarrakechState,
): { state: MarrakechState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Bot hanya bisa ditambah saat berada di ruang tunggu.' };
  }
  if (state.players.length >= 4) {
    return { state, error: 'Room sudah penuh (maksimal 4 pemain).' };
  }

  const usedNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const botName =
    BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) ??
    `Bot ${state.players.length + 1}`;
  const usedColors = new Set(state.players.map((p) => p.color));
  const botColor =
    MARRAKECH_COLORS.find((c) => !usedColors.has(c)) ??
    MARRAKECH_COLORS[state.players.length % 4];

  const bot: MarrakechPlayer = {
    id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: botName,
    color: botColor,
    dirhams: STARTING_DIRHAMS,
    rugsLeft: 0,
    isHost: false,
    isBot: true,
    connected: true,
    eliminated: false,
  };

  return {
    state: {
      ...state,
      players: [...state.players, bot],
      logs: appendLog(
        state.logs,
        `${botName} (${MARRAKECH_COLOR_META[botColor].label}) ditambahkan.`,
      ),
    },
  };
}

export function removeMarrakechBot(
  state: MarrakechState,
  botId: string,
): MarrakechState {
  if (state.phase !== 'waiting') return state;
  const target = state.players.find((p) => p.id === botId && p.isBot);
  if (!target) return state;
  return {
    ...state,
    players: state.players.filter((p) => p.id !== botId),
    logs: appendLog(state.logs, `${target.name} dihapus.`),
  };
}

export function updateMarrakechSettings(
  state: MarrakechState,
  settings: { fastModeForTwo?: boolean },
): MarrakechState {
  if (state.phase !== 'waiting') return state;
  return {
    ...state,
    fastModeForTwo: settings.fastModeForTwo ?? state.fastModeForTwo,
  };
}

export function startMarrakechGame(
  state: MarrakechState,
): { state: MarrakechState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Permainan sudah berjalan.' };
  }
  if (state.players.length < 2 || state.players.length > 4) {
    return { state, error: 'Jumlah pemain harus antara 2 sampai 4 orang.' };
  }

  const rugs = getStartingRugs(state.players.length, state.fastModeForTwo);
  const readyPlayers = state.players.map((p) => ({
    ...p,
    dirhams: STARTING_DIRHAMS,
    rugsLeft: rugs,
    eliminated: false,
  }));

  return {
    state: {
      ...state,
      phase: 'playing',
      turnPhase: 'CHOOSE_DIRECTION',
      players: readyPlayers,
      board: createEmptyMarrakechBoard(),
      assam: { r: 3, c: 3, dir: 'UP' },
      currentTurnIndex: 0,
      nextRugSeq: 1,
      eventCounter: 0,
      lastRollEvent: null,
      lastRentEvent: null,
      standings: null,
      winnerId: null,
      logs: appendLog(
        state.logs,
        `Permainan Marrakech dimulai (${readyPlayers.length} pemain, ${rugs} karpet/pemain). Giliran pertama: ${readyPlayers[0].name}.`,
      ),
    },
  };
}

export function resetMarrakechToWaiting(state: MarrakechState): MarrakechState {
  return {
    ...state,
    phase: 'waiting',
    turnPhase: 'CHOOSE_DIRECTION',
    players: state.players.map((p) => ({
      ...p,
      dirhams: STARTING_DIRHAMS,
      rugsLeft: 0,
      eliminated: false,
    })),
    board: createEmptyMarrakechBoard(),
    assam: { r: 3, c: 3, dir: 'UP' },
    currentTurnIndex: 0,
    nextRugSeq: 1,
    lastRollEvent: null,
    lastRentEvent: null,
    standings: null,
    winnerId: null,
    logs: appendLog(state.logs, 'Kembali ke ruang tunggu.'),
  };
}

function isInBounds(c: Coord): boolean {
  return c.r >= 0 && c.r < BOARD_SIZE && c.c >= 0 && c.c < BOARD_SIZE;
}

export function areCoordsAdjacent(a: Coord, b: Coord): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
}

/**
 * BFS / Flood Fill 4-arah ortogonal untuk menghitung klaster karpet milik ownerId
 * yang saling terhubung dari posisi Assam saat berhenti.
 */
export function computeConnectedCluster(
  board: (BoardCellData | null)[][],
  start: Coord,
  ownerId: string,
): Coord[] {
  if (!isInBounds(start)) return [];
  const startCell = board[start.r][start.c];
  if (!startCell || startCell.ownerId !== ownerId) return [];

  const visited = new Set<string>([`${start.r},${start.c}`]);
  const queue: Coord[] = [start];
  const cluster: Coord[] = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    cluster.push(cur);

    for (const d of DIRS) {
      const nr = cur.r + d.r;
      const nc = cur.c + d.c;
      const key = `${nr},${nc}`;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
      if (visited.has(key)) continue;

      const cell = board[nr][nc];
      if (cell && cell.ownerId === ownerId) {
        visited.add(key);
        queue.push({ r: nr, c: nc });
      }
    }
  }

  return cluster;
}

export function computeStandings(state: MarrakechState): PlayerStanding[] {
  const tileCounts: Record<string, number> = {};
  for (const p of state.players) {
    tileCounts[p.id] = 0;
  }
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = state.board[r][c];
      if (cell && tileCounts[cell.ownerId] !== undefined) {
        tileCounts[cell.ownerId] += 1;
      }
    }
  }

  return state.players
    .map((p) => {
      const visibleTiles = tileCounts[p.id] ?? 0;
      return {
        playerId: p.id,
        name: p.name,
        color: p.color,
        dirhams: p.dirhams,
        visibleTiles,
        totalScore: p.eliminated ? 0 : p.dirhams + visibleTiles,
        eliminated: p.eliminated,
      };
    })
    .sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return b.dirhams - a.dirhams;
    });
}

function findNextActivePlayerIndex(
  players: MarrakechPlayer[],
  fromIndex: number,
): number | null {
  for (let offset = 1; offset <= players.length; offset++) {
    const idx = (fromIndex + offset) % players.length;
    if (!players[idx].eliminated && players[idx].rugsLeft > 0) {
      return idx;
    }
  }
  return null;
}

function finalizeMatchIfEnded(state: MarrakechState): MarrakechState {
  const activeWithRugs = state.players.filter((p) => !p.eliminated && p.rugsLeft > 0);
  const nonEliminated = state.players.filter((p) => !p.eliminated);

  if (nonEliminated.length <= 1 || activeWithRugs.length === 0) {
    const standings = computeStandings(state);
    const winner = standings[0] ?? null;
    return {
      ...state,
      phase: 'finished',
      standings,
      winnerId: winner ? winner.playerId : null,
      logs: appendLog(
        state.logs,
        `Permainan selesai! Pemenang: ${winner?.name ?? '-'} (${winner?.totalScore ?? 0} poin).`,
      ),
    };
  }

  return state;
}

export function applyChooseDirection(
  state: MarrakechState,
  playerId: string,
  dir: Direction,
): { state: MarrakechState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum berjalan.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }
  if (state.turnPhase !== 'CHOOSE_DIRECTION') {
    return { state, error: 'Saat ini bukan fase memilih arah Assam.' };
  }
  if (isOppositeDirection(state.assam.dir, dir)) {
    return { state, error: 'Assam dilarang berputar balik 180 derajat.' };
  }

  return {
    state: {
      ...state,
      assam: { ...state.assam, dir },
      turnPhase: 'ROLL_DICE',
      logs: appendLog(
        state.logs,
        `${activePlayer.name} mengarahkan Assam ke ${DIR_LABELS[dir]}.`,
      ),
    },
  };
}

export function applyRollDice(
  state: MarrakechState,
  playerId: string,
  forcedRoll?: number,
): { state: MarrakechState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum berjalan.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }
  if (state.turnPhase !== 'ROLL_DICE') {
    return { state, error: 'Pilih arah Assam terlebih dahulu sebelum melempar dadu.' };
  }

  const roll = forcedRoll ?? rollMarrakechDie();
  const path = computeAssamPath(state.assam, roll);
  const landed = path[path.length - 1] ?? state.assam;

  let nextEventCounter = state.eventCounter + 1;
  const rollEvent = {
    eventId: nextEventCounter,
    playerId,
    roll,
    path,
  };

  let nextPlayers = state.players;
  let lastRentEvent = null;
  let playerBankrupted = false;
  let rollSummary = `${activePlayer.name} melempar dadu ${roll} — mendarat di petak kosong (bebas sewa).`;

  const landedCell = state.board[landed.r][landed.c];
  if (landedCell) {
    if (landedCell.ownerId === activePlayer.id) {
      rollSummary = `${activePlayer.name} melempar dadu ${roll} — mendarat di karpet sendiri (bebas sewa).`;
    } else {
      const owner = state.players.find((p) => p.id === landedCell.ownerId);
      if (!owner || owner.eliminated) {
        rollSummary = `${activePlayer.name} melempar dadu ${roll} — mendarat di karpet ${owner?.name ?? 'lawan'} yang sudah bangkrut (bebas sewa).`;
      } else {
        const cluster = computeConnectedCluster(
          state.board,
          { r: landed.r, c: landed.c },
          owner.id,
        );
        const amountDue = cluster.length;
        const amountPaid = Math.min(activePlayer.dirhams, amountDue);
        playerBankrupted = activePlayer.dirhams < amountDue;

        nextPlayers = state.players.map((p) => {
          if (p.id === activePlayer.id) {
            return {
              ...p,
              dirhams: Math.max(0, p.dirhams - amountPaid),
              eliminated: playerBankrupted ? true : p.eliminated,
            };
          }
          if (p.id === owner.id) {
            return { ...p, dirhams: p.dirhams + amountPaid };
          }
          return p;
        });

        nextEventCounter += 1;
        lastRentEvent = {
          eventId: nextEventCounter,
          payerId: activePlayer.id,
          payerName: activePlayer.name,
          receiverId: owner.id,
          receiverName: owner.name,
          amountDue,
          amountPaid,
          bankrupted: playerBankrupted,
          cluster,
        };

        rollSummary = playerBankrupted
          ? `${activePlayer.name} melempar dadu ${roll} — menginjak karpet ${owner.name} (sewa ${amountDue} Dirham) & BANGKRUT (membayar sisa ${amountPaid} Dirham).`
          : `${activePlayer.name} melempar dadu ${roll} — menginjak karpet ${owner.name}, bayar sewa ${amountPaid} Dirham (${amountDue} petak terhubung).`;
      }
    }
  }

  const logs = appendLog(state.logs, rollSummary);

  let updatedState: MarrakechState = {
    ...state,
    players: nextPlayers,
    assam: landed,
    eventCounter: nextEventCounter,
    lastRollEvent: rollEvent,
    lastRentEvent,
    logs,
  };

  if (playerBankrupted) {
    const ended = finalizeMatchIfEnded(updatedState);
    if (ended.phase === 'finished') {
      return { state: ended };
    }
    const nextIdx = findNextActivePlayerIndex(updatedState.players, state.currentTurnIndex);
    if (nextIdx === null) {
      return { state: finalizeMatchIfEnded({ ...updatedState, phase: 'playing' }) };
    }
    return {
      state: {
        ...updatedState,
        currentTurnIndex: nextIdx,
        turnPhase: 'CHOOSE_DIRECTION',
      },
    };
  }

  return {
    state: {
      ...updatedState,
      turnPhase: 'PLACE_RUG',
    },
  };
}

export function isLegalRugPlacement(
  board: (BoardCellData | null)[][],
  assam: Coord,
  cell1: Coord,
  cell2: Coord,
): { ok: boolean; reason?: string } {
  if (!isInBounds(cell1) || !isInBounds(cell2)) {
    return { ok: false, reason: 'Karpet harus berada di dalam papan 7×7.' };
  }
  if (!areCoordsAdjacent(cell1, cell2)) {
    return { ok: false, reason: 'Dua petak karpet 1×2 harus saling bersebelahan ortogonal.' };
  }
  if (
    (cell1.r === assam.r && cell1.c === assam.c) ||
    (cell2.r === assam.r && cell2.c === assam.c)
  ) {
    return { ok: false, reason: 'Karpet tidak boleh menimpa petak tempat Assam berdiri.' };
  }

  const adjToAssam =
    areCoordsAdjacent(cell1, assam) || areCoordsAdjacent(cell2, assam);
  if (!adjToAssam) {
    return {
      ok: false,
      reason: 'Minimal 1 petak karpet harus bersebelahan ortogonal dengan Assam.',
    };
  }

  const existing1 = board[cell1.r][cell1.c];
  const existing2 = board[cell2.r][cell2.c];
  if (existing1 && existing2 && existing1.rugId === existing2.rugId) {
    return {
      ok: false,
      reason: 'Dilarang menutupi kedua petak milik satu karpet yang sama sekaligus.',
    };
  }

  return { ok: true };
}

export function getAllLegalRugPlacements(
  board: (BoardCellData | null)[][],
  assam: Coord,
): RugPlacement[] {
  const placements: RugPlacement[] = [];
  const seen = new Set<string>();

  for (const d1 of DIRS) {
    const cell1 = { r: assam.r + d1.r, c: assam.c + d1.c };
    if (!isInBounds(cell1)) continue;

    for (const d2 of DIRS) {
      const cell2 = { r: cell1.r + d2.r, c: cell1.c + d2.c };
      if (!isInBounds(cell2)) continue;
      if (cell2.r === assam.r && cell2.c === assam.c) continue;

      const k1 = `${cell1.r},${cell1.c}`;
      const k2 = `${cell2.r},${cell2.c}`;
      const pairKey = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (seen.has(pairKey)) continue;

      if (isLegalRugPlacement(board, assam, cell1, cell2).ok) {
        seen.add(pairKey);
        placements.push({ cell1, cell2 });
      }
    }
  }

  return placements;
}

export function applyPlaceRug(
  state: MarrakechState,
  playerId: string,
  cell1: Coord,
  cell2: Coord,
): { state: MarrakechState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum berjalan.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }
  if (state.turnPhase !== 'PLACE_RUG') {
    return { state, error: 'Saat ini bukan fase memasang karpet.' };
  }
  if (activePlayer.rugsLeft <= 0) {
    return { state, error: 'Karpet Anda sudah habis.' };
  }

  const check = isLegalRugPlacement(state.board, state.assam, cell1, cell2);
  if (!check.ok) {
    return { state, error: check.reason };
  }

  const rugId = `rug-${state.nextRugSeq}`;
  const nextBoard = state.board.map((row) => [...row]);
  nextBoard[cell1.r][cell1.c] = { ownerId: playerId, rugId };
  nextBoard[cell2.r][cell2.c] = { ownerId: playerId, rugId };

  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, rugsLeft: p.rugsLeft - 1 } : p,
  );

  let nextState: MarrakechState = {
    ...state,
    board: nextBoard,
    players: nextPlayers,
    nextRugSeq: state.nextRugSeq + 1,
    logs: appendLog(
      state.logs,
      `${activePlayer.name} memasang karpet di (${cell1.r + 1},${cell1.c + 1}) & (${cell2.r + 1},${cell2.c + 1}).`,
    ),
  };

  nextState = finalizeMatchIfEnded(nextState);
  if (nextState.phase === 'finished') {
    return { state: nextState };
  }

  const nextIdx = findNextActivePlayerIndex(nextPlayers, state.currentTurnIndex);
  if (nextIdx === null) {
    return { state: finalizeMatchIfEnded(nextState) };
  }

  return {
    state: {
      ...nextState,
      currentTurnIndex: nextIdx,
      turnPhase: 'CHOOSE_DIRECTION',
    },
  };
}
