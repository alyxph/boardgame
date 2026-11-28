import { getPlayableSides, getTilePips } from './rules';
import type { DominoHostState, DominoSide, DominoTile } from './types';

export type DominoBotDecision =
  | { type: 'play'; tileId: string; side: DominoSide }
  | { type: 'draw' }
  | { type: 'pass' };

function getResultingEndAfterMove(
  tile: DominoTile,
  side: DominoSide,
  leftEnd: number | null,
  rightEnd: number | null,
): number {
  if (leftEnd === null || rightEnd === null) {
    return tile.b;
  }
  const target = side === 'left' ? leftEnd : rightEnd;
  return tile.a === target ? tile.b : tile.a;
}

export function chooseDominoBotAction(
  state: DominoHostState,
  botId: string,
): DominoBotDecision {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot) return { type: 'pass' };

  const candidates: Array<{ tile: DominoTile; side: DominoSide; score: number }> = [];

  for (const tile of bot.hand) {
    const sides = getPlayableSides(tile, state.leftEnd, state.rightEnd);
    for (const side of sides) {
      let score = getTilePips(tile) * 2;

      // Prioritaskan kartu kembar (double) agar tidak menumpuk risiko pip besar
      if (tile.a === tile.b) {
        score += 14;
      }

      const nextEnd = getResultingEndAfterMove(
        tile,
        side,
        state.leftEnd,
        state.rightEnd,
      );

      // Utamakan menyisakan angka yang banyak dimiliki di tangan sendiri
      const remainingSupport = bot.hand.filter(
        (other) => other.id !== tile.id && (other.a === nextEnd || other.b === nextEnd),
      ).length;
      score += remainingSupport * 5;

      // Jika lawan pernah pass pada angka ujung yang dibuka, beri bonus taktis
      for (const other of state.players) {
        if (other.id === bot.id) continue;
        const isPartner = state.mode === 'team2v2' && other.team === bot.team;
        const passed = state.passedNumbersByPlayer[other.id] ?? [];
        if (passed.includes(nextEnd)) {
          score += isPartner ? -10 : 9;
        }
      }

      candidates.push({ tile, side, score });
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    return { type: 'play', tileId: best.tile.id, side: best.side };
  }

  if (state.boneyard.length > 0) {
    return { type: 'draw' };
  }

  return { type: 'pass' };
}
