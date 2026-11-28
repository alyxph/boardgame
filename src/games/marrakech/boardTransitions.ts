import type { AssamPosition, Direction } from './types';

export const BOARD_SIZE = 7;

const OPPOSITE_DIRECTION: Record<Direction, Direction> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

const LEFT_TURN: Record<Direction, Direction> = {
  UP: 'LEFT',
  LEFT: 'DOWN',
  DOWN: 'RIGHT',
  RIGHT: 'UP',
};

const RIGHT_TURN: Record<Direction, Direction> = {
  UP: 'RIGHT',
  RIGHT: 'DOWN',
  DOWN: 'LEFT',
  LEFT: 'UP',
};

// Pemetaan pasangan U-turn tepi atas/kiri (1<->2, 3<->4, 5<->6)
const TOP_LEFT_PAIR: Record<number, number> = {
  1: 2,
  2: 1,
  3: 4,
  4: 3,
  5: 6,
  6: 5,
};

// Pemetaan pasangan U-turn tepi bawah/kanan (0<->1, 2<->3, 4<->5)
const BOTTOM_RIGHT_PAIR: Record<number, number> = {
  0: 1,
  1: 0,
  2: 3,
  3: 2,
  4: 5,
  5: 4,
};

export function isOppositeDirection(a: Direction, b: Direction): boolean {
  return OPPOSITE_DIRECTION[a] === b;
}

export function getAllowedDirections(currentDir: Direction): {
  straight: Direction;
  left: Direction;
  right: Direction;
} {
  return {
    straight: currentDir,
    left: LEFT_TURN[currentDir],
    right: RIGHT_TURN[currentDir],
  };
}

/**
 * Menggerakkan Assam tepat 1 petak sesuai grid 7x7 dan jalur lengkung tepi Marrakech.
 * Setiap lintasan lengkung di tepi papan memakan 1 langkah dadu lalu masuk kembali ke tepi.
 */
export function stepAssamOnce(pos: AssamPosition): AssamPosition {
  const { r, c, dir } = pos;

  if (dir === 'UP') {
    if (r > 0) return { r: r - 1, c, dir: 'UP' };
    if (c === 0) return { r: 0, c: 0, dir: 'RIGHT' };
    return { r: 0, c: TOP_LEFT_PAIR[c], dir: 'DOWN' };
  }

  if (dir === 'LEFT') {
    if (c > 0) return { r, c: c - 1, dir: 'LEFT' };
    if (r === 0) return { r: 0, c: 0, dir: 'DOWN' };
    return { r: TOP_LEFT_PAIR[r], c: 0, dir: 'RIGHT' };
  }

  if (dir === 'DOWN') {
    if (r < BOARD_SIZE - 1) return { r: r + 1, c, dir: 'DOWN' };
    if (c === BOARD_SIZE - 1) return { r: 6, c: 6, dir: 'LEFT' };
    return { r: 6, c: BOTTOM_RIGHT_PAIR[c], dir: 'UP' };
  }

  // dir === 'RIGHT'
  if (c < BOARD_SIZE - 1) return { r, c: c + 1, dir: 'RIGHT' };
  if (r === BOARD_SIZE - 1) return { r: 6, c: 6, dir: 'UP' };
  return { r: BOTTOM_RIGHT_PAIR[r], c: 6, dir: 'LEFT' };
}

/**
 * Menghasilkan daftar posisi langkah demi langkah sebanyak `steps` langkah dadu.
 */
export function computeAssamPath(start: AssamPosition, steps: number): AssamPosition[] {
  const path: AssamPosition[] = [];
  let current = start;
  for (let i = 0; i < steps; i++) {
    current = stepAssamOnce(current);
    path.push(current);
  }
  return path;
}
