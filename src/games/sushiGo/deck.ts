import type { SushiCard, SushiCardType } from './types';

const CARD_COUNTS: ReadonlyArray<readonly [SushiCardType, number]> = [
  ['tempura', 14],
  ['sashimi', 14],
  ['dumpling', 14],
  ['maki2', 12],
  ['maki3', 8],
  ['maki1', 6],
  ['nigiriSalmon', 10],
  ['nigiriSquid', 5],
  ['nigiriEgg', 5],
  ['pudding', 10],
  ['wasabi', 6],
  ['chopsticks', 4],
];

export const SUSHI_DECK_SIZE = 108;

export function createSushiDeck(): SushiCard[] {
  const cards: SushiCard[] = [];
  for (const [type, count] of CARD_COUNTS) {
    for (let index = 0; index < count; index += 1) {
      cards.push({ id: `${type}-${index + 1}`, type });
    }
  }
  return cards;
}

export function shuffleDeck(cards: SushiCard[], random: () => number = Math.random): SushiCard[] {
  const shuffled = [...cards];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

export function cardsPerPlayer(playerCount: number): number {
  const byCount: Record<number, number> = { 2: 10, 3: 9, 4: 8, 5: 7 };
  const count = byCount[playerCount];
  if (!count) throw new Error('Sushi Go membutuhkan 2 sampai 5 pemain.');
  return count;
}

export function dealHands(
  deck: SushiCard[],
  playerCount: number,
): { hands: SushiCard[][]; remainingDeck: SushiCard[] } {
  const handSize = cardsPerPlayer(playerCount);
  const needed = handSize * playerCount;
  if (deck.length < needed) throw new Error('Kartu di dek tidak cukup untuk ronde baru.');
  const hands = Array.from({ length: playerCount }, (_, playerIndex) =>
    deck.slice(playerIndex * handSize, (playerIndex + 1) * handSize),
  );
  return { hands, remainingDeck: deck.slice(needed) };
}
