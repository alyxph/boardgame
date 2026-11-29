import type { GWNumberItem, NumberTraits, PresetQuestion } from './types';

const PRIMES = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23]);
const SQUARES = new Set([1, 4, 9, 16]);

function digitSum(n: number): number {
  return Math.floor(n / 10) + (n % 10);
}

function accentForNumber(n: number): string {
  if (n <= 6) return '#1D4ED8';
  if (n <= 12) return '#0F766E';
  if (n <= 18) return '#B45309';
  return '#6D28D9';
}

function buildNumberTraits(n: number): NumberTraits {
  const digitsStr = String(n);
  return {
    gt12: n > 12,
    twoDigits: n >= 10,
    lte6: n <= 6,
    between7And18: n >= 7 && n <= 18,
    teens: n >= 13 && n <= 19,
    gt18: n > 18,
    even: n % 2 === 0,
    prime: PRIMES.has(n),
    mult3: n % 3 === 0,
    mult4: n % 4 === 0,
    mult5: n % 5 === 0,
    square: SQUARES.has(n),
    hasDigit1: digitsStr.includes('1'),
    hasDigit2: digitsStr.includes('2'),
    endsHigh: n % 10 >= 5,
    digitSumEven: digitSum(n) % 2 === 0,
    div24: 24 % n === 0,
    twenties: n >= 20,
  };
}

export const GW_NUMBERS: readonly GWNumberItem[] = Array.from(
  { length: 24 },
  (_, idx) => {
    const value = idx + 1;
    return {
      id: `num_${value}`,
      value,
      name: `Angka ${value}`,
      accentColor: accentForNumber(value),
      traits: buildNumberTraits(value),
    };
  },
);

export const GW_NUMBER_MAP = new Map<string, GWNumberItem>(
  GW_NUMBERS.map((item) => [item.id, item]),
);

export const NUMBER_PRESET_QUESTIONS: readonly PresetQuestion[] = [
  // Rentang & Digit
  { id: 'num_gt12', category: 'Rentang & Digit', text: 'Apakah angkanya lebih besar dari 12?' },
  { id: 'num_two_digits', category: 'Rentang & Digit', text: 'Apakah angka ini terdiri dari 2 digit (10–24)?' },
  { id: 'num_lte6', category: 'Rentang & Digit', text: 'Apakah angkanya 6 atau lebih kecil (1–6)?' },
  { id: 'num_between_7_18', category: 'Rentang & Digit', text: 'Apakah angkanya berada di antara 7 sampai 18?' },
  { id: 'num_teens', category: 'Rentang & Digit', text: 'Apakah angka belasan (13–19)?' },
  { id: 'num_gt18', category: 'Rentang & Digit', text: 'Apakah angkanya lebih besar dari 18 (19–24)?' },

  // Sifat & Kelipatan
  { id: 'num_even', category: 'Sifat & Kelipatan', text: 'Apakah angka ini bilangan genap?' },
  { id: 'num_prime', category: 'Sifat & Kelipatan', text: 'Apakah angka ini bilangan prima?' },
  { id: 'num_mult3', category: 'Sifat & Kelipatan', text: 'Apakah angka ini kelipatan 3?' },
  { id: 'num_mult4', category: 'Sifat & Kelipatan', text: 'Apakah angka ini kelipatan 4?' },
  { id: 'num_mult5', category: 'Sifat & Kelipatan', text: 'Apakah angka ini kelipatan 5?' },
  { id: 'num_square', category: 'Sifat & Kelipatan', text: 'Apakah angka ini bilangan kuadrat (1, 4, 9, 16)?' },

  // Digit & Faktor
  { id: 'num_has_digit_1', category: 'Digit & Faktor', text: 'Apakah mengandung digit angka 1?' },
  { id: 'num_has_digit_2', category: 'Digit & Faktor', text: 'Apakah mengandung digit angka 2?' },
  { id: 'num_ends_high', category: 'Digit & Faktor', text: 'Apakah digit satuannya 5 atau lebih (5–9)?' },
  { id: 'num_digit_sum_even', category: 'Digit & Faktor', text: 'Apakah jumlah digit-digitnya bernilai genap?' },
  { id: 'num_div_24', category: 'Digit & Faktor', text: 'Apakah angka ini faktor pembagi habis dari 24?' },
  { id: 'num_twenties', category: 'Digit & Faktor', text: 'Apakah angka dua puluhan (20–24)?' },
];

export function evaluateNumberPresetQuestion(
  item: GWNumberItem,
  presetId: string,
): boolean {
  const t = item.traits;
  switch (presetId) {
    case 'num_gt12':
      return t.gt12;
    case 'num_two_digits':
      return t.twoDigits;
    case 'num_lte6':
      return t.lte6;
    case 'num_between_7_18':
      return t.between7And18;
    case 'num_teens':
      return t.teens;
    case 'num_gt18':
      return t.gt18;
    case 'num_even':
      return t.even;
    case 'num_prime':
      return t.prime;
    case 'num_mult3':
      return t.mult3;
    case 'num_mult4':
      return t.mult4;
    case 'num_mult5':
      return t.mult5;
    case 'num_square':
      return t.square;
    case 'num_has_digit_1':
      return t.hasDigit1;
    case 'num_has_digit_2':
      return t.hasDigit2;
    case 'num_ends_high':
      return t.endsHigh;
    case 'num_digit_sum_even':
      return t.digitSumEven;
    case 'num_div_24':
      return t.div24;
    case 'num_twenties':
      return t.twenties;
    default:
      return false;
  }
}

export function getNumberTraitBadges(item: GWNumberItem): string[] {
  const t = item.traits;
  const badges: string[] = [
    t.twoDigits ? '2 Digit' : '1 Digit',
    t.even ? 'Genap' : 'Ganjil',
  ];

  if (t.prime) badges.push('Bilangan Prima');
  if (t.mult3) badges.push('Kelipatan 3');
  if (t.mult4) badges.push('Kelipatan 4');
  if (t.mult5) badges.push('Kelipatan 5');
  if (t.square) badges.push('Bilangan Kuadrat');
  if (t.div24) badges.push('Faktor dari 24');
  badges.push(t.digitSumEven ? 'Jumlah Digit Genap' : 'Jumlah Digit Ganjil');

  return badges;
}
