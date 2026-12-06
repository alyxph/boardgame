import { UNO_COLORS, getCardPoints } from './deck';
import { getPlayableCardIds } from './rules';
import type { UnoBotMove, UnoCard, UnoColor, UnoHostState } from './types';

function pickBestWildColor(hand: readonly UnoCard[], excludeCardId: string): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const card of hand) {
    if (card.id === excludeCardId || card.color === 'wild') continue;
    counts[card.color] += 1;
  }

  let bestColor: UnoColor = UNO_COLORS[0];
  let bestCount = -1;
  for (const color of UNO_COLORS) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      bestColor = color;
    }
  }
  return bestColor;
}

function scoreCardCandidate(
  card: UnoCard,
  nextPlayerCardCount: number,
  pendingDrawCount: number,
): number {
  if (pendingDrawCount > 0) {
    return 100 + getCardPoints(card);
  }

  let score = getCardPoints(card);

  // Simpan Wild & Wild+4 selama masih ada kartu berwarna yang legal
  if (card.value === 'wild') score -= 45;
  if (card.value === 'wild4') score -= 60;

  // Serang atau tahan pemain berikutnya jika kartunya hampir habis
  if (nextPlayerCardCount <= 3) {
    if (card.value === 'draw2') score += 50;
    else if (card.value === 'skip' || card.value === 'reverse') score += 35;
    else if (card.value === 'wild4') score += 65;
  }

  // Prioritaskan kartu warna aktif agar warna meja tetap menguntungkan
  return score;
}

export function chooseUnoBotMove(
  state: UnoHostState,
  botId: string,
  rng: () => number = Math.random,
): UnoBotMove {
  const hand = state.hands[botId] ?? [];
  const playableIds = new Set(getPlayableCardIds(state, botId));
  const playableCards = hand.filter((c) => playableIds.has(c.id));

  if (playableCards.length === 0) {
    if (state.drawnCardId) {
      return { type: 'PASS_TURN' };
    }
    return { type: 'DRAW_CARD' };
  }

  const playerCount = state.players.length;
  const nextIndex =
    (((state.currentTurnIndex + state.direction) % playerCount) + playerCount) %
    playerCount;
  const nextPlayer = state.players[nextIndex];
  const nextCardCount = nextPlayer ? (state.hands[nextPlayer.id]?.length ?? 7) : 7;

  const sorted = [...playableCards].sort((a, b) => {
    const diff =
      scoreCardCandidate(b, nextCardCount, state.pendingDrawCount) -
      scoreCardCandidate(a, nextCardCount, state.pendingDrawCount);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  const chosen = sorted[0];
  const chosenColor =
    chosen.color === 'wild' ? pickBestWildColor(hand, chosen.id) : undefined;

  // Saat tersisa 2 kartu sebelum membuang, bot berteriak UNO ~80% peluangnya
  const callUnoFirst = hand.length === 2 && !state.unoArmedByPlayer[botId] && rng() < 0.8;

  return {
    type: 'PLAY_CARD',
    cardId: chosen.id,
    chosenColor,
    callUnoFirst,
  };
}
