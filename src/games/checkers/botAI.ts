import {
  cloneBoard,
  getCompleteTurnSequences,
  getLegalStepsForState,
  isDraughtsVariant,
  isPromotionRow,
  oppositeColor,
} from './moveGenerator';
import type {
  BoardGrid,
  CheckersMoveStep,
  CheckersSettings,
  CheckersState,
  Coord,
  PieceColor,
} from './types';

const WIN_SCORE = 100_000;
const MAX_SEARCH_NODES = 18_000;

interface SearchBudget {
  nodes: number;
  limit: number;
}

function getSearchDepth(settings: CheckersSettings): number {
  const is10x10 = settings.variant === 'international10';
  if (settings.botDifficulty === 'easy') return 2;
  if (settings.botDifficulty === 'medium') return 4;
  return is10x10 ? 5 : 6;
}

function applySequenceOnBoard(
  board: BoardGrid,
  seq: readonly CheckersMoveStep[],
  variant: CheckersSettings['variant'],
): BoardGrid {
  const next = cloneBoard(board);
  const draughts = isDraughtsVariant(variant);
  const size = next.length;
  if (seq.length === 0) return next;

  const first = seq[0];
  const last = seq[seq.length - 1];
  const piece = next[first.from.row][first.from.col];
  if (!piece) return next;

  next[first.from.row][first.from.col] = null;

  let promoted = piece.isKing;
  for (const step of seq) {
    if (step.captured) {
      next[step.captured.row][step.captured.col] = null;
    }
    if (!draughts && step.promotesOnStep) {
      promoted = true;
    }
  }
  if (draughts && !piece.isKing && isPromotionRow(piece.color, last.to.row, size)) {
    promoted = true;
  }

  next[last.to.row][last.to.col] = {
    ...piece,
    isKing: promoted,
  };
  return next;
}

function evaluateBoard(
  board: BoardGrid,
  perspective: PieceColor,
  settings: CheckersSettings,
): number {
  const size = board.length;
  const kingValue = isDraughtsVariant(settings.variant) ? 245 : 185;
  const centerLow = Math.floor(size / 2) - 2;
  const centerHigh = Math.floor(size / 2) + 1;
  let score = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const p = board[r][c];
      if (!p) continue;

      let value = p.isKing ? kingValue : 100;

      if (!p.isKing) {
        const advancement = p.color === 'black' ? r : size - 1 - r;
        value += advancement * 4;
        // Pertahanan baris belakang sedikit bernilai untuk menjaga promosi lawan
        if (advancement === 0) {
          value += 8;
        }
      } else {
        if (r >= centerLow && r <= centerHigh && c >= centerLow && c <= centerHigh) {
          value += 14;
        }
      }

      if (r >= centerLow && r <= centerHigh && c >= centerLow && c <= centerHigh) {
        value += 10;
      }
      if (c === 0 || c === size - 1) {
        value += 4;
      }

      score += p.color === perspective ? value : -value;
    }
  }

  return score;
}

function orderSequences(seqs: CheckersMoveStep[][]): CheckersMoveStep[][] {
  return [...seqs].sort((a, b) => {
    const aCap = a.filter((s) => s.captured !== null).length;
    const bCap = b.filter((s) => s.captured !== null).length;
    if (bCap !== aCap) return bCap - aCap;
    const aPromo = a.some((s) => s.promotesOnStep) ? 1 : 0;
    const bPromo = b.some((s) => s.promotesOnStep) ? 1 : 0;
    return bPromo - aPromo;
  });
}

function alphabeta(
  board: BoardGrid,
  turn: PieceColor,
  perspective: PieceColor,
  settings: CheckersSettings,
  depth: number,
  alpha: number,
  beta: number,
  budget: SearchBudget,
): number {
  budget.nodes++;
  const sequences = getCompleteTurnSequences(board, turn, settings, null);

  if (sequences.length === 0) {
    const terminal = WIN_SCORE + depth * 10;
    return turn === perspective ? -terminal : terminal;
  }

  if (depth <= 0 || budget.nodes >= budget.limit) {
    return evaluateBoard(board, perspective, settings);
  }

  const ordered = orderSequences(sequences);
  const maximizing = turn === perspective;
  const nextTurn = oppositeColor(turn);

  if (maximizing) {
    let best = -Infinity;
    for (const seq of ordered) {
      const nextBoard = applySequenceOnBoard(board, seq, settings.variant);
      const val = alphabeta(
        nextBoard,
        nextTurn,
        perspective,
        settings,
        depth - 1,
        alpha,
        beta,
        budget,
      );
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  let best = Infinity;
  for (const seq of ordered) {
    const nextBoard = applySequenceOnBoard(board, seq, settings.variant);
    const val = alphabeta(
      nextBoard,
      nextTurn,
      perspective,
      settings,
      depth - 1,
      alpha,
      beta,
      budget,
    );
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * Memilih langkah tunggal terbaik untuk Bot AI menggunakan Minimax + Alpha-Beta Pruning.
 * Saat berada di rantai multi-jump, langsung memilih hop lanjutan terbaik dari bidak terkunci.
 */
export function chooseCheckersBotMove(
  state: CheckersState,
): { from: Coord; to: Coord } | null {
  if (state.phase !== 'playing') return null;

  const legalFirstSteps = getLegalStepsForState(state);
  if (legalFirstSteps.length === 0) return null;
  if (legalFirstSteps.length === 1) {
    return { from: legalFirstSteps[0].from, to: legalFirstSteps[0].to };
  }

  const sequences = getCompleteTurnSequences(
    state.board,
    state.currentTurn,
    state.settings,
    state.multiJump,
  );
  if (sequences.length === 0) {
    return { from: legalFirstSteps[0].from, to: legalFirstSteps[0].to };
  }

  const ordered = orderSequences(sequences);
  const depth = getSearchDepth(state.settings);
  const budget: SearchBudget = { nodes: 0, limit: MAX_SEARCH_NODES };
  const perspective = state.currentTurn;
  const nextTurn = oppositeColor(perspective);

  const scored: { seq: CheckersMoveStep[]; score: number }[] = [];
  let alpha = -Infinity;

  for (const seq of ordered) {
    const nextBoard = applySequenceOnBoard(
      state.board,
      seq,
      state.settings.variant,
    );
    const score = alphabeta(
      nextBoard,
      nextTurn,
      perspective,
      state.settings,
      Math.max(0, depth - 1),
      alpha,
      Infinity,
      budget,
    );
    scored.push({ seq, score });
    if (score > alpha) alpha = score;
  }

  scored.sort((a, b) => b.score - a.score);

  // Mode Mudah memberi sedikit variasi acak di antara beberapa langkah teratas
  if (state.settings.botDifficulty === 'easy' && scored.length > 1) {
    const poolSize = Math.min(3, scored.length);
    const pick = scored[Math.floor(Math.random() * poolSize)];
    const step = pick.seq[0];
    return { from: step.from, to: step.to };
  }

  const bestScore = scored[0].score;
  const tiedBest = scored.filter((item) => item.score >= bestScore - 4);
  const chosen = tiedBest[Math.floor(Math.random() * tiedBest.length)] ?? scored[0];
  return { from: chosen.seq[0].from, to: chosen.seq[0].to };
}
