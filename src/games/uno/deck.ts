import type { UnoCard, UnoCardColor, UnoCardValue, UnoColor } from './types';

export const UNO_COLORS: readonly UnoColor[] = ['red', 'yellow', 'green', 'blue'];

export const UNO_COLOR_META: Record<
  UnoColor,
  {
    label: string;
    bg: string;
    darkBg: string;
    border: string;
    text: string;
    pillBg: string;
    pillText: string;
  }
> = {
  red: {
    label: 'Merah',
    bg: '#DC2626',
    darkBg: '#B91C1C',
    border: '#991B1B',
    text: '#DC2626',
    pillBg: '#FEE2E2',
    pillText: '#991B1B',
  },
  yellow: {
    label: 'Kuning',
    bg: '#EAB308',
    darkBg: '#CA8A04',
    border: '#A16207',
    text: '#B45309',
    pillBg: '#FEF9C3',
    pillText: '#854D0E',
  },
  green: {
    label: 'Hijau',
    bg: '#16A34A',
    darkBg: '#15803D',
    border: '#166534',
    text: '#16A34A',
    pillBg: '#DCFCE7',
    pillText: '#166534',
  },
  blue: {
    label: 'Biru',
    bg: '#2563EB',
    darkBg: '#1D4ED8',
    border: '#1E40AF',
    text: '#2563EB',
    pillBg: '#DBEAFE',
    pillText: '#1E40AF',
  },
};

const NON_ZERO_VALUES: readonly UnoCardValue[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'skip',
  'reverse',
  'draw2',
];

const COLOR_SORT_ORDER: Record<UnoCardColor, number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
};

const VALUE_SORT_ORDER: Record<UnoCardValue, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 13,
  wild4: 14,
};

/**
 * Membuat dek standar UNO berisi tepat 108 kartu.
 * Per warna (Merah, Kuning, Hijau, Biru): 1x nol, 2x angka 1-9, 2x Skip, 2x Reverse, 2x +2.
 * Ditambah 4x Wild dan 4x Wild +4.
 */
export function createUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];

  for (const color of UNO_COLORS) {
    deck.push({ id: `${color}-0-a`, color, value: '0' });
    for (const value of NON_ZERO_VALUES) {
      deck.push({ id: `${color}-${value}-a`, color, value });
      deck.push({ id: `${color}-${value}-b`, color, value });
    }
  }

  for (let i = 0; i < 4; i++) {
    deck.push({ id: `wild-wild-${i}`, color: 'wild', value: 'wild' });
    deck.push({ id: `wild-wild4-${i}`, color: 'wild', value: 'wild4' });
  }

  return deck;
}

export function shuffleCards<T>(cards: readonly T[], rng: () => number = Math.random): T[] {
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function getCardPoints(card: UnoCard): number {
  if (card.value === 'wild' || card.value === 'wild4') return 50;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') return 20;
  return Number(card.value);
}

export function calculateHandPoints(hand: readonly UnoCard[]): number {
  return hand.reduce((sum, card) => sum + getCardPoints(card), 0);
}

export function sortUnoHand(hand: readonly UnoCard[]): UnoCard[] {
  return [...hand].sort((a, b) => {
    const colorDiff = COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
    if (colorDiff !== 0) return colorDiff;
    const valDiff = VALUE_SORT_ORDER[a.value] - VALUE_SORT_ORDER[b.value];
    if (valDiff !== 0) return valDiff;
    return a.id.localeCompare(b.id);
  });
}

export function formatUnoCardLabel(card: UnoCard): string {
  if (card.value === 'wild') return 'Wild';
  if (card.value === 'wild4') return 'Wild +4';
  const colorLabel = card.color === 'wild' ? '' : UNO_COLOR_META[card.color].label;
  if (card.value === 'skip') return `Skip ${colorLabel}`;
  if (card.value === 'reverse') return `Reverse ${colorLabel}`;
  if (card.value === 'draw2') return `+2 ${colorLabel}`;
  return `${colorLabel} ${card.value}`;
}
