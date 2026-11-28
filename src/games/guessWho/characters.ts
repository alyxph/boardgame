import type { GWCharacter, PresetQuestion } from './types';

/**
 * 24 karakter klasik Guess Who? (Tebak Siapa) dengan variasi ciri yang seimbang.
 * Susunan 24 karakter (4x6 di HP, 6x4 di desktop): Charles berada di baris bawah tengah.
 */
export const GW_CHARACTERS: readonly GWCharacter[] = [
  {
    id: 'alex',
    name: 'Alex',
    traits: {
      gender: 'pria',
      hairColor: 'hitam',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: false,
      mustache: true,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'gelap',
      eyeColor: 'cokelat',
      shirtColor: '#2563EB',
    },
  },
  {
    id: 'anita',
    name: 'Anita',
    traits: {
      gender: 'wanita',
      hairColor: 'pirang',
      hairStyle: 'panjang',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: true,
      skinTone: 'terang',
      eyeColor: 'biru',
      shirtColor: '#EC4899',
    },
  },
  {
    id: 'bernard',
    name: 'Bernard',
    traits: {
      gender: 'pria',
      hairColor: 'cokelat',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: true,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#16A34A',
    },
  },
  {
    id: 'bill',
    name: 'Bill',
    traits: {
      gender: 'pria',
      hairColor: 'merah',
      hairStyle: 'botak',
      bald: true,
      glasses: false,
      hat: false,
      mustache: false,
      beard: true,
      earrings: false,
      rosyCheeks: true,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#0D9488',
    },
  },
  {
    id: 'claire',
    name: 'Claire',
    traits: {
      gender: 'wanita',
      hairColor: 'merah',
      hairStyle: 'pendek',
      bald: false,
      glasses: true,
      hat: true,
      mustache: false,
      beard: false,
      earrings: true,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'hijau',
      shirtColor: '#9333EA',
    },
  },
  {
    id: 'david',
    name: 'David',
    traits: {
      gender: 'pria',
      hairColor: 'pirang',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: true,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'biru',
      shirtColor: '#D97706',
    },
  },
  {
    id: 'eric',
    name: 'Eric',
    traits: {
      gender: 'pria',
      hairColor: 'pirang',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: true,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'sawo',
      eyeColor: 'cokelat',
      shirtColor: '#DC2626',
    },
  },
  {
    id: 'frans',
    name: 'Frans',
    traits: {
      gender: 'pria',
      hairColor: 'merah',
      hairStyle: 'keriting',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'hijau',
      shirtColor: '#4F46E5',
    },
  },
  {
    id: 'george',
    name: 'George',
    traits: {
      gender: 'pria',
      hairColor: 'putih',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: true,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#475569',
    },
  },
  {
    id: 'herman',
    name: 'Herman',
    traits: {
      gender: 'pria',
      hairColor: 'merah',
      hairStyle: 'botak',
      bald: true,
      glasses: false,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'biru',
      shirtColor: '#15803D',
    },
  },
  {
    id: 'joe',
    name: 'Joe',
    traits: {
      gender: 'pria',
      hairColor: 'pirang',
      hairStyle: 'keriting',
      bald: false,
      glasses: true,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#0284C7',
    },
  },
  {
    id: 'maria',
    name: 'Maria',
    traits: {
      gender: 'wanita',
      hairColor: 'cokelat',
      hairStyle: 'panjang',
      bald: false,
      glasses: false,
      hat: true,
      mustache: false,
      beard: false,
      earrings: true,
      rosyCheeks: false,
      skinTone: 'sawo',
      eyeColor: 'cokelat',
      shirtColor: '#16A34A',
    },
  },
  {
    id: 'max',
    name: 'Max',
    traits: {
      gender: 'pria',
      hairColor: 'hitam',
      hairStyle: 'keriting',
      bald: false,
      glasses: false,
      hat: false,
      mustache: true,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'gelap',
      eyeColor: 'cokelat',
      shirtColor: '#EA580C',
    },
  },
  {
    id: 'paul',
    name: 'Paul',
    traits: {
      gender: 'pria',
      hairColor: 'putih',
      hairStyle: 'pendek',
      bald: false,
      glasses: true,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#0369A1',
    },
  },
  {
    id: 'peter',
    name: 'Peter',
    traits: {
      gender: 'pria',
      hairColor: 'putih',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: true,
      skinTone: 'terang',
      eyeColor: 'biru',
      shirtColor: '#1D4ED8',
    },
  },
  {
    id: 'philip',
    name: 'Philip',
    traits: {
      gender: 'pria',
      hairColor: 'hitam',
      hairStyle: 'keriting',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: true,
      earrings: false,
      rosyCheeks: true,
      skinTone: 'gelap',
      eyeColor: 'cokelat',
      shirtColor: '#059669',
    },
  },
  {
    id: 'richard',
    name: 'Richard',
    traits: {
      gender: 'pria',
      hairColor: 'cokelat',
      hairStyle: 'botak',
      bald: true,
      glasses: false,
      hat: false,
      mustache: true,
      beard: true,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#7C3AED',
    },
  },
  {
    id: 'robert',
    name: 'Robert',
    traits: {
      gender: 'pria',
      hairColor: 'cokelat',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: true,
      skinTone: 'sawo',
      eyeColor: 'biru',
      shirtColor: '#B91C1C',
    },
  },
  {
    id: 'sam',
    name: 'Sam',
    traits: {
      gender: 'pria',
      hairColor: 'putih',
      hairStyle: 'botak',
      bald: true,
      glasses: true,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#0F766E',
    },
  },
  {
    id: 'susan',
    name: 'Susan',
    traits: {
      gender: 'wanita',
      hairColor: 'putih',
      hairStyle: 'panjang',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: false,
      earrings: true,
      rosyCheeks: true,
      skinTone: 'terang',
      eyeColor: 'biru',
      shirtColor: '#DB2777',
    },
  },
  {
    id: 'charles',
    name: 'Charles',
    traits: {
      gender: 'pria',
      hairColor: 'pirang',
      hairStyle: 'pendek',
      bald: false,
      glasses: false,
      hat: false,
      mustache: true,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'cokelat',
      shirtColor: '#B45309',
    },
  },
  {
    id: 'tom',
    name: 'Tom',
    traits: {
      gender: 'pria',
      hairColor: 'hitam',
      hairStyle: 'botak',
      bald: true,
      glasses: true,
      hat: false,
      mustache: false,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'biru',
      shirtColor: '#2563EB',
    },
  },
  {
    id: 'alfred',
    name: 'Alfred',
    traits: {
      gender: 'pria',
      hairColor: 'merah',
      hairStyle: 'panjang',
      bald: false,
      glasses: false,
      hat: false,
      mustache: true,
      beard: false,
      earrings: false,
      rosyCheeks: false,
      skinTone: 'terang',
      eyeColor: 'biru',
      shirtColor: '#0D9488',
    },
  },
  {
    id: 'anne',
    name: 'Anne',
    traits: {
      gender: 'wanita',
      hairColor: 'hitam',
      hairStyle: 'keriting',
      bald: false,
      glasses: false,
      hat: false,
      mustache: false,
      beard: false,
      earrings: true,
      rosyCheeks: false,
      skinTone: 'gelap',
      eyeColor: 'cokelat',
      shirtColor: '#E11D48',
    },
  },
];

export const GW_CHARACTER_MAP: ReadonlyMap<string, GWCharacter> = new Map(
  GW_CHARACTERS.map((c) => [c.id, c]),
);

export const PRESET_QUESTIONS: readonly PresetQuestion[] = [
  { id: 'glasses', category: 'Aksesori', text: 'Apakah dia memakai kacamata?' },
  { id: 'hat', category: 'Aksesori', text: 'Apakah dia memakai topi?' },
  { id: 'earrings', category: 'Aksesori', text: 'Apakah dia memakai anting?' },
  { id: 'woman', category: 'Ciri Fisik', text: 'Apakah dia seorang wanita?' },
  { id: 'bald', category: 'Rambut & Wajah', text: 'Apakah dia botak?' },
  { id: 'mustache', category: 'Rambut & Wajah', text: 'Apakah dia berkumis?' },
  { id: 'beard', category: 'Rambut & Wajah', text: 'Apakah dia berjanggut?' },
  { id: 'facial_hair', category: 'Rambut & Wajah', text: 'Apakah dia memiliki kumis atau janggut?' },
  { id: 'hair_black', category: 'Rambut & Wajah', text: 'Apakah rambutnya berwarna hitam?' },
  { id: 'hair_brown', category: 'Rambut & Wajah', text: 'Apakah rambutnya berwarna cokelat?' },
  { id: 'hair_blond', category: 'Rambut & Wajah', text: 'Apakah rambutnya berwarna pirang?' },
  { id: 'hair_red', category: 'Rambut & Wajah', text: 'Apakah rambutnya berwarna merah/oranye?' },
  { id: 'hair_white', category: 'Rambut & Wajah', text: 'Apakah rambutnya berwarna putih?' },
  { id: 'hair_long', category: 'Rambut & Wajah', text: 'Apakah rambutnya panjang?' },
  { id: 'hair_curly', category: 'Rambut & Wajah', text: 'Apakah rambutnya keriting?' },
  { id: 'rosy_cheeks', category: 'Ciri Fisik', text: 'Apakah pipinya merona merah?' },
  { id: 'blue_eyes', category: 'Ciri Fisik', text: 'Apakah matanya berwarna biru?' },
  { id: 'dark_skin', category: 'Ciri Fisik', text: 'Apakah kulitnya sawo matang atau gelap?' },
];

export function evaluatePresetQuestion(character: GWCharacter, presetId: string): boolean {
  const t = character.traits;
  switch (presetId) {
    case 'glasses':
      return t.glasses;
    case 'hat':
      return t.hat;
    case 'earrings':
      return t.earrings;
    case 'woman':
      return t.gender === 'wanita';
    case 'bald':
      return t.bald;
    case 'mustache':
      return t.mustache;
    case 'beard':
      return t.beard;
    case 'facial_hair':
      return t.mustache || t.beard;
    case 'hair_black':
      return !t.bald && t.hairColor === 'hitam';
    case 'hair_brown':
      return !t.bald && t.hairColor === 'cokelat';
    case 'hair_blond':
      return !t.bald && t.hairColor === 'pirang';
    case 'hair_red':
      return !t.bald && t.hairColor === 'merah';
    case 'hair_white':
      return !t.bald && t.hairColor === 'putih';
    case 'hair_long':
      return !t.bald && t.hairStyle === 'panjang';
    case 'hair_curly':
      return !t.bald && t.hairStyle === 'keriting';
    case 'rosy_cheeks':
      return t.rosyCheeks;
    case 'blue_eyes':
      return t.eyeColor === 'biru';
    case 'dark_skin':
      return t.skinTone === 'sawo' || t.skinTone === 'gelap';
    default:
      return false;
  }
}

const HAIR_COLOR_LABELS: Record<GWCharacter['traits']['hairColor'], string> = {
  hitam: 'Hitam',
  cokelat: 'Cokelat',
  pirang: 'Pirang',
  merah: 'Merah',
  putih: 'Putih',
};

const HAIR_STYLE_LABELS: Record<GWCharacter['traits']['hairStyle'], string> = {
  pendek: 'Pendek',
  panjang: 'Panjang',
  keriting: 'Keriting',
  botak: 'Botak',
};

const EYE_COLOR_LABELS: Record<GWCharacter['traits']['eyeColor'], string> = {
  cokelat: 'Cokelat',
  biru: 'Biru',
  hijau: 'Hijau',
};

const SKIN_TONE_LABELS: Record<GWCharacter['traits']['skinTone'], string> = {
  terang: 'Kulit Terang',
  sawo: 'Kulit Sawo Matang',
  gelap: 'Kulit Gelap',
};

/**
 * Daftar ciri karakter lengkap dalam bahasa Indonesia untuk tampilan detail / zoom.
 */
export function getCharacterTraitBadges(character: GWCharacter): string[] {
  const t = character.traits;
  const badges: string[] = [
    t.gender === 'wanita' ? 'Wanita' : 'Pria',
    t.bald
      ? 'Botak'
      : `Rambut ${HAIR_COLOR_LABELS[t.hairColor]} (${HAIR_STYLE_LABELS[t.hairStyle]})`,
    `Mata ${EYE_COLOR_LABELS[t.eyeColor]}`,
    SKIN_TONE_LABELS[t.skinTone],
  ];

  if (t.glasses) badges.push('Berkacamata');
  if (t.hat) badges.push('Memakai Topi');
  if (t.earrings) badges.push('Memakai Anting');
  if (t.mustache) badges.push('Berkumis');
  if (t.beard) badges.push('Berjanggut');
  if (t.rosyCheeks) badges.push('Pipi Merona');

  return badges;
}
