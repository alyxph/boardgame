import type { BoardCell, Coord, Direction, SequenceLine, TeamColor } from '../types/game';
import { BOARD_SIZE, isCornerCell } from './boardLayout';

interface DirectionSpec {
  dir: Direction;
  dr: number;
  dc: number;
}

const DIRECTIONS: readonly DirectionSpec[] = [
  { dir: 'H', dr: 0, dc: 1 },
  { dir: 'V', dr: 1, dc: 0 },
  { dir: 'D1', dr: 1, dc: 1 },
  { dir: 'D2', dr: 1, dc: -1 },
];

function coordKey(c: Coord): string {
  return `${c.row},${c.col}`;
}

export function getLineKey(dir: Direction, row: number, col: number): string {
  switch (dir) {
    case 'H':
      return `H:${row}`;
    case 'V':
      return `V:${col}`;
    case 'D1':
      return `D1:${row - col}`;
    case 'D2':
      return `D2:${row + col}`;
  }
}

function isOwnedOrCorner(board: BoardCell[][], row: number, col: number, team: TeamColor): boolean {
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return false;
  if (isCornerCell(row, col)) return true;
  return board[row][col].chip === team;
}

function sharedCellCount(a: readonly Coord[], b: readonly Coord[]): number {
  const setA = new Set(a.map(coordKey));
  let count = 0;
  for (const cell of b) {
    if (setA.has(coordKey(cell))) count++;
  }
  return count;
}

/**
 * Aturan resmi kompatibilitas dua Sequence untuk tim yang sama:
 * - Jika berada pada garis lurus yang sama (collinear): tidak boleh berbagi kotak sama sekali
 *   (deret 6-9 chip = 1 Sequence; hanya deret penuh 10 chip = 2 Sequence).
 * - Jika berada pada garis berbeda (berpotongan atau sejajar): boleh berbagi maksimal 1 chip/kotak.
 */
export function areSequencesCompatible(a: Pick<SequenceLine, 'lineKey' | 'cells'>, b: Pick<SequenceLine, 'lineKey' | 'cells'>): boolean {
  const overlap = sharedCellCount(a.cells, b.cells);
  if (a.lineKey === b.lineKey) {
    return overlap === 0;
  }
  return overlap <= 1;
}

/**
 * Mengambil seluruh koordinat pada 1 garis yang melewati (row, col) untuk arah tertentu, terurut dari ujung ke ujung.
 */
function getFullLineCoords(dir: DirectionSpec, row: number, col: number): Coord[] {
  let r = row;
  let c = col;
  while (
    r - dir.dr >= 0 &&
    r - dir.dr < BOARD_SIZE &&
    c - dir.dc >= 0 &&
    c - dir.dc < BOARD_SIZE
  ) {
    r -= dir.dr;
    c -= dir.dc;
  }

  const coords: Coord[] = [];
  while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
    coords.push({ row: r, col: c });
    r += dir.dr;
    c += dir.dc;
  }
  return coords;
}

interface CandidateSequence {
  direction: Direction;
  lineKey: string;
  cells: Coord[];
}

function makeSequenceLine(team: TeamColor, candidate: CandidateSequence, index: number): SequenceLine {
  const first = candidate.cells[0];
  const last = candidate.cells[candidate.cells.length - 1];
  return {
    id: `${team}-${candidate.lineKey}-${first.row},${first.col}-${last.row},${last.col}-${index}`,
    team,
    cells: candidate.cells,
    direction: candidate.direction,
    lineKey: candidate.lineKey,
  };
}

/**
 * Memperbarui daftar Sequence milik seluruh tim setelah `team` menempatkan chip di `(placedRow, placedCol)`.
 * Menjaga seluruh Sequence yang sudah terkunci sebelumnya, serta menangani:
 * - Pembentukan 1 atau 2 Sequence sekaligus dalam 1 langkah
 * - Batas maksimal 1 kotak yang dipakai ulang antar 2 Sequence berbeda garis
 * - Deret lurus 6–9 chip tetap dihitung 1 Sequence
 * - Deret lurus 10 chip penuh dihitung 2 Sequence (termasuk jika 5 chip tengah sudah terkunci sebelumnya)
 */
export function detectSequencesAfterPlacement(
  board: BoardCell[][],
  existingSequences: readonly SequenceLine[],
  team: TeamColor,
  placedRow: number,
  placedCol: number,
  maxSequences: number,
): { sequences: SequenceLine[]; newlyFormedCount: number } {
  const otherTeamSeqs = existingSequences.filter((s) => s.team !== team);
  let teamSeqs = existingSequences.filter((s) => s.team === team);
  const initialCount = teamSeqs.length;

  if (teamSeqs.length >= maxSequences) {
    return { sequences: [...existingSequences], newlyFormedCount: 0 };
  }

  // 1. Cek khusus deret lurus penuh 10 kotak yang melewati (placedRow, placedCol)
  // Jika sudah ada 1 Sequence pada garis 10 kotak yang sama (misal posisi 2..6),
  // melengkapi seluruh 10 kotak (0..9) memperbarui garis itu menjadi [0..4] dan [5..9] (2 Sequence).
  for (const spec of DIRECTIONS) {
    if (teamSeqs.length >= maxSequences) break;
    const lineCoords = getFullLineCoords(spec, placedRow, placedCol);
    if (lineCoords.length !== BOARD_SIZE) continue;

    const allOwned = lineCoords.every((pt) => isOwnedOrCorner(board, pt.row, pt.col, team));
    if (!allOwned) continue;

    const lineKey = getLineKey(spec.dir, placedRow, placedCol);
    const sameLineExisting = teamSeqs.filter((s) => s.lineKey === lineKey);
    const otherLineExisting = teamSeqs.filter((s) => s.lineKey !== lineKey);

    if (sameLineExisting.length < 2) {
      const firstHalf: CandidateSequence = {
        direction: spec.dir,
        lineKey,
        cells: lineCoords.slice(0, 5),
      };
      const secondHalf: CandidateSequence = {
        direction: spec.dir,
        lineKey,
        cells: lineCoords.slice(5, 10),
      };

      const firstCompatible = otherLineExisting.every((s) =>
        areSequencesCompatible(s, firstHalf),
      );
      const secondCompatible = otherLineExisting.every((s) =>
        areSequencesCompatible(s, secondHalf),
      );

      if (firstCompatible && secondCompatible) {
        const updatedTeamSeqs = [
          ...otherLineExisting,
          makeSequenceLine(team, firstHalf, otherLineExisting.length),
          makeSequenceLine(team, secondHalf, otherLineExisting.length + 1),
        ];
        teamSeqs = Number.isFinite(maxSequences)
          ? updatedTeamSeqs.slice(0, maxSequences)
          : updatedTeamSeqs;
      }
    }
  }

  if (teamSeqs.length >= maxSequences) {
    return {
      sequences: [...otherTeamSeqs, ...teamSeqs],
      newlyFormedCount: Math.max(0, teamSeqs.length - initialCount),
    };
  }

  // 2. Kumpulkan seluruh kandidat 5 kotak berturut-turut di 4 garis yang melewati (placedRow, placedCol)
  const candidates: CandidateSequence[] = [];
  for (const spec of DIRECTIONS) {
    const lineCoords = getFullLineCoords(spec, placedRow, placedCol);
    if (lineCoords.length < 5) continue;

    const lineKey = getLineKey(spec.dir, placedRow, placedCol);
    for (let start = 0; start <= lineCoords.length - 5; start++) {
      const window = lineCoords.slice(start, start + 5);
      if (window.every((pt) => isOwnedOrCorner(board, pt.row, pt.col, team))) {
        candidates.push({
          direction: spec.dir,
          lineKey,
          cells: window,
        });
      }
    }
  }

  // Filter kandidat yang kompatibel dengan semua Sequence yang sudah dimiliki tim ini
  const validCandidates = candidates.filter((cand) =>
    teamSeqs.every((existing) => areSequencesCompatible(existing, cand)),
  );

  if (validCandidates.length === 0) {
    return {
      sequences: [...otherTeamSeqs, ...teamSeqs],
      newlyFormedCount: Math.max(0, teamSeqs.length - initialCount),
    };
  }

  // Utamakan kandidat yang memuat kotak yang baru diletakkan (lebih natural secara visual saat mengunci)
  const placedKey = `${placedRow},${placedCol}`;
  validCandidates.sort((a, b) => {
    const aHas = a.cells.some((c) => coordKey(c) === placedKey) ? 0 : 1;
    const bHas = b.cells.some((c) => coordKey(c) === placedKey) ? 0 : 1;
    return aHas - bHas;
  });

  const needed = Number.isFinite(maxSequences)
    ? maxSequences - teamSeqs.length
    : validCandidates.length;

  // Kelompokkan per lineKey (maks 4 arah) lalu pilih himpunan kandidat maksimal yang saling kompatibel
  const groupMap = new Map<string, CandidateSequence[]>();
  for (const cand of validCandidates) {
    const list = groupMap.get(cand.lineKey);
    if (list) list.push(cand);
    else groupMap.set(cand.lineKey, [cand]);
  }
  const groups = [...groupMap.values()];

  let bestChosen: CandidateSequence[] = [];
  let bestPlacedHits = -1;

  const search = (groupIdx: number, chosen: CandidateSequence[], placedHits: number) => {
    if (
      chosen.length > bestChosen.length ||
      (chosen.length === bestChosen.length && placedHits > bestPlacedHits)
    ) {
      bestChosen = [...chosen];
      bestPlacedHits = placedHits;
    }
    if (chosen.length >= needed || groupIdx >= groups.length) return;
    if (chosen.length + (groups.length - groupIdx) < bestChosen.length) return;

    for (const cand of groups[groupIdx]) {
      if (chosen.every((prev) => areSequencesCompatible(prev, cand))) {
        chosen.push(cand);
        const hasPlaced = cand.cells.some((c) => coordKey(c) === placedKey) ? 1 : 0;
        search(groupIdx + 1, chosen, placedHits + hasPlaced);
        chosen.pop();
        if (bestChosen.length >= needed && bestPlacedHits >= needed) return;
      }
    }

    search(groupIdx + 1, chosen, placedHits);
  };

  search(0, [], 0);

  const appended = bestChosen.map((cand, idx) =>
    makeSequenceLine(team, cand, teamSeqs.length + idx),
  );
  teamSeqs = [...teamSeqs, ...appended];

  return {
    sequences: [...otherTeamSeqs, ...teamSeqs],
    newlyFormedCount: Math.max(0, teamSeqs.length - initialCount),
  };
}

/**
 * Mengembalikan salinan papan dengan flag `locked` disinkronkan dengan seluruh Sequence aktif.
 * Kotak sudut FREE tidak perlu chip maupun locked.
 */
export function applySequenceLocksToBoard(
  board: BoardCell[][],
  sequences: readonly SequenceLine[],
): BoardCell[][] {
  const lockedCoords = new Set<string>();
  for (const seq of sequences) {
    for (const cell of seq.cells) {
      if (!isCornerCell(cell.row, cell.col)) {
        lockedCoords.add(coordKey(cell));
      }
    }
  }

  return board.map((row) =>
    row.map((cell) => ({
      ...cell,
      locked: cell.chip !== null && lockedCoords.has(coordKey(cell)),
    })),
  );
}
