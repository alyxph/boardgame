import { allPlayersHavePath, isGoalReached } from './pathfinding';
import {
  QUORIDOR_COLOR_META,
  type QuoridorColor,
  type QuoridorCoord,
  type QuoridorGoal,
  type QuoridorPlayer,
  type QuoridorState,
  type WallOrientation,
} from './types';
import {
  hasWallCollision,
  isBlockedByWall,
  isCellInBounds,
  isWallInBounds,
} from './wallLogic';

const SEAT_COLORS: readonly QuoridorColor[] = [
  'blue',
  'terracotta',
  'emerald',
  'purple',
] as const;

const BOT_NAMES = ['Bot Arga', 'Bot Naya', 'Bot Raka', 'Bot Sinta'];

const ORTHO_DIRS: readonly QuoridorCoord[] = [
  { r: -1, c: 0 },
  { r: 1, c: 0 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
];

function appendLog(logs: readonly string[], text: string): string[] {
  return [...logs.slice(-24), text];
}

function getSeatSetup(
  maxPlayers: 2 | 4,
  seatIndex: number,
): { pos: QuoridorCoord; goal: QuoridorGoal; wallsLeft: number } {
  if (maxPlayers === 2) {
    return seatIndex === 0
      ? { pos: { r: 8, c: 4 }, goal: { axis: 'r', value: 0 }, wallsLeft: 10 }
      : { pos: { r: 0, c: 4 }, goal: { axis: 'r', value: 8 }, wallsLeft: 10 };
  }

  switch (seatIndex) {
    case 0:
      return { pos: { r: 8, c: 4 }, goal: { axis: 'r', value: 0 }, wallsLeft: 5 };
    case 1:
      return { pos: { r: 4, c: 0 }, goal: { axis: 'c', value: 8 }, wallsLeft: 5 };
    case 2:
      return { pos: { r: 0, c: 4 }, goal: { axis: 'r', value: 8 }, wallsLeft: 5 };
    default:
      return { pos: { r: 4, c: 8 }, goal: { axis: 'c', value: 0 }, wallsLeft: 5 };
  }
}

export function createInitialQuoridorState(
  roomCode: string,
  hostId: string,
  hostName: string,
  maxPlayers: 2 | 4 = 2,
): QuoridorState {
  const cleanName = hostName.trim().slice(0, 20) || 'Host';
  const setup = getSeatSetup(maxPlayers, 0);

  return {
    roomCode,
    phase: 'waiting',
    maxPlayers,
    players: [
      {
        id: hostId,
        name: cleanName,
        seatIndex: 0,
        color: SEAT_COLORS[0],
        pos: setup.pos,
        goal: setup.goal,
        wallsLeft: setup.wallsLeft,
        isHost: true,
        isBot: false,
        connected: true,
      },
    ],
    walls: [],
    currentTurnIndex: 0,
    turnNumber: 1,
    lastAction: null,
    winnerId: null,
    logs: [`Room ${roomCode} dibuat oleh ${cleanName}.`],
  };
}

export function joinQuoridorPlayer(
  state: QuoridorState,
  playerId: string,
  rawName: string,
): { state: QuoridorState; assignedPlayerId: string; error?: string } {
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
      error: 'Permainan sudah dimulai. Tidak dapat bergabung.',
    };
  }

  if (state.players.length >= state.maxPlayers) {
    return {
      state,
      assignedPlayerId: playerId,
      error: `Room sudah penuh (maksimal ${state.maxPlayers} pemain).`,
    };
  }

  if (state.players.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
    return {
      state,
      assignedPlayerId: playerId,
      error: 'Nama tersebut sudah digunakan di room ini.',
    };
  }

  const seatIndex = state.players.length;
  const setup = getSeatSetup(state.maxPlayers, seatIndex);
  const newPlayer: QuoridorPlayer = {
    id: playerId,
    name: cleanName,
    seatIndex,
    color: SEAT_COLORS[seatIndex],
    pos: setup.pos,
    goal: setup.goal,
    wallsLeft: setup.wallsLeft,
    isHost: false,
    isBot: false,
    connected: true,
  };

  return {
    state: {
      ...state,
      players: [...state.players, newPlayer],
      logs: appendLog(
        state.logs,
        `${cleanName} bergabung (${QUORIDOR_COLOR_META[newPlayer.color].label}).`,
      ),
    },
    assignedPlayerId: playerId,
  };
}

export function markQuoridorPlayerDisconnected(
  state: QuoridorState,
  playerId: string,
): QuoridorState {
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

export function addQuoridorBot(
  state: QuoridorState,
): { state: QuoridorState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Bot hanya bisa ditambah di ruang tunggu.' };
  }
  if (state.players.length >= state.maxPlayers) {
    return { state, error: `Room sudah penuh (${state.maxPlayers} pemain).` };
  }

  const usedNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const botName =
    BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) ??
    `Bot ${state.players.length + 1}`;
  const seatIndex = state.players.length;
  const setup = getSeatSetup(state.maxPlayers, seatIndex);

  const bot: QuoridorPlayer = {
    id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: botName,
    seatIndex,
    color: SEAT_COLORS[seatIndex],
    pos: setup.pos,
    goal: setup.goal,
    wallsLeft: setup.wallsLeft,
    isHost: false,
    isBot: true,
    connected: true,
  };

  return {
    state: {
      ...state,
      players: [...state.players, bot],
      logs: appendLog(state.logs, `${botName} ditambahkan.`),
    },
  };
}

export function removeQuoridorBot(
  state: QuoridorState,
  botId: string,
): QuoridorState {
  if (state.phase !== 'waiting') return state;
  const target = state.players.find((p) => p.id === botId && p.isBot);
  if (!target) return state;

  const remaining = state.players
    .filter((p) => p.id !== botId)
    .map((p, idx) => {
      const setup = getSeatSetup(state.maxPlayers, idx);
      return {
        ...p,
        seatIndex: idx,
        color: SEAT_COLORS[idx],
        pos: setup.pos,
        goal: setup.goal,
        wallsLeft: setup.wallsLeft,
      };
    });

  return {
    ...state,
    players: remaining,
    logs: appendLog(state.logs, `${target.name} dihapus.`),
  };
}

export function updateQuoridorSettings(
  state: QuoridorState,
  maxPlayers: 2 | 4,
): QuoridorState {
  if (state.phase !== 'waiting') return state;
  const trimmed = state.players.slice(0, maxPlayers).map((p, idx) => {
    const setup = getSeatSetup(maxPlayers, idx);
    return {
      ...p,
      seatIndex: idx,
      color: SEAT_COLORS[idx],
      pos: setup.pos,
      goal: setup.goal,
      wallsLeft: setup.wallsLeft,
    };
  });

  return {
    ...state,
    maxPlayers,
    players: trimmed,
  };
}

export function startQuoridorGame(
  state: QuoridorState,
): { state: QuoridorState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Permainan sudah berjalan.' };
  }
  if (state.players.length !== state.maxPlayers) {
    return {
      state,
      error: `Mode ${state.maxPlayers} pemain membutuhkan tepat ${state.maxPlayers} pemain (tambahkan Bot atau tunggu teman).`,
    };
  }

  const readyPlayers = state.players.map((p, idx) => {
    const setup = getSeatSetup(state.maxPlayers, idx);
    return {
      ...p,
      seatIndex: idx,
      color: SEAT_COLORS[idx],
      pos: setup.pos,
      goal: setup.goal,
      wallsLeft: setup.wallsLeft,
    };
  });

  return {
    state: {
      ...state,
      phase: 'playing',
      players: readyPlayers,
      walls: [],
      currentTurnIndex: 0,
      turnNumber: 1,
      lastAction: null,
      winnerId: null,
      logs: appendLog(
        state.logs,
        `Permainan Quoridor ${state.maxPlayers} pemain dimulai! Giliran ${readyPlayers[0].name}.`,
      ),
    },
  };
}

export function resetQuoridorToWaiting(state: QuoridorState): QuoridorState {
  const readyPlayers = state.players.map((p, idx) => {
    const setup = getSeatSetup(state.maxPlayers, idx);
    return {
      ...p,
      seatIndex: idx,
      color: SEAT_COLORS[idx],
      pos: setup.pos,
      goal: setup.goal,
      wallsLeft: setup.wallsLeft,
    };
  });

  return {
    ...state,
    phase: 'waiting',
    players: readyPlayers,
    walls: [],
    currentTurnIndex: 0,
    turnNumber: 1,
    lastAction: null,
    winnerId: null,
    logs: appendLog(state.logs, 'Kembali ke ruang tunggu.'),
  };
}

/**
 * Mengembalikan seluruh petak tujuan yang sah untuk bidak pemain,
 * termasuk langkah normal 1 petak, lompat lurus melewati lawan,
 * dan lompat diagonal jika petak belakang lawan terhalang tembok/tepi/bidak lain.
 */
export function getLegalPawnMoves(
  state: QuoridorState,
  playerId: string,
): QuoridorCoord[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];

  const isOccupied = (r: number, c: number) =>
    state.players.some((p) => p.pos.r === r && p.pos.c === c);

  const moves: QuoridorCoord[] = [];
  const seen = new Set<string>();
  const pushMove = (r: number, c: number) => {
    const k = `${r},${c}`;
    if (!seen.has(k)) {
      seen.add(k);
      moves.push({ r, c });
    }
  };

  for (const d of ORTHO_DIRS) {
    const nr = player.pos.r + d.r;
    const nc = player.pos.c + d.c;
    if (!isCellInBounds(nr, nc)) continue;
    if (isBlockedByWall(state.walls, player.pos.r, player.pos.c, nr, nc)) continue;

    if (!isOccupied(nr, nc)) {
      pushMove(nr, nc);
      continue;
    }

    // Petak sebelah ditempati lawan: cek lompat lurus di belakang lawan
    const jr = nr + d.r;
    const jc = nc + d.c;
    const canJumpStraight =
      isCellInBounds(jr, jc) &&
      !isBlockedByWall(state.walls, nr, nc, jr, jc) &&
      !isOccupied(jr, jc);

    if (canJumpStraight) {
      pushMove(jr, jc);
    } else {
      // Terhalang tembok, tepi papan, atau bidak ke-3 -> boleh lompat diagonal kiri/kanan dari lawan
      const perpDirs: QuoridorCoord[] =
        d.r !== 0
          ? [
              { r: 0, c: -1 },
              { r: 0, c: 1 },
            ]
          : [
              { r: -1, c: 0 },
              { r: 1, c: 0 },
            ];

      for (const p of perpDirs) {
        const dr = nr + p.r;
        const dc = nc + p.c;
        if (
          isCellInBounds(dr, dc) &&
          !isBlockedByWall(state.walls, nr, nc, dr, dc) &&
          !isOccupied(dr, dc)
        ) {
          pushMove(dr, dc);
        }
      }
    }
  }

  return moves;
}

export function validateWallPlacement(
  state: QuoridorState,
  playerId: string,
  r: number,
  c: number,
  orientation: WallOrientation,
): { ok: boolean; reason?: string } {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, reason: 'Pemain tidak ditemukan.' };
  if (player.wallsLeft <= 0) {
    return { ok: false, reason: 'Sisa tembok Anda sudah habis.' };
  }
  if (!isWallInBounds(r, c)) {
    return { ok: false, reason: 'Posisi tembok di luar grid 8×8.' };
  }

  const candidate = {
    id: 'check',
    r,
    c,
    orientation,
    placedByPlayerId: playerId,
  };
  if (hasWallCollision(state.walls, candidate)) {
    return { ok: false, reason: 'Tembok bertabrakan atau menyilang tembok yang sudah ada.' };
  }

  const simulatedWalls = [...state.walls, candidate];
  if (!allPlayersHavePath(state.players, simulatedWalls)) {
    return {
      ok: false,
      reason: 'Pemasangan ditolak: tidak boleh menutup total jalan semua pemain menuju garis finish.',
    };
  }

  return { ok: true };
}

export function applyMovePawn(
  state: QuoridorState,
  playerId: string,
  target: QuoridorCoord,
): { state: QuoridorState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum berjalan.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const legalMoves = getLegalPawnMoves(state, playerId);
  if (!legalMoves.some((m) => m.r === target.r && m.c === target.c)) {
    return { state, error: 'Langkah bidak tidak sah.' };
  }

  const fromPos = activePlayer.pos;
  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, pos: { r: target.r, c: target.c } } : p,
  );
  const nextSeq = (state.lastAction?.seq ?? 0) + 1;
  const reachedFinish = isGoalReached(target, activePlayer.goal);

  const logs = appendLog(
    state.logs,
    reachedFinish
      ? `${activePlayer.name} mencapai garis finish dan MENANG!`
      : `${activePlayer.name} melangkah ke (${target.r + 1},${target.c + 1}).`,
  );

  if (reachedFinish) {
    return {
      state: {
        ...state,
        phase: 'finished',
        players: nextPlayers,
        winnerId: playerId,
        lastAction: {
          seq: nextSeq,
          playerId,
          playerName: activePlayer.name,
          type: 'move',
          fromPos,
          toPos: target,
        },
        logs,
      },
    };
  }

  return {
    state: {
      ...state,
      players: nextPlayers,
      currentTurnIndex: (state.currentTurnIndex + 1) % state.players.length,
      turnNumber: state.turnNumber + 1,
      lastAction: {
        seq: nextSeq,
        playerId,
        playerName: activePlayer.name,
        type: 'move',
        fromPos,
        toPos: target,
      },
      logs,
    },
  };
}

export function applyPlaceWall(
  state: QuoridorState,
  playerId: string,
  r: number,
  c: number,
  orientation: WallOrientation,
): { state: QuoridorState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum berjalan.' };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const check = validateWallPlacement(state, playerId, r, c, orientation);
  if (!check.ok) {
    return { state, error: check.reason };
  }

  const wallId = `w-${state.walls.length + 1}`;
  const newWall = { id: wallId, r, c, orientation, placedByPlayerId: playerId };
  const nextWalls = [...state.walls, newWall];
  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, wallsLeft: p.wallsLeft - 1 } : p,
  );
  const nextSeq = (state.lastAction?.seq ?? 0) + 1;

  return {
    state: {
      ...state,
      players: nextPlayers,
      walls: nextWalls,
      currentTurnIndex: (state.currentTurnIndex + 1) % state.players.length,
      turnNumber: state.turnNumber + 1,
      lastAction: {
        seq: nextSeq,
        playerId,
        playerName: activePlayer.name,
        type: 'wall',
        wallId,
      },
      logs: appendLog(
        state.logs,
        `${activePlayer.name} memasang tembok ${
          orientation === 'H' ? 'Horizontal' : 'Vertikal'
        } di (${r + 1},${c + 1}).`,
      ),
    },
  };
}
