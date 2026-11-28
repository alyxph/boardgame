import type {
  QuoridorCoord,
  QuoridorGoal,
  QuoridorPlayer,
  QuoridorState,
  QuoridorWall,
  WallOrientation,
} from './types';
import {
  BOARD_SIZE,
  WALL_GRID_SIZE,
  hasWallCollision,
  isBlockedByWall,
  isCellInBounds,
} from './wallLogic';

const ORTHO_DIRS: readonly QuoridorCoord[] = [
  { r: -1, c: 0 },
  { r: 1, c: 0 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
];

export function isGoalReached(pos: QuoridorCoord, goal: QuoridorGoal): boolean {
  return goal.axis === 'r' ? pos.r === goal.value : pos.c === goal.value;
}

/**
 * BFS jalur terpendek dari start ke garis finish pemain (mengabaikan bidak lain sesuai aturan Quoridor).
 * Mengembalikan daftar koordinat (termasuk start di indeks 0) atau null jika terblokir total.
 */
export function getShortestPath(
  walls: readonly QuoridorWall[],
  start: QuoridorCoord,
  goal: QuoridorGoal,
): QuoridorCoord[] | null {
  if (isGoalReached(start, goal)) return [start];

  const visited = Array.from({ length: BOARD_SIZE }, () =>
    Array<boolean>(BOARD_SIZE).fill(false),
  );
  const parent: (QuoridorCoord | null)[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array<QuoridorCoord | null>(BOARD_SIZE).fill(null),
  );

  const queue: QuoridorCoord[] = [start];
  visited[start.r][start.c] = true;

  while (queue.length > 0) {
    const cur = queue.shift()!;

    for (const d of ORTHO_DIRS) {
      const nr = cur.r + d.r;
      const nc = cur.c + d.c;
      if (!isCellInBounds(nr, nc) || visited[nr][nc]) continue;
      if (isBlockedByWall(walls, cur.r, cur.c, nr, nc)) continue;

      visited[nr][nc] = true;
      parent[nr][nc] = cur;

      if (isGoalReached({ r: nr, c: nc }, goal)) {
        const path: QuoridorCoord[] = [{ r: nr, c: nc }];
        let trace: QuoridorCoord | null = cur;
        while (trace) {
          path.push(trace);
          trace = parent[trace.r][trace.c];
        }
        return path.reverse();
      }

      queue.push({ r: nr, c: nc });
    }
  }

  return null;
}

export function hasPathToGoal(
  walls: readonly QuoridorWall[],
  start: QuoridorCoord,
  goal: QuoridorGoal,
): boolean {
  return getShortestPath(walls, start, goal) !== null;
}

export function allPlayersHavePath(
  players: readonly QuoridorPlayer[],
  walls: readonly QuoridorWall[],
): boolean {
  return players.every((p) => hasPathToGoal(walls, p.pos, p.goal));
}

export type QuoridorBotDecision =
  | { type: 'move'; r: number; c: number }
  | { type: 'wall'; r: number; c: number; orientation: WallOrientation };

/**
 * Memilih langkah Bot AI: gerak mengikuti jarak BFS terpendek ke finish,
 * atau sesekali memasang tembok strategis bila lawan lebih dekat ke garis finish.
 */
export function chooseQuoridorBotAction(
  state: QuoridorState,
  botId: string,
  legalMoves: readonly QuoridorCoord[],
  rng: () => number = Math.random,
): QuoridorBotDecision {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot) {
    return { type: 'move', r: legalMoves[0]?.r ?? 0, c: legalMoves[0]?.c ?? 0 };
  }

  const botPath = getShortestPath(state.walls, bot.pos, bot.goal);
  const botDist = botPath ? botPath.length - 1 : Infinity;

  // Cari lawan dengan jarak terdekat ke finish
  let minOppDist = Infinity;
  for (const opp of state.players) {
    if (opp.id === botId) continue;
    const p = getShortestPath(state.walls, opp.pos, opp.goal);
    const dist = p ? p.length - 1 : Infinity;
    if (dist < minOppDist) {
      minOppDist = dist;
    }
  }

  // Pertimbangkan pasang tembok jika masih punya tembok dan lawan cukup dekat atau unggul
  const shouldConsiderWall =
    bot.wallsLeft > 0 &&
    legalMoves.length > 0 &&
    minOppDist > 0 &&
    (minOppDist <= botDist || minOppDist <= 4) &&
    rng() < 0.48;

  if (shouldConsiderWall) {
    let bestWall: { r: number; c: number; orientation: WallOrientation; gain: number } | null =
      null;

    for (let r = 0; r < WALL_GRID_SIZE; r++) {
      for (let c = 0; c < WALL_GRID_SIZE; c++) {
        for (const orientation of ['H', 'V'] as const) {
          const cand = { id: 'sim', r, c, orientation, placedByPlayerId: botId };
          if (hasWallCollision(state.walls, cand)) continue;

          const nextWalls = [...state.walls, cand];
          const nextBotPath = getShortestPath(nextWalls, bot.pos, bot.goal);
          if (!nextBotPath) continue;

          let nextMinOppDist = Infinity;
          let allValid = true;
          for (const opp of state.players) {
            if (opp.id === botId) continue;
            const oppPath = getShortestPath(nextWalls, opp.pos, opp.goal);
            if (!oppPath) {
              allValid = false;
              break;
            }
            const d = oppPath.length - 1;
            if (d < nextMinOppDist) nextMinOppDist = d;
          }
          if (!allValid) continue;

          const botDelta = nextBotPath.length - 1 - botDist;
          const oppGain = nextMinOppDist - minOppDist;
          const netGain = oppGain - botDelta;
          if (netGain >= 2 && (!bestWall || netGain > bestWall.gain)) {
            bestWall = { r, c, orientation, gain: netGain };
          }
        }
      }
    }

    if (bestWall) {
      return {
        type: 'wall',
        r: bestWall.r,
        c: bestWall.c,
        orientation: bestWall.orientation,
      };
    }
  }

  // Pilih langkah legal yang meminimalkan jarak BFS bot ke finish
  let bestMove = legalMoves[0] ?? bot.pos;
  let bestDist = Infinity;
  for (const mv of legalMoves) {
    if (isGoalReached(mv, bot.goal)) {
      return { type: 'move', r: mv.r, c: mv.c };
    }
    const p = getShortestPath(state.walls, mv, bot.goal);
    const d = p ? p.length - 1 : Infinity;
    if (d < bestDist) {
      bestDist = d;
      bestMove = mv;
    }
  }

  return { type: 'move', r: bestMove.r, c: bestMove.c };
}
