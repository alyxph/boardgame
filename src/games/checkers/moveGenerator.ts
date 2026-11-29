import type {
  BoardGrid,
  CapturePath,
  CheckersMoveStep,
  CheckersPiece,
  CheckersSettings,
  CheckersState,
  CheckersVariant,
  Coord,
  MultiJumpLock,
  PieceColor,
} from './types';

const ALL_DIAGONALS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export function getBoardSize(variant: CheckersVariant): number {
  return variant === 'international10' ? 10 : 8;
}

export function isDraughtsVariant(variant: CheckersVariant): boolean {
  return variant === 'brazilian8' || variant === 'international10';
}

export function isDarkSquare(row: number, col: number): boolean {
  // Dengan baris 0 di atas (sisi Hitam) dan baris size-1 di bawah (sisi Putih),
  // sudut kanan bawah (size-1, size-1) selalu terang karena (row + col) genap -> 0.
  return (row + col) % 2 === 1;
}

export function isPromotionRow(color: PieceColor, row: number, boardSize: number): boolean {
  return color === 'white' ? row === 0 : row === boardSize - 1;
}

export function oppositeColor(color: PieceColor): PieceColor {
  return color === 'black' ? 'white' : 'black';
}

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.row === b.row && a.col === b.col;
}

export function coordKey(c: Coord): string {
  return `${c.row},${c.col}`;
}

export function coordToAlgebraic(coord: Coord, boardSize: number): string {
  const file = String.fromCharCode(97 + coord.col);
  const rank = boardSize - coord.row;
  return `${file}${rank}`;
}

export function createInitialBoard(variant: CheckersVariant): BoardGrid {
  const size = getBoardSize(variant);
  const fillRows = size === 10 ? 4 : 3;
  const board: BoardGrid = Array.from({ length: size }, () =>
    Array<CheckersPiece | null>(size).fill(null),
  );

  let blackIdx = 1;
  let whiteIdx = 1;

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!isDarkSquare(row, col)) continue;
      if (row < fillRows) {
        board[row][col] = {
          id: `b-${blackIdx++}`,
          color: 'black',
          isKing: false,
        };
      } else if (row >= size - fillRows) {
        board[row][col] = {
          id: `w-${whiteIdx++}`,
          color: 'white',
          isKing: false,
        };
      }
    }
  }

  return board;
}

export function cloneBoard(board: BoardGrid): BoardGrid {
  return board.map((row) =>
    row.map((cell) => (cell ? { ...cell } : null)),
  );
}

function inBounds(row: number, col: number, size: number): boolean {
  return row >= 0 && row < size && col >= 0 && col < size;
}

function getForwardRowDelta(color: PieceColor): number {
  return color === 'black' ? 1 : -1;
}

function hasCoord(list: readonly Coord[], target: Coord): boolean {
  return list.some((c) => c.row === target.row && c.col === target.col);
}

function getSimpleMoveStepsForPiece(
  board: BoardGrid,
  pos: Coord,
  piece: CheckersPiece,
): CheckersMoveStep[] {
  const size = board.length;
  const steps: CheckersMoveStep[] = [];
  const rowDeltaForward = getForwardRowDelta(piece.color);

  if (piece.isKing) {
    for (const [dr, dc] of ALL_DIAGONALS) {
      const nr = pos.row + dr;
      const nc = pos.col + dc;
      if (inBounds(nr, nc, size) && !board[nr][nc]) {
        steps.push({
          from: pos,
          to: { row: nr, col: nc },
          captured: null,
          promotesOnStep: false,
        });
      }
    }
    return steps;
  }

  for (const dc of [-1, 1] as const) {
    const nr = pos.row + rowDeltaForward;
    const nc = pos.col + dc;
    if (inBounds(nr, nc, size) && !board[nr][nc]) {
      steps.push({
        from: pos,
        to: { row: nr, col: nc },
        captured: null,
        promotesOnStep: isPromotionRow(piece.color, nr, size),
      });
    }
  }
  return steps;
}

function getFlyingKingSimpleSteps(board: BoardGrid, pos: Coord): CheckersMoveStep[] {
  const size = board.length;
  const steps: CheckersMoveStep[] = [];

  for (const [dr, dc] of ALL_DIAGONALS) {
    let nr = pos.row + dr;
    let nc = pos.col + dc;
    while (inBounds(nr, nc, size) && !board[nr][nc]) {
      steps.push({
        from: pos,
        to: { row: nr, col: nc },
        captured: null,
        promotesOnStep: false,
      });
      nr += dr;
      nc += dc;
    }
  }

  return steps;
}

function getClassicCaptureStepsForPiece(
  board: BoardGrid,
  pos: Coord,
  piece: CheckersPiece,
  alreadyCaptured: readonly Coord[],
): CheckersMoveStep[] {
  const size = board.length;
  const opponent = oppositeColor(piece.color);
  const forwardDr = getForwardRowDelta(piece.color);
  const dirs = piece.isKing
    ? ALL_DIAGONALS
    : ([[forwardDr, -1], [forwardDr, 1]] as const);

  const steps: CheckersMoveStep[] = [];
  for (const [dr, dc] of dirs) {
    const midR = pos.row + dr;
    const midC = pos.col + dc;
    const landR = pos.row + dr * 2;
    const landC = pos.col + dc * 2;
    if (!inBounds(landR, landC, size)) continue;

    const midPiece = board[midR][midC];
    if (
      !midPiece ||
      midPiece.color !== opponent ||
      hasCoord(alreadyCaptured, { row: midR, col: midC })
    ) {
      continue;
    }
    if (board[landR][landC] !== null) continue;

    steps.push({
      from: pos,
      to: { row: landR, col: landC },
      captured: { row: midR, col: midC },
      promotesOnStep: !piece.isKing && isPromotionRow(piece.color, landR, size),
    });
  }

  return steps;
}

/**
 * Menghasilkan langkah tangkap 1-hop untuk varian Draughts (Bidak biasa tangkap 4 arah;
 * Raja Terbang meluncur dan mendarat di petak kosong mana pun setelah bidak lawan).
 */
function getDraughtsSingleCaptureHops(
  board: BoardGrid,
  pos: Coord,
  piece: CheckersPiece,
  alreadyCaptured: readonly Coord[],
): CheckersMoveStep[] {
  const size = board.length;
  const opponent = oppositeColor(piece.color);
  const hops: CheckersMoveStep[] = [];

  if (!piece.isKing) {
    for (const [dr, dc] of ALL_DIAGONALS) {
      const midR = pos.row + dr;
      const midC = pos.col + dc;
      const landR = pos.row + dr * 2;
      const landC = pos.col + dc * 2;
      if (!inBounds(landR, landC, size)) continue;

      const midPiece = board[midR][midC];
      if (
        !midPiece ||
        midPiece.color !== opponent ||
        hasCoord(alreadyCaptured, { row: midR, col: midC })
      ) {
        continue;
      }
      if (board[landR][landC] !== null) continue;

      hops.push({
        from: pos,
        to: { row: landR, col: landC },
        captured: { row: midR, col: midC },
        promotesOnStep: false,
      });
    }
    return hops;
  }

  for (const [dr, dc] of ALL_DIAGONALS) {
    let r = pos.row + dr;
    let c = pos.col + dc;
    while (inBounds(r, c, size) && board[r][c] === null) {
      r += dr;
      c += dc;
    }
    if (!inBounds(r, c, size)) continue;

    const target = board[r][c];
    const targetCoord: Coord = { row: r, col: c };
    if (
      !target ||
      target.color !== opponent ||
      hasCoord(alreadyCaptured, targetCoord)
    ) {
      continue;
    }

    let landR = r + dr;
    let landC = c + dc;
    while (inBounds(landR, landC, size) && board[landR][landC] === null) {
      hops.push({
        from: pos,
        to: { row: landR, col: landC },
        captured: targetCoord,
        promotesOnStep: false,
      });
      landR += dr;
      landC += dc;
    }
  }

  return hops;
}

function findDraughtsCapturePathsFrom(
  board: BoardGrid,
  origin: Coord,
  piece: CheckersPiece,
  alreadyCaptured: readonly Coord[],
): CapturePath[] {
  const hops = getDraughtsSingleCaptureHops(board, origin, piece, alreadyCaptured);
  if (hops.length === 0) return [];

  const size = board.length;
  const results: CapturePath[] = [];

  for (const hop of hops) {
    const nextCaptured = hop.captured
      ? [...alreadyCaptured, hop.captured]
      : [...alreadyCaptured];

    // Selama rantai lompatan Draughts, bidak asal tetap berpindah posisi di papan sementara
    // namun bidak lawan yang sudah dilompati tetap berada di tempat (penghalang & tidak bisa dilompati 2x).
    const simBoard = cloneBoard(board);
    simBoard[origin.row][origin.col] = null;
    simBoard[hop.to.row][hop.to.col] = { ...piece };

    const continuations = findDraughtsCapturePathsFrom(
      simBoard,
      hop.to,
      piece,
      nextCaptured,
    );

    if (continuations.length === 0) {
      const finishedStep: CheckersMoveStep = {
        ...hop,
        promotesOnStep:
          !piece.isKing && isPromotionRow(piece.color, hop.to.row, size),
      };
      results.push({
        steps: [finishedStep],
        capturedCoords: hop.captured ? [hop.captured] : [],
      });
    } else {
      for (const cont of continuations) {
        results.push({
          steps: [hop, ...cont.steps],
          capturedCoords: hop.captured
            ? [hop.captured, ...cont.capturedCoords]
            : cont.capturedCoords,
        });
      }
    }
  }

  return results;
}

function collectPlayerPieceCoords(board: BoardGrid, color: PieceColor): Coord[] {
  const coords: Coord[] = [];
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[r].length; c++) {
      const p = board[r][c];
      if (p && p.color === color) {
        coords.push({ row: r, col: c });
      }
    }
  }
  return coords;
}

/**
 * Mengembalikan seluruh langkah 1-step legal pada posisi saat ini sesuai varian aturan.
 * Jika sedang berada di tengah rantai multi-jump, hanya mengembalikan lanjutan lompatan untuk bidak yang terkunci.
 */
export function getLegalStepsForBoard(
  board: BoardGrid,
  color: PieceColor,
  settings: CheckersSettings,
  multiJump: MultiJumpLock | null = null,
): CheckersMoveStep[] {
  const draughts = isDraughtsVariant(settings.variant);

  if (multiJump) {
    const lockedPiece = board[multiJump.piecePos.row]?.[multiJump.piecePos.col];
    if (!lockedPiece || lockedPiece.color !== color) return [];

    if (!draughts) {
      return getClassicCaptureStepsForPiece(
        board,
        multiJump.piecePos,
        lockedPiece,
        multiJump.capturedCoords,
      );
    }

    const paths = findDraughtsCapturePathsFrom(
      board,
      multiJump.piecePos,
      lockedPiece,
      multiJump.capturedCoords,
    );
    return settings.forcedCapture
      ? filterBestCaptureFirstSteps(paths)
      : dedupeFirstSteps(paths);
  }

  const pieceCoords = collectPlayerPieceCoords(board, color);

  if (!draughts) {
    const captureSteps: CheckersMoveStep[] = [];
    for (const pos of pieceCoords) {
      const piece = board[pos.row][pos.col]!;
      captureSteps.push(...getClassicCaptureStepsForPiece(board, pos, piece, []));
    }
    if (settings.forcedCapture && captureSteps.length > 0) {
      return captureSteps;
    }

    const simpleSteps: CheckersMoveStep[] = [];
    for (const pos of pieceCoords) {
      const piece = board[pos.row][pos.col]!;
      simpleSteps.push(...getSimpleMoveStepsForPiece(board, pos, piece));
    }
    return [...captureSteps, ...simpleSteps];
  }

  // Draughts: Majority Capture (wajib jalur dengan jumlah tangkapan maksimal)
  const allCapturePaths: CapturePath[] = [];
  for (const pos of pieceCoords) {
    const piece = board[pos.row][pos.col]!;
    allCapturePaths.push(...findDraughtsCapturePathsFrom(board, pos, piece, []));
  }

  if (allCapturePaths.length > 0) {
    if (settings.forcedCapture) {
      return filterBestCaptureFirstSteps(allCapturePaths);
    }

    const simpleSteps: CheckersMoveStep[] = [];
    for (const pos of pieceCoords) {
      const piece = board[pos.row][pos.col]!;
      simpleSteps.push(
        ...(piece.isKing
          ? getFlyingKingSimpleSteps(board, pos)
          : getSimpleMoveStepsForPiece(board, pos, piece)),
      );
    }
    return [...dedupeFirstSteps(allCapturePaths), ...simpleSteps];
  }

  const simpleSteps: CheckersMoveStep[] = [];
  for (const pos of pieceCoords) {
    const piece = board[pos.row][pos.col]!;
    simpleSteps.push(
      ...(piece.isKing
        ? getFlyingKingSimpleSteps(board, pos)
        : getSimpleMoveStepsForPiece(board, pos, piece)),
    );
  }
  return simpleSteps;
}

function dedupeFirstSteps(paths: CapturePath[]): CheckersMoveStep[] {
  const seen = new Set<string>();
  const firstSteps: CheckersMoveStep[] = [];
  for (const p of paths) {
    const step = p.steps[0];
    if (!step) continue;
    const key = `${coordKey(step.from)}->${coordKey(step.to)}`;
    if (!seen.has(key)) {
      seen.add(key);
      firstSteps.push(step);
    }
  }
  return firstSteps;
}

function filterBestCaptureFirstSteps(paths: CapturePath[]): CheckersMoveStep[] {
  if (paths.length === 0) return [];
  let maxLen = 0;
  for (const p of paths) {
    if (p.capturedCoords.length > maxLen) {
      maxLen = p.capturedCoords.length;
    }
  }

  return dedupeFirstSteps(
    paths.filter((p) => p.capturedCoords.length === maxLen),
  );
}

export function getLegalStepsForState(state: CheckersState): CheckersMoveStep[] {
  if (state.phase !== 'playing') return [];
  return getLegalStepsForBoard(
    state.board,
    state.currentTurn,
    state.settings,
    state.multiJump,
  );
}

export function getMovablePieceCoords(state: CheckersState): Coord[] {
  const steps = getLegalStepsForState(state);
  const seen = new Set<string>();
  const coords: Coord[] = [];
  for (const s of steps) {
    const k = coordKey(s.from);
    if (!seen.has(k)) {
      seen.add(k);
      coords.push(s.from);
    }
  }
  return coords;
}

export function hasForcedCapture(state: CheckersState): boolean {
  if (!state.settings.forcedCapture && !state.multiJump) return false;
  const steps = getLegalStepsForState(state);
  return steps.length > 0 && steps.every((s) => s.captured !== null);
}

function findClassicCapturePathsFrom(
  board: BoardGrid,
  origin: Coord,
  piece: CheckersPiece,
  alreadyCaptured: readonly Coord[],
): CapturePath[] {
  const hops = getClassicCaptureStepsForPiece(board, origin, piece, alreadyCaptured);
  if (hops.length === 0) return [];

  const results: CapturePath[] = [];
  for (const hop of hops) {
    const simBoard = cloneBoard(board);
    simBoard[origin.row][origin.col] = null;
    if (hop.captured) {
      simBoard[hop.captured.row][hop.captured.col] = null;
    }

    // Klasik: promosi jadi Raja langsung mengakhiri giliran
    if (hop.promotesOnStep) {
      simBoard[hop.to.row][hop.to.col] = { ...piece, isKing: true };
      results.push({
        steps: [hop],
        capturedCoords: hop.captured ? [hop.captured] : [],
      });
      continue;
    }

    simBoard[hop.to.row][hop.to.col] = { ...piece };
    const nextCaptured = hop.captured
      ? [...alreadyCaptured, hop.captured]
      : [...alreadyCaptured];
    const conts = findClassicCapturePathsFrom(
      simBoard,
      hop.to,
      piece,
      nextCaptured,
    );

    if (conts.length === 0) {
      results.push({
        steps: [hop],
        capturedCoords: hop.captured ? [hop.captured] : [],
      });
    } else {
      for (const c of conts) {
        results.push({
          steps: [hop, ...c.steps],
          capturedCoords: hop.captured
            ? [hop.captured, ...c.capturedCoords]
            : c.capturedCoords,
        });
      }
    }
  }
  return results;
}

/**
 * Menghasilkan daftar lengkap urutan langkah (termasuk multi-jump utuh) dalam satu giliran,
 * digunakan oleh Minimax Bot AI.
 */
export function getCompleteTurnSequences(
  board: BoardGrid,
  color: PieceColor,
  settings: CheckersSettings,
  multiJump: MultiJumpLock | null = null,
): CheckersMoveStep[][] {
  const draughts = isDraughtsVariant(settings.variant);

  if (multiJump) {
    const lockedPiece = board[multiJump.piecePos.row]?.[multiJump.piecePos.col];
    if (!lockedPiece || lockedPiece.color !== color) return [];
    if (!draughts) {
      return findClassicCapturePathsFrom(
        board,
        multiJump.piecePos,
        lockedPiece,
        multiJump.capturedCoords,
      ).map((p) => p.steps);
    }
    const paths = findDraughtsCapturePathsFrom(
      board,
      multiJump.piecePos,
      lockedPiece,
      multiJump.capturedCoords,
    );
    if (!settings.forcedCapture) {
      return paths.map((p) => p.steps);
    }
    let maxLen = 0;
    for (const p of paths) {
      if (p.capturedCoords.length > maxLen) maxLen = p.capturedCoords.length;
    }
    return paths
      .filter((p) => p.capturedCoords.length === maxLen)
      .map((p) => p.steps);
  }

  const pieceCoords = collectPlayerPieceCoords(board, color);
  const capturePaths: CapturePath[] = [];

  for (const pos of pieceCoords) {
    const piece = board[pos.row][pos.col]!;
    capturePaths.push(
      ...(draughts
        ? findDraughtsCapturePathsFrom(board, pos, piece, [])
        : findClassicCapturePathsFrom(board, pos, piece, [])),
    );
  }

  let captureSeqs: CheckersMoveStep[][] = [];
  if (capturePaths.length > 0) {
    if (draughts && settings.forcedCapture) {
      let maxLen = 0;
      for (const p of capturePaths) {
        if (p.capturedCoords.length > maxLen) maxLen = p.capturedCoords.length;
      }
      captureSeqs = capturePaths
        .filter((p) => p.capturedCoords.length === maxLen)
        .map((p) => p.steps);
    } else {
      captureSeqs = capturePaths.map((p) => p.steps);
    }
  }

  if (settings.forcedCapture && captureSeqs.length > 0) {
    return captureSeqs;
  }

  const simpleSeqs: CheckersMoveStep[][] = [];
  for (const pos of pieceCoords) {
    const piece = board[pos.row][pos.col]!;
    const steps =
      draughts && piece.isKing
        ? getFlyingKingSimpleSteps(board, pos)
        : getSimpleMoveStepsForPiece(board, pos, piece);
    for (const s of steps) {
      simpleSeqs.push([s]);
    }
  }

  return [...captureSeqs, ...simpleSeqs];
}
