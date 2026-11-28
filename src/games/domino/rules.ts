import {
  DOMINO_TEAM_LABELS,
  type DominoHostPlayer,
  type DominoHostState,
  type DominoMode,
  type DominoRoundSummary,
  type DominoSanitizedState,
  type DominoSide,
  type DominoTeam,
  type DominoTile,
  type PlacedDomino,
} from './types';

const BOT_NAMES = ['Bot Bima', 'Bot Citra', 'Bot Doni', 'Bot Eka'];

function appendLog(logs: string[], text: string): string[] {
  return [...logs.slice(-24), text];
}

export function createDominoDeck(): DominoTile[] {
  const tiles: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      tiles.push({ id: `${a}-${b}`, a, b });
    }
  }
  return tiles;
}

export function shuffleTiles<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getTilePips(tile: DominoTile): number {
  return tile.a + tile.b;
}

export function getHandPips(hand: DominoTile[]): number {
  return hand.reduce((sum, tile) => sum + getTilePips(tile), 0);
}

export function formatDominoLabel(tile: DominoTile): string {
  return `[${tile.a}|${tile.b}]`;
}

export function getPlayableSides(
  tile: DominoTile,
  leftEnd: number | null,
  rightEnd: number | null,
): DominoSide[] {
  if (leftEnd === null || rightEnd === null) {
    return ['left'];
  }
  const sides: DominoSide[] = [];
  if (tile.a === leftEnd || tile.b === leftEnd) {
    sides.push('left');
  }
  if (leftEnd !== rightEnd && (tile.a === rightEnd || tile.b === rightEnd)) {
    sides.push('right');
  } else if (
    leftEnd === rightEnd &&
    (tile.a === rightEnd || tile.b === rightEnd) &&
    sides.length > 0
  ) {
    // Jika kedua ujung bernilai sama, sisi kanan tetap dianggap opsi valid jika papan sudah berisi > 0
    sides.push('right');
  }
  return sides;
}

export function hasPlayableTile(
  hand: DominoTile[],
  leftEnd: number | null,
  rightEnd: number | null,
): boolean {
  return hand.some((tile) => getPlayableSides(tile, leftEnd, rightEnd).length > 0);
}

function getBalancedTeamForJoin(players: DominoHostPlayer[]): DominoTeam {
  const blueCount = players.filter((p) => p.team === 'blue').length;
  const greenCount = players.filter((p) => p.team === 'green').length;
  return blueCount <= greenCount ? 'blue' : 'green';
}

function rebalanceTeamsForMode(
  players: DominoHostPlayer[],
  mode: DominoMode,
): DominoHostPlayer[] {
  if (mode === 'solo') {
    return players.map((p, idx) => ({ ...p, team: null, seatIndex: idx }));
  }
  let blueCount = 0;
  let greenCount = 0;
  return players.map((p, idx) => {
    let team: DominoTeam;
    if (p.team === 'blue' && blueCount < 2) {
      team = 'blue';
      blueCount++;
    } else if (p.team === 'green' && greenCount < 2) {
      team = 'green';
      greenCount++;
    } else if (blueCount <= greenCount) {
      team = 'blue';
      blueCount++;
    } else {
      team = 'green';
      greenCount++;
    }
    return { ...p, team, seatIndex: idx };
  });
}

function arrangeSeatsForMatch(
  players: DominoHostPlayer[],
  mode: DominoMode,
): DominoHostPlayer[] {
  if (mode === 'solo') {
    return players.map((p, idx) => ({ ...p, seatIndex: idx }));
  }
  // Susun selang-seling [Biru0, Hijau0, Biru1, Hijau1] agar rekan tim duduk berhadapan (kursi 0 & 2 vs 1 & 3)
  const blues = players.filter((p) => p.team === 'blue');
  const greens = players.filter((p) => p.team === 'green');
  const arranged: DominoHostPlayer[] = [];
  const maxPairs = Math.max(blues.length, greens.length);
  for (let i = 0; i < maxPairs; i++) {
    if (blues[i]) arranged.push(blues[i]);
    if (greens[i]) arranged.push(greens[i]);
  }
  return arranged.map((p, idx) => ({ ...p, seatIndex: idx }));
}

function findHighestDoubleHolder(players: DominoHostPlayer[]): string | null {
  for (let pip = 6; pip >= 0; pip--) {
    const holder = players.find((p) =>
      p.hand.some((t) => t.a === pip && t.b === pip),
    );
    if (holder) return holder.id;
  }
  // Fallback jika semua kartu ganda ada di boneyard (2-3 pemain): cari kartu total pip tertinggi
  let bestPlayerId = players[0]?.id ?? null;
  let bestPip = -1;
  for (const player of players) {
    for (const tile of player.hand) {
      const pips = getTilePips(tile);
      if (pips > bestPip) {
        bestPip = pips;
        bestPlayerId = player.id;
      }
    }
  }
  return bestPlayerId;
}

export function createInitialDominoHostState(
  roomCode: string,
  hostId: string,
  hostName: string,
  mode: DominoMode = 'solo',
  targetScore: number = 100,
): DominoHostState {
  const cleanName = hostName.trim().slice(0, 20) || 'Host';
  return {
    roomCode,
    phase: 'waiting',
    mode,
    targetScore,
    roundNumber: 0,
    players: [
      {
        id: hostId,
        name: cleanName,
        team: mode === 'team2v2' ? 'blue' : null,
        seatIndex: 0,
        isHost: true,
        isBot: false,
        connected: true,
        handCount: 0,
        score: 0,
        hand: [],
      },
    ],
    board: [],
    leftEnd: null,
    rightEnd: null,
    boneyard: [],
    currentTurnPlayerId: null,
    consecutivePasses: 0,
    passedNumbersByPlayer: {},
    teamScores: { blue: 0, green: 0 },
    lastMove: null,
    lastRoundSummary: null,
    winnerPlayerId: null,
    winnerTeam: null,
    logs: [`Room ${roomCode} dibuat oleh ${cleanName}.`],
  };
}

export function joinDominoPlayer(
  state: DominoHostState,
  playerId: string,
  rawName: string,
): { state: DominoHostState; assignedPlayerId: string; error?: string } {
  const cleanName = rawName.trim().slice(0, 20);
  if (!cleanName) {
    return { state, assignedPlayerId: playerId, error: 'Nama pemain tidak boleh kosong.' };
  }

  const byId = state.players.find((p) => p.id === playerId);
  if (byId) {
    const updatedPlayers = state.players.map((p) =>
      p.id === playerId ? { ...p, name: cleanName, connected: true } : p,
    );
    return {
      state: {
        ...state,
        players: updatedPlayers,
        logs: appendLog(state.logs, `${cleanName} terhubung kembali.`),
      },
      assignedPlayerId: playerId,
    };
  }

  const byDisconnectedName = state.players.find(
    (p) => !p.connected && !p.isBot && p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  if (byDisconnectedName) {
    const updatedPlayers = state.players.map((p) =>
      p.id === byDisconnectedName.id ? { ...p, connected: true } : p,
    );
    return {
      state: {
        ...state,
        players: updatedPlayers,
        logs: appendLog(state.logs, `${byDisconnectedName.name} terhubung kembali.`),
      },
      assignedPlayerId: byDisconnectedName.id,
    };
  }

  if (state.phase !== 'waiting') {
    return {
      state,
      assignedPlayerId: playerId,
      error: 'Permainan sudah berjalan. Tidak dapat menambah pemain baru.',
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

  const team = state.mode === 'team2v2' ? getBalancedTeamForJoin(state.players) : null;
  const newPlayer: DominoHostPlayer = {
    id: playerId,
    name: cleanName,
    team,
    seatIndex: state.players.length,
    isHost: false,
    isBot: false,
    connected: true,
    handCount: 0,
    score: 0,
    hand: [],
  };

  return {
    state: {
      ...state,
      players: [...state.players, newPlayer],
      logs: appendLog(state.logs, `${cleanName} bergabung ke room.`),
    },
    assignedPlayerId: playerId,
  };
}

export function markDominoPlayerDisconnected(
  state: DominoHostState,
  playerId: string,
): DominoHostState {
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

export function addDominoBot(
  state: DominoHostState,
): { state: DominoHostState; error?: string } {
  if (state.phase !== 'waiting') {
    return { state, error: 'Bot hanya bisa ditambah saat di ruang tunggu.' };
  }
  if (state.players.length >= 4) {
    return { state, error: 'Room sudah penuh (maksimal 4 pemain).' };
  }

  const usedNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const baseName =
    BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) ??
    `Bot ${state.players.length + 1}`;
  const botId = `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const team = state.mode === 'team2v2' ? getBalancedTeamForJoin(state.players) : null;

  const botPlayer: DominoHostPlayer = {
    id: botId,
    name: baseName,
    team,
    seatIndex: state.players.length,
    isHost: false,
    isBot: true,
    connected: true,
    handCount: 0,
    score: 0,
    hand: [],
  };

  return {
    state: {
      ...state,
      players: [...state.players, botPlayer],
      logs: appendLog(state.logs, `${baseName} ditambahkan.`),
    },
  };
}

export function fillEmptySeatsWithBots(
  state: DominoHostState,
  targetCount: number = 4,
): DominoHostState {
  let next = state;
  const limit = Math.min(4, Math.max(2, targetCount));
  while (next.players.length < limit) {
    const res = addDominoBot(next);
    if (res.error) break;
    next = res.state;
  }
  return next;
}

export function removeDominoBot(state: DominoHostState, botId: string): DominoHostState {
  if (state.phase !== 'waiting') return state;
  const target = state.players.find((p) => p.id === botId && p.isBot);
  if (!target) return state;
  const remaining = state.players
    .filter((p) => p.id !== botId)
    .map((p, idx) => ({ ...p, seatIndex: idx }));
  return {
    ...state,
    players: remaining,
    logs: appendLog(state.logs, `${target.name} dihapus.`),
  };
}

export function toggleDominoPlayerTeam(
  state: DominoHostState,
  playerId: string,
): DominoHostState {
  if (state.phase !== 'waiting' || state.mode !== 'team2v2') return state;
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId
        ? { ...p, team: p.team === 'blue' ? 'green' : 'blue' }
        : p,
    ),
  };
}

export function updateDominoSettings(
  state: DominoHostState,
  settings: { mode?: DominoMode; targetScore?: number },
): DominoHostState {
  if (state.phase !== 'waiting') return state;
  const nextMode = settings.mode ?? state.mode;
  const nextTarget = settings.targetScore ?? state.targetScore;
  const nextPlayers =
    nextMode !== state.mode
      ? rebalanceTeamsForMode(state.players, nextMode)
      : state.players;

  return {
    ...state,
    mode: nextMode,
    targetScore: nextTarget,
    players: nextPlayers,
  };
}

export function canStartDominoGame(state: DominoHostState): {
  ok: boolean;
  reason?: string;
} {
  if (state.mode === 'solo') {
    if (state.players.length < 2) {
      return { ok: false, reason: 'Minimal 2 pemain untuk mode Solo.' };
    }
    return { ok: true };
  }

  if (state.players.length !== 4) {
    return { ok: false, reason: 'Mode Tim 2 vs 2 membutuhkan tepat 4 pemain.' };
  }
  const blueCount = state.players.filter((p) => p.team === 'blue').length;
  const greenCount = state.players.filter((p) => p.team === 'green').length;
  if (blueCount !== 2 || greenCount !== 2) {
    return { ok: false, reason: 'Pembagian tim harus 2 Biru vs 2 Hijau.' };
  }
  return { ok: true };
}

function dealDominoRound(
  baseState: DominoHostState,
  roundNumber: number,
  preferredStarterId: string | null,
): DominoHostState {
  const deck = shuffleTiles(createDominoDeck());
  const arranged = arrangeSeatsForMatch(baseState.players, baseState.mode);
  const dealtPlayers = arranged.map((player, index) => {
    const hand = deck.slice(index * 7, (index + 1) * 7);
    return {
      ...player,
      hand,
      handCount: hand.length,
    };
  });

  const boneyard = deck.slice(dealtPlayers.length * 7);
  const starterId =
    preferredStarterId && dealtPlayers.some((p) => p.id === preferredStarterId)
      ? preferredStarterId
      : findHighestDoubleHolder(dealtPlayers);

  const starterName =
    dealtPlayers.find((p) => p.id === starterId)?.name ?? dealtPlayers[0]?.name ?? 'Pemain';

  return {
    ...baseState,
    phase: 'playing',
    roundNumber,
    players: dealtPlayers,
    board: [],
    leftEnd: null,
    rightEnd: null,
    boneyard,
    currentTurnPlayerId: starterId,
    consecutivePasses: 0,
    passedNumbersByPlayer: {},
    lastMove: null,
    lastRoundSummary: null,
    logs: appendLog(
      baseState.logs,
      `Ronde ${roundNumber} dimulai. Giliran pertama: ${starterName}.`,
    ),
  };
}

export function startDominoMatch(
  state: DominoHostState,
): { state: DominoHostState; error?: string } {
  const check = canStartDominoGame(state);
  if (!check.ok) {
    return { state, error: check.reason };
  }

  const resetScores: DominoHostState = {
    ...state,
    players: state.players.map((p) => ({ ...p, score: 0 })),
    teamScores: { blue: 0, green: 0 },
    winnerPlayerId: null,
    winnerTeam: null,
  };

  return { state: dealDominoRound(resetScores, 1, null) };
}

export function startNextDominoRound(
  state: DominoHostState,
): { state: DominoHostState; error?: string } {
  if (state.phase !== 'round_over') {
    return { state, error: 'Ronde baru hanya dapat dimulai setelah ronde selesai.' };
  }
  const preferredStarter = state.lastRoundSummary?.winnerPlayerId ?? null;
  return { state: dealDominoRound(state, state.roundNumber + 1, preferredStarter) };
}

export function resetDominoToWaiting(state: DominoHostState): DominoHostState {
  return {
    ...state,
    phase: 'waiting',
    roundNumber: 0,
    players: state.players.map((p, idx) => ({
      ...p,
      seatIndex: idx,
      hand: [],
      handCount: 0,
      score: 0,
    })),
    board: [],
    leftEnd: null,
    rightEnd: null,
    boneyard: [],
    currentTurnPlayerId: null,
    consecutivePasses: 0,
    passedNumbersByPlayer: {},
    teamScores: { blue: 0, green: 0 },
    lastMove: null,
    lastRoundSummary: null,
    winnerPlayerId: null,
    winnerTeam: null,
    logs: appendLog(state.logs, 'Kembali ke ruang tunggu.'),
  };
}

function getNextTurnPlayerId(players: DominoHostPlayer[], currentPlayerId: string): string {
  const idx = players.findIndex((p) => p.id === currentPlayerId);
  if (idx === -1) return players[0].id;
  return players[(idx + 1) % players.length].id;
}

function resolveRoundOutcome(
  state: DominoHostState,
  reason: 'domino' | 'deadlock',
  triggerPlayerId: string,
): DominoHostState {
  const playerPips: Record<string, number> = {};
  const revealedHands: Record<string, DominoTile[]> = {};
  for (const player of state.players) {
    playerPips[player.id] = getHandPips(player.hand);
    revealedHands[player.id] = player.hand;
  }

  let winnerPlayerId: string | null = null;
  let winnerTeam: DominoTeam | null = null;
  let pointsAwarded = 0;
  let isDraw = false;
  let teamPips: { blue: number; green: number } | undefined;

  if (state.mode === 'team2v2') {
    const bluePips = state.players
      .filter((p) => p.team === 'blue')
      .reduce((sum, p) => sum + playerPips[p.id], 0);
    const greenPips = state.players
      .filter((p) => p.team === 'green')
      .reduce((sum, p) => sum + playerPips[p.id], 0);
    teamPips = { blue: bluePips, green: greenPips };

    if (reason === 'domino') {
      const winner = state.players.find((p) => p.id === triggerPlayerId);
      winnerPlayerId = triggerPlayerId;
      winnerTeam = winner?.team ?? 'blue';
      pointsAwarded = winnerTeam === 'blue' ? greenPips : bluePips;
    } else if (bluePips < greenPips) {
      winnerTeam = 'blue';
      winnerPlayerId = state.players.find((p) => p.team === 'blue')?.id ?? null;
      pointsAwarded = greenPips;
    } else if (greenPips < bluePips) {
      winnerTeam = 'green';
      winnerPlayerId = state.players.find((p) => p.team === 'green')?.id ?? null;
      pointsAwarded = bluePips;
    } else {
      isDraw = true;
    }
  } else {
    if (reason === 'domino') {
      winnerPlayerId = triggerPlayerId;
      pointsAwarded = state.players
        .filter((p) => p.id !== triggerPlayerId)
        .reduce((sum, p) => sum + playerPips[p.id], 0);
    } else {
      const minPip = Math.min(...state.players.map((p) => playerPips[p.id]));
      const lowestPlayers = state.players.filter((p) => playerPips[p.id] === minPip);
      if (lowestPlayers.length === 1) {
        winnerPlayerId = lowestPlayers[0].id;
        pointsAwarded = state.players
          .filter((p) => p.id !== winnerPlayerId)
          .reduce((sum, p) => sum + playerPips[p.id], 0);
      } else {
        isDraw = true;
      }
    }
  }

  const nextTeamScores = { ...state.teamScores };
  let nextPlayers = state.players;

  if (!isDraw && pointsAwarded > 0) {
    if (state.mode === 'team2v2' && winnerTeam) {
      nextTeamScores[winnerTeam] += pointsAwarded;
    } else if (winnerPlayerId) {
      nextPlayers = state.players.map((p) =>
        p.id === winnerPlayerId ? { ...p, score: p.score + pointsAwarded } : p,
      );
    }
  }

  const summary: DominoRoundSummary = {
    roundNumber: state.roundNumber,
    reason,
    winnerPlayerId,
    winnerTeam,
    pointsAwarded,
    isDraw,
    playerPips,
    teamPips,
    revealedHands,
  };

  let matchWinnerPlayerId: string | null = null;
  let matchWinnerTeam: DominoTeam | null = null;
  if (!isDraw) {
    if (state.mode === 'team2v2' && winnerTeam) {
      if (nextTeamScores[winnerTeam] >= state.targetScore) {
        matchWinnerTeam = winnerTeam;
      }
    } else if (winnerPlayerId) {
      const winnerObj = nextPlayers.find((p) => p.id === winnerPlayerId);
      if (winnerObj && winnerObj.score >= state.targetScore) {
        matchWinnerPlayerId = winnerPlayerId;
      }
    }
  }

  const matchFinished = Boolean(matchWinnerPlayerId || matchWinnerTeam);
  const winnerLabel = isDraw
    ? 'Seri (Deadlock imbang)'
    : state.mode === 'team2v2' && winnerTeam
      ? `${DOMINO_TEAM_LABELS[winnerTeam]} (+${pointsAwarded} poin)`
      : `${nextPlayers.find((p) => p.id === winnerPlayerId)?.name ?? 'Pemain'} (+${pointsAwarded} poin)`;

  return {
    ...state,
    phase: matchFinished ? 'finished' : 'round_over',
    players: nextPlayers,
    teamScores: nextTeamScores,
    currentTurnPlayerId: null,
    lastRoundSummary: summary,
    winnerPlayerId: matchWinnerPlayerId,
    winnerTeam: matchWinnerTeam,
    logs: appendLog(
      state.logs,
      `Ronde ${state.roundNumber} selesai (${reason === 'domino' ? 'Domino' : 'Deadlock'}): ${winnerLabel}.`,
    ),
  };
}

export function applyPlayTile(
  state: DominoHostState,
  playerId: string,
  tileId: string,
  side: DominoSide,
): { state: DominoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }
  if (state.currentTurnPlayerId !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }

  const tile = player.hand.find((t) => t.id === tileId);
  if (!tile) {
    return { state, error: 'Kartu tidak ada di tangan Anda.' };
  }

  let placed: PlacedDomino;
  let nextBoard: PlacedDomino[];
  let nextLeftEnd: number;
  let nextRightEnd: number;

  if (state.board.length === 0 || state.leftEnd === null || state.rightEnd === null) {
    placed = {
      tile,
      leftVal: tile.a,
      rightVal: tile.b,
      isDouble: tile.a === tile.b,
      playedByPlayerId: playerId,
    };
    nextBoard = [placed];
    nextLeftEnd = placed.leftVal;
    nextRightEnd = placed.rightVal;
  } else if (side === 'left') {
    const target = state.leftEnd;
    if (tile.a !== target && tile.b !== target) {
      return { state, error: `Kartu ${formatDominoLabel(tile)} tidak cocok di ujung kiri (${target}).` };
    }
    // Ujung kanan tile menempel pada target (leftEnd papan), ujung kiri baru menjadi angka satunya
    const leftVal = tile.b === target ? tile.a : tile.b;
    const rightVal = target;
    placed = {
      tile,
      leftVal,
      rightVal,
      isDouble: tile.a === tile.b,
      playedByPlayerId: playerId,
    };
    nextBoard = [placed, ...state.board];
    nextLeftEnd = leftVal;
    nextRightEnd = state.rightEnd;
  } else {
    const target = state.rightEnd;
    if (tile.a !== target && tile.b !== target) {
      return { state, error: `Kartu ${formatDominoLabel(tile)} tidak cocok di ujung kanan (${target}).` };
    }
    // Ujung kiri tile menempel pada target (rightEnd papan), ujung kanan baru menjadi angka satunya
    const leftVal = target;
    const rightVal = tile.a === target ? tile.b : tile.a;
    placed = {
      tile,
      leftVal,
      rightVal,
      isDouble: tile.a === tile.b,
      playedByPlayerId: playerId,
    };
    nextBoard = [...state.board, placed];
    nextLeftEnd = state.leftEnd;
    nextRightEnd = rightVal;
  }

  const nextHand = player.hand.filter((t) => t.id !== tileId);
  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, hand: nextHand, handCount: nextHand.length } : p,
  );

  const sideLabel = state.board.length === 0 ? '' : side === 'left' ? ' (Kiri)' : ' (Kanan)';
  const updatedState: DominoHostState = {
    ...state,
    players: nextPlayers,
    board: nextBoard,
    leftEnd: nextLeftEnd,
    rightEnd: nextRightEnd,
    consecutivePasses: 0,
    lastMove: {
      playerId,
      playerName: player.name,
      action: 'play',
      tile,
      side,
    },
    logs: appendLog(
      state.logs,
      `${player.name} menaruh ${formatDominoLabel(tile)}${sideLabel}.`,
    ),
  };

  if (nextHand.length === 0) {
    return { state: resolveRoundOutcome(updatedState, 'domino', playerId) };
  }

  return {
    state: {
      ...updatedState,
      currentTurnPlayerId: getNextTurnPlayerId(nextPlayers, playerId),
    },
  };
}

export function applyDrawTile(
  state: DominoHostState,
  playerId: string,
): { state: DominoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }
  if (state.currentTurnPlayerId !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }

  if (hasPlayableTile(player.hand, state.leftEnd, state.rightEnd)) {
    return { state, error: 'Anda masih memiliki kartu yang bisa dimainkan.' };
  }

  if (state.boneyard.length === 0) {
    return { state, error: 'Tumpukan ambil kartu sudah kosong. Silakan lewati giliran.' };
  }

  const [drawn, ...restBoneyard] = state.boneyard;
  const nextHand = [...player.hand, drawn];
  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, hand: nextHand, handCount: nextHand.length } : p,
  );

  return {
    state: {
      ...state,
      players: nextPlayers,
      boneyard: restBoneyard,
      lastMove: {
        playerId,
        playerName: player.name,
        action: 'draw',
      },
      logs: appendLog(
        state.logs,
        `${player.name} mengambil 1 kartu (sisa tumpukan: ${restBoneyard.length}).`,
      ),
    },
  };
}

export function applyPassTurn(
  state: DominoHostState,
  playerId: string,
): { state: DominoHostState; error?: string } {
  if (state.phase !== 'playing') {
    return { state, error: 'Permainan belum aktif.' };
  }
  if (state.currentTurnPlayerId !== playerId) {
    return { state, error: 'Bukan giliran Anda.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { state, error: 'Pemain tidak ditemukan.' };
  }

  if (hasPlayableTile(player.hand, state.leftEnd, state.rightEnd)) {
    return { state, error: 'Anda masih memiliki kartu yang cocok.' };
  }

  if (state.boneyard.length > 0) {
    return { state, error: 'Masih ada kartu di tumpukan ambil. Ambil kartu terlebih dahulu.' };
  }

  const prevPassed = state.passedNumbersByPlayer[playerId] ?? [];
  const nextPassedSet = new Set(prevPassed);
  if (state.leftEnd !== null) nextPassedSet.add(state.leftEnd);
  if (state.rightEnd !== null) nextPassedSet.add(state.rightEnd);

  const nextConsecutive = state.consecutivePasses + 1;
  const updatedState: DominoHostState = {
    ...state,
    consecutivePasses: nextConsecutive,
    passedNumbersByPlayer: {
      ...state.passedNumbersByPlayer,
      [playerId]: [...nextPassedSet],
    },
    lastMove: {
      playerId,
      playerName: player.name,
      action: 'pass',
    },
    logs: appendLog(state.logs, `${player.name} melewati giliran.`),
  };

  if (nextConsecutive >= state.players.length) {
    return { state: resolveRoundOutcome(updatedState, 'deadlock', playerId) };
  }

  return {
    state: {
      ...updatedState,
      currentTurnPlayerId: getNextTurnPlayerId(state.players, playerId),
    },
  };
}

export function sanitizeDominoStateForPlayer(
  state: DominoHostState,
  playerId: string,
): DominoSanitizedState {
  const me = state.players.find((p) => p.id === playerId);
  return {
    roomCode: state.roomCode,
    phase: state.phase,
    mode: state.mode,
    targetScore: state.targetScore,
    roundNumber: state.roundNumber,
    players: state.players.map(({ hand: _hand, ...pub }) => pub),
    myPlayerId: playerId,
    myHand: me ? me.hand : [],
    board: state.board,
    leftEnd: state.leftEnd,
    rightEnd: state.rightEnd,
    boneyardCount: state.boneyard.length,
    currentTurnPlayerId: state.currentTurnPlayerId,
    consecutivePasses: state.consecutivePasses,
    passedNumbersByPlayer: state.passedNumbersByPlayer,
    teamScores: state.teamScores,
    lastMove: state.lastMove,
    lastRoundSummary: state.lastRoundSummary,
    winnerPlayerId: state.winnerPlayerId,
    winnerTeam: state.winnerTeam,
    logs: state.logs,
  };
}
