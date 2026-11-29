import {
  GW_CHARACTERS,
  GW_CHARACTER_MAP,
  PRESET_QUESTIONS,
  evaluatePresetQuestion,
  getCharacterTraitBadges,
} from './characters';
import {
  FOOD_PRESET_QUESTIONS,
  GW_FOODS,
  GW_FOOD_MAP,
  evaluateFoodPresetQuestion,
  getFoodTraitBadges,
} from './foods';
import {
  GW_NUMBERS,
  GW_NUMBER_MAP,
  NUMBER_PRESET_QUESTIONS,
  evaluateNumberPresetQuestion,
  getNumberTraitBadges,
} from './numbers';
import type { GWBoardItem, GWTheme, PresetQuestion } from './types';

export const GW_THEMES: readonly GWTheme[] = ['people', 'food', 'number'];

export const GW_THEME_META: Record<
  GWTheme,
  {
    label: string;
    shortLabel: string;
    description: string;
    noun: string;
    traitTitle: string;
    categories: readonly string[];
  }
> = {
  people: {
    label: 'Tebak Orang',
    shortLabel: 'Orang',
    description: '24 karakter wajah & aksesori klasik',
    noun: 'karakter',
    traitTitle: 'Ciri-ciri Karakter',
    categories: ['Aksesori', 'Rambut & Wajah', 'Ciri Fisik'],
  },
  food: {
    label: 'Tebak Makanan',
    shortLabel: 'Makanan',
    description: '24 menu makanan berkuah, gorengan & manis',
    noun: 'makanan',
    traitTitle: 'Ciri-ciri Makanan',
    categories: ['Penyajian & Jenis', 'Rasa & Olahan', 'Bahan Utama'],
  },
  number: {
    label: 'Tebak Angka',
    shortLabel: 'Angka',
    description: '24 kartu angka 1–24 dengan sifat matematika',
    noun: 'angka',
    traitTitle: 'Ciri-ciri Angka',
    categories: ['Rentang & Digit', 'Sifat & Kelipatan', 'Digit & Faktor'],
  },
};

const PEOPLE_BOARD_ITEMS: readonly GWBoardItem[] = GW_CHARACTERS.map((char) => ({
  id: char.id,
  name: char.name,
  theme: 'people',
  character: char,
}));

const FOOD_BOARD_ITEMS: readonly GWBoardItem[] = GW_FOODS.map((food) => ({
  id: food.id,
  name: food.name,
  theme: 'food',
  food,
}));

const NUMBER_BOARD_ITEMS: readonly GWBoardItem[] = GW_NUMBERS.map((numberItem) => ({
  id: numberItem.id,
  name: numberItem.name,
  theme: 'number',
  numberItem,
}));

const PEOPLE_ITEM_MAP = new Map<string, GWBoardItem>(
  PEOPLE_BOARD_ITEMS.map((item) => [item.id, item]),
);

const FOOD_ITEM_MAP = new Map<string, GWBoardItem>(
  FOOD_BOARD_ITEMS.map((item) => [item.id, item]),
);

const NUMBER_ITEM_MAP = new Map<string, GWBoardItem>(
  NUMBER_BOARD_ITEMS.map((item) => [item.id, item]),
);

export function getThemeItems(theme: GWTheme): readonly GWBoardItem[] {
  if (theme === 'food') return FOOD_BOARD_ITEMS;
  if (theme === 'number') return NUMBER_BOARD_ITEMS;
  return PEOPLE_BOARD_ITEMS;
}

export function getThemeItemMap(theme: GWTheme): Map<string, GWBoardItem> {
  if (theme === 'food') return FOOD_ITEM_MAP;
  if (theme === 'number') return NUMBER_ITEM_MAP;
  return PEOPLE_ITEM_MAP;
}

export function getThemeQuestions(theme: GWTheme): readonly PresetQuestion[] {
  if (theme === 'food') return FOOD_PRESET_QUESTIONS;
  if (theme === 'number') return NUMBER_PRESET_QUESTIONS;
  return PRESET_QUESTIONS;
}

export function evaluateThemeQuestion(
  theme: GWTheme,
  itemId: string,
  presetId: string,
): boolean {
  if (theme === 'food') {
    const food = GW_FOOD_MAP.get(itemId);
    return food ? evaluateFoodPresetQuestion(food, presetId) : false;
  }
  if (theme === 'number') {
    const num = GW_NUMBER_MAP.get(itemId);
    return num ? evaluateNumberPresetQuestion(num, presetId) : false;
  }
  const char = GW_CHARACTER_MAP.get(itemId);
  return char ? evaluatePresetQuestion(char, presetId) : false;
}

export function getThemeTraitBadges(theme: GWTheme, itemId: string): string[] {
  if (theme === 'food') {
    const food = GW_FOOD_MAP.get(itemId);
    return food ? getFoodTraitBadges(food) : [];
  }
  if (theme === 'number') {
    const num = GW_NUMBER_MAP.get(itemId);
    return num ? getNumberTraitBadges(num) : [];
  }
  const char = GW_CHARACTER_MAP.get(itemId);
  return char ? getCharacterTraitBadges(char) : [];
}
