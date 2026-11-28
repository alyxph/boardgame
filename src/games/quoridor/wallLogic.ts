import type { QuoridorWall, WallOrientation } from './types';

export const BOARD_SIZE = 9;
export const WALL_GRID_SIZE = 8;

export function isCellInBounds(r: number, c: number): boolean {
  return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

export function isWallInBounds(r: number, c: number): boolean {
  return r >= 0 && r < WALL_GRID_SIZE && c >= 0 && c < WALL_GRID_SIZE;
}

/**
 * Mengecek apakah kandidat tembok (grid 8x8) bertabrakan/tumpang tindih/menyilang tembok yang ada:
 * - 'H' di (r, c) terlarang jika ada 'H' di (r, c), (r, c-1), (r, c+1), atau 'V' di (r, c).
 * - 'V' di (r, c) terlarang jika ada 'V' di (r, c), (r-1, c), (r+1, c), atau 'H' di (r, c).
 */
export function hasWallCollision(
  walls: readonly QuoridorWall[],
  candidate: { r: number; c: number; orientation: WallOrientation },
): boolean {
  const { r, c, orientation } = candidate;
  for (const w of walls) {
    if (w.r === r && w.c === c) {
      return true;
    }
    if (orientation === 'H' && w.orientation === 'H' && w.r === r) {
      if (w.c === c - 1 || w.c === c + 1) return true;
    }
    if (orientation === 'V' && w.orientation === 'V' && w.c === c) {
      if (w.r === r - 1 || w.r === r + 1) return true;
    }
  }
  return false;
}

/**
 * Mengecek apakah perpindahan ortogonal 1 langkah antara (r1, c1) dan (r2, c2)
 * terhalang oleh tembok Horizontal atau Vertikal.
 */
export function isBlockedByWall(
  walls: readonly QuoridorWall[],
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): boolean {
  const dr = r2 - r1;
  const dc = c2 - c1;
  if (Math.abs(dr) + Math.abs(dc) !== 1) return false;

  // Gerak vertikal: melewati batas antara rTop dan rTop + 1 pada kolom c1
  if (dc === 0) {
    const rTop = Math.min(r1, r2);
    return walls.some(
      (w) =>
        w.orientation === 'H' &&
        w.r === rTop &&
        (w.c === c1 || w.c === c1 - 1),
    );
  }

  // Gerak horizontal: melewati batas antara cLeft dan cLeft + 1 pada baris r1
  const cLeft = Math.min(c1, c2);
  return walls.some(
    (w) =>
      w.orientation === 'V' &&
      w.c === cLeft &&
      (w.r === r1 || w.r === r1 - 1),
  );
}
