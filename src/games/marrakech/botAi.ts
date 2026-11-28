import {
  BOARD_SIZE,
  computeAssamPath,
  getAllowedDirections,
} from './boardTransitions';
import {
  MARRAKECH_DIE_FACES,
  computeConnectedCluster,
  getAllLegalRugPlacements,
} from './gameEngine';
import type { Direction, MarrakechState, RugPlacement } from './types';

export function chooseBotDirection(
  state: MarrakechState,
  botId: string,
): Direction {
  const { straight, left, right } = getAllowedDirections(state.assam.dir);
  const candidates: Direction[] = [straight, left, right];

  let bestDir: Direction = straight;
  let bestScore = Infinity;

  for (const dir of candidates) {
    let totalExpectedRent = 0;
    const hypotheticalStart = { ...state.assam, dir };

    for (const face of MARRAKECH_DIE_FACES) {
      const path = computeAssamPath(hypotheticalStart, face);
      const landed = path[path.length - 1];
      const cell = state.board[landed.r][landed.c];

      if (cell && cell.ownerId !== botId) {
        const owner = state.players.find((p) => p.id === cell.ownerId);
        if (owner && !owner.eliminated) {
          const cluster = computeConnectedCluster(state.board, landed, owner.id);
          totalExpectedRent += cluster.length;
        }
      } else if (cell && cell.ownerId === botId) {
        totalExpectedRent -= 0.4;
      }
    }

    if (totalExpectedRent < bestScore) {
      bestScore = totalExpectedRent;
      bestDir = dir;
    }
  }

  return bestDir;
}

export function chooseBotRugPlacement(
  state: MarrakechState,
  botId: string,
): RugPlacement | null {
  const placements = getAllLegalRugPlacements(state.board, state.assam);
  if (placements.length === 0) return null;

  let bestPlacement = placements[0];
  let bestScore = -Infinity;

  for (const p of placements) {
    let score = 0;
    const cells = [p.cell1, p.cell2];

    for (const c of cells) {
      const existing = state.board[c.r][c.c];
      if (!existing) {
        score += 3;
      } else if (existing.ownerId !== botId) {
        const oppCluster = computeConnectedCluster(state.board, c, existing.ownerId);
        score += 4 + oppCluster.length * 0.6;
      } else {
        // Menimpa karpet sendiri kurang efisien
        score -= 4;
      }

      // Bonus jika terhubung dengan karpet sendiri di sekitar
      const neighbors = [
        { r: c.r - 1, c: c.c },
        { r: c.r + 1, c: c.c },
        { r: c.r, c: c.c - 1 },
        { r: c.r, c: c.c + 1 },
      ];
      for (const n of neighbors) {
        if (n.r < 0 || n.r >= BOARD_SIZE || n.c < 0 || n.c >= BOARD_SIZE) continue;
        const nc = state.board[n.r][n.c];
        if (nc && nc.ownerId === botId) {
          score += 2.2;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestPlacement = p;
    }
  }

  return bestPlacement;
}
