import type { Card, CardCode, Rank, Suit } from '../types/game';

const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
const RANKS: readonly Rank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
];

/**
 * Membuat dek resmi Sequence berisi 104 kartu (2 dek standar 52 kartu tanpa Joker).
 */
export function createDoubleDeck(): Card[] {
  const deck: Card[] = [];
  for (let copy = 0; copy < 2; copy++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const code: CardCode = `${rank}${suit}`;
        deck.push({
          id: `${code}-${copy}`,
          rank,
          suit,
          code,
        });
      }
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle (tidak memutasi array asal).
 */
export function shuffleCards<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Menarik 1 kartu dari dek. Jika dek habis, kocok ulang seluruh tumpukan buangan menjadi dek baru.
 */
export function drawOneCard(
  deck: readonly Card[],
  discardPile: readonly Card[],
  rng: () => number = Math.random,
  allowReshuffle = true,
): { card: Card | null; deck: Card[]; discardPile: Card[]; reshuffled: boolean } {
  let nextDeck = [...deck];
  let nextDiscard = [...discardPile];
  let reshuffled = false;

  if (allowReshuffle && nextDeck.length === 0 && nextDiscard.length > 0) {
    nextDeck = shuffleCards(nextDiscard, rng);
    nextDiscard = [];
    reshuffled = true;
  }

  if (nextDeck.length === 0) {
    return { card: null, deck: nextDeck, discardPile: nextDiscard, reshuffled };
  }

  const card = nextDeck.pop()!;
  return { card, deck: nextDeck, discardPile: nextDiscard, reshuffled };
}

export function isTwoEyedJack(card: Pick<Card, 'rank' | 'suit'>): boolean {
  return card.rank === 'J' && (card.suit === 'D' || card.suit === 'C');
}

export function isOneEyedJack(card: Pick<Card, 'rank' | 'suit'>): boolean {
  return card.rank === 'J' && (card.suit === 'S' || card.suit === 'H');
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function parseCardCode(code: CardCode): { rank: Rank; suit: Suit } {
  const suit = code.slice(-1) as Suit;
  const rank = code.slice(0, -1) as Rank;
  return { rank, suit };
}
