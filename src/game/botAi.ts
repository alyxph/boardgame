import type { BoardCell, HostGameState, TeamColor } from '../types/game';
import { BOARD_SIZE, isCornerCell } from './boardLayout';
import { isOneEyedJack, isTwoEyedJack } from './deck';
import { getTeamsForCount, getValidTargets, isDeadCard } from './rules';
import { detectSequencesAfterPlacement } from './sequenceDetector';

export type BotDecision =
  | { type: 'EXCHANGE_DEAD_CARD'; cardId: string }
  | { type: 'PLAY_CARD'; cardId: string; row: number; col: number }
  | { type: 'PASS_TURN' };

const DIRS: readonly [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function cloneBoard(board: BoardCell[][]): BoardCell[][] {
  return board.map((r) => r.map((c) => ({ ...c })));
}

/**
 * Menghitung potensi garis 5-kotak yang melewati (row, col) bagi sebuah tim.
 */
function scoreWindowLinePotential(
  board: BoardCell[][],
  row: number,
  col: number,
  team: TeamColor,
): number {
  let score = 0;

  for (const [dr, dc] of DIRS) {
    for (let offset = -4; offset <= 0; offset++) {
      let teamCount = 0;
      let blocked = false;
      let validWindow = true;

      for (let step = 0; step < 5; step++) {
        const r = row + (offset + step) * dr;
        const c = col + (offset + step) * dc;
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) {
          validWindow = false;
          break;
        }
        if (isCornerCell(r, c)) {
          teamCount++;
        } else if (r === row && c === col) {
          teamCount++;
        } else {
          const chip = board[r][c].chip;
          if (chip === team) {
            teamCount++;
          } else if (chip !== null) {
            blocked = true;
            break;
          }
        }
      }

      if (!validWindow || blocked) continue;
      if (teamCount >= 5) score += 300;
      else if (teamCount === 4) score += 110;
      else if (teamCount === 3) score += 32;
      else if (teamCount === 2) score += 9;
      else score += 2;
    }
  }

  return score;
}

/**
 * Mengevaluasi seberapa berbahaya chip lawan di (row, col) untuk dicabut One-Eyed Jack.
 */
function scoreOpponentChipThreat(
  board: BoardCell[][],
  row: number,
  col: number,
  opponentTeam: TeamColor,
): number {
  let bestThreat = 0;
  let totalScore = 0;

  for (const [dr, dc] of DIRS) {
    for (let offset = -4; offset <= 0; offset++) {
      let oppCount = 0;
      let blocked = false;
      let validWindow = true;

      for (let step = 0; step < 5; step++) {
        const r = row + (offset + step) * dr;
        const c = col + (offset + step) * dc;
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) {
          validWindow = false;
          break;
        }
        if (isCornerCell(r, c)) {
          oppCount++;
        } else {
          const chip = board[r][c].chip;
          if (chip === opponentTeam) {
            oppCount++;
          } else if (chip !== null) {
            blocked = true;
            break;
          }
        }
      }

      if (!validWindow || blocked) continue;
      if (oppCount > bestThreat) bestThreat = oppCount;
      if (oppCount === 4) totalScore += 320;
      else if (oppCount === 3) totalScore += 95;
      else if (oppCount === 2) totalScore += 16;
    }
  }

  // Hemat One-Eyed Jack jika belum ada ancaman nyata (minimal 3 sejajar)
  if (bestThreat < 3) {
    return totalScore - 70;
  }
  return totalScore;
}

/**
 * Memilih langkah sederhana namun taktis untuk Bot AI pada gilirannya.
 */
export function chooseBotAction(
  state: HostGameState,
  botId: string,
  rng: () => number = Math.random,
): BotDecision {
  const bot = state.players.find((p) => p.id === botId);
  const hand = state.hands[botId] ?? [];
  if (!bot || hand.length === 0) {
    return { type: 'PASS_TURN' };
  }

  // 1. Tukar Dead Card jika tersedia dan belum menukar di giliran ini
  if (
    !state.hasExchangedDeadCardThisTurn &&
    (state.winMode !== 'exhaust' || state.deck.length > 0)
  ) {
    const deadCard = hand.find((c) => isDeadCard(state.board, c));
    if (deadCard) {
      return { type: 'EXCHANGE_DEAD_CARD', cardId: deadCard.id };
    }
  }

  const maxSequences = state.winMode === 'exhaust' ? Infinity : state.targetSequences;
  const allTeams = getTeamsForCount(state.teamCount);
  const opponentTeams = allTeams.filter((t) => t !== bot.team);

  let bestMove: { cardId: string; row: number; col: number; score: number } | null = null;

  for (const card of hand) {
    const targets = getValidTargets(state.board, card, bot.team);
    if (targets.length === 0) continue;

    const twoEyed = isTwoEyedJack(card);
    const oneEyed = isOneEyedJack(card);

    for (const target of targets) {
      let score = rng() * 2; // tie-breaker halus agar tidak terlalu kaku

      if (oneEyed) {
        const oppTeam = state.board[target.row][target.col].chip;
        if (oppTeam) {
          score += scoreOpponentChipThreat(state.board, target.row, target.col, oppTeam);
        }
      } else {
        // Cek apakah langkah ini langsung membentuk Sequence baru
        const simulated = cloneBoard(state.board);
        simulated[target.row][target.col].chip = bot.team;
        const detected = detectSequencesAfterPlacement(
          simulated,
          state.sequences,
          bot.team,
          target.row,
          target.col,
          maxSequences,
        );

        if (detected.newlyFormedCount > 0) {
          score += 10000 * detected.newlyFormedCount;
        }

        // Cek apakah menempatkan di sini memblokir Sequence lawan (4 sejajar -> 5)
        for (const opp of opponentTeams) {
          const oppSim = cloneBoard(state.board);
          oppSim[target.row][target.col].chip = opp;
          const oppDetected = detectSequencesAfterPlacement(
            oppSim,
            state.sequences,
            opp,
            target.row,
            target.col,
            maxSequences,
          );
          if (oppDetected.newlyFormedCount > 0) {
            score += 650;
          }
        }

        // Skor pembangunan garis sendiri & sedikit preferensi area tengah papan
        score += scoreWindowLinePotential(state.board, target.row, target.col, bot.team);
        const centerDist =
          Math.abs(target.row - 4.5) + Math.abs(target.col - 4.5);
        score += Math.max(0, 9 - centerDist) * 0.6;

        // Simpan Two-Eyed Jack (Wild) jika bukan untuk menyelesaikan Sequence atau blokir kritis
        if (twoEyed && detected.newlyFormedCount === 0) {
          score -= 85;
        }
      }

      if (!bestMove || score > bestMove.score) {
        bestMove = {
          cardId: card.id,
          row: target.row,
          col: target.col,
          score,
        };
      }
    }
  }

  if (bestMove) {
    return {
      type: 'PLAY_CARD',
      cardId: bestMove.cardId,
      row: bestMove.row,
      col: bestMove.col,
    };
  }

  return { type: 'PASS_TURN' };
}
