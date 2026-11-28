import type { FoodTraits, GWFoodItem, PresetQuestion } from './types';

function makeFood(
  id: string,
  name: string,
  accentColor: string,
  partial: Partial<FoodTraits>,
): GWFoodItem {
  return {
    id,
    name,
    accentColor,
    traits: {
      broth: false,
      heavy: false,
      cold: false,
      bowl: false,
      indonesian: false,
      sweet: false,
      savory: false,
      spicy: false,
      fried: false,
      grilled: false,
      meat: false,
      chicken: false,
      beef: false,
      seafood: false,
      noodle: false,
      rice: false,
      sauce: false,
      breadCheese: false,
      ...partial,
    },
  };
}

/**
 * 24 menu makanan populer (Indonesia & internasional) dengan kombinasi ciri unik.
 */
export const GW_FOODS: readonly GWFoodItem[] = [
  makeFood('bakso', 'Bakso', '#DC2626', {
    broth: true,
    heavy: true,
    bowl: true,
    indonesian: true,
    savory: true,
    meat: true,
    beef: true,
    noodle: true,
  }),
  makeFood('soto_ayam', 'Soto Ayam', '#CA8A04', {
    broth: true,
    heavy: true,
    bowl: true,
    indonesian: true,
    savory: true,
    meat: true,
    chicken: true,
    rice: true,
  }),
  makeFood('rawon', 'Rawon', '#44403C', {
    broth: true,
    heavy: true,
    bowl: true,
    indonesian: true,
    savory: true,
    meat: true,
    beef: true,
    rice: true,
  }),
  makeFood('mie_ayam', 'Mie Ayam', '#D97706', {
    broth: true,
    heavy: true,
    bowl: true,
    indonesian: true,
    savory: true,
    meat: true,
    chicken: true,
    noodle: true,
  }),
  makeFood('pempek', 'Pempek', '#7C2D12', {
    broth: true,
    bowl: true,
    indonesian: true,
    savory: true,
    spicy: true,
    fried: true,
    meat: true,
    seafood: true,
  }),
  makeFood('ramen', 'Ramen', '#B45309', {
    broth: true,
    heavy: true,
    bowl: true,
    savory: true,
    meat: true,
    noodle: true,
  }),
  makeFood('tom_yum', 'Tom Yum', '#EA580C', {
    broth: true,
    heavy: true,
    bowl: true,
    savory: true,
    spicy: true,
    meat: true,
    seafood: true,
  }),
  makeFood('es_campur', 'Es Campur', '#DB2777', {
    broth: true,
    cold: true,
    bowl: true,
    indonesian: true,
    sweet: true,
  }),
  makeFood('nasi_goreng', 'Nasi Goreng', '#B91C1C', {
    heavy: true,
    indonesian: true,
    savory: true,
    fried: true,
    meat: true,
    chicken: true,
    rice: true,
  }),
  makeFood('ayam_geprek', 'Ayam Geprek', '#DC2626', {
    heavy: true,
    indonesian: true,
    savory: true,
    spicy: true,
    fried: true,
    meat: true,
    chicken: true,
    rice: true,
  }),
  makeFood('rendang', 'Rendang', '#78350F', {
    heavy: true,
    indonesian: true,
    savory: true,
    spicy: true,
    meat: true,
    beef: true,
    sauce: true,
  }),
  makeFood('sate_ayam', 'Sate Ayam', '#92400E', {
    heavy: true,
    indonesian: true,
    savory: true,
    grilled: true,
    meat: true,
    chicken: true,
    sauce: true,
  }),
  makeFood('gado_gado', 'Gado-Gado', '#15803D', {
    heavy: true,
    indonesian: true,
    savory: true,
    sauce: true,
  }),
  makeFood('martabak_manis', 'Martabak Manis', '#D97706', {
    indonesian: true,
    sweet: true,
    grilled: true,
    breadCheese: true,
  }),
  makeFood('pisang_goreng', 'Pisang Goreng', '#CA8A04', {
    indonesian: true,
    sweet: true,
    fried: true,
  }),
  makeFood('klepon', 'Klepon', '#16A34A', {
    indonesian: true,
    sweet: true,
    rice: true,
  }),
  makeFood('pizza', 'Pizza', '#DC2626', {
    heavy: true,
    savory: true,
    grilled: true,
    meat: true,
    sauce: true,
    breadCheese: true,
  }),
  makeFood('burger', 'Burger', '#B45309', {
    heavy: true,
    savory: true,
    grilled: true,
    meat: true,
    beef: true,
    breadCheese: true,
  }),
  makeFood('steak', 'Steak', '#7F1D1D', {
    heavy: true,
    savory: true,
    grilled: true,
    meat: true,
    beef: true,
    sauce: true,
  }),
  makeFood('spaghetti', 'Spaghetti', '#C2410C', {
    heavy: true,
    savory: true,
    meat: true,
    beef: true,
    noodle: true,
    sauce: true,
  }),
  makeFood('sushi', 'Sushi', '#0F766E', {
    heavy: true,
    cold: true,
    savory: true,
    meat: true,
    seafood: true,
    rice: true,
  }),
  makeFood('kentang_goreng', 'Kentang Goreng', '#EAB308', {
    savory: true,
    fried: true,
  }),
  makeFood('donat', 'Donat', '#EC4899', {
    sweet: true,
    fried: true,
    breadCheese: true,
  }),
  makeFood('es_krim', 'Es Krim', '#0284C7', {
    cold: true,
    sweet: true,
  }),
];

export const GW_FOOD_MAP = new Map<string, GWFoodItem>(
  GW_FOODS.map((f) => [f.id, f]),
);

export const FOOD_PRESET_QUESTIONS: readonly PresetQuestion[] = [
  { id: 'food_broth', category: 'Penyajian & Jenis', text: 'Apakah makanan ini berkuah?' },
  { id: 'food_heavy', category: 'Penyajian & Jenis', text: 'Apakah termasuk makanan berat?' },
  { id: 'food_cold', category: 'Penyajian & Jenis', text: 'Apakah disajikan dingin / memakai es?' },
  { id: 'food_bowl', category: 'Penyajian & Jenis', text: 'Apakah biasanya disajikan di mangkuk?' },
  { id: 'food_indonesian', category: 'Penyajian & Jenis', text: 'Apakah kuliner khas Indonesia?' },
  { id: 'food_sweet', category: 'Rasa & Olahan', text: 'Apakah dominan rasa manis?' },
  { id: 'food_savory', category: 'Rasa & Olahan', text: 'Apakah dominan rasa gurih / asin?' },
  { id: 'food_spicy', category: 'Rasa & Olahan', text: 'Apakah identik dengan rasa pedas / sambal?' },
  { id: 'food_fried', category: 'Rasa & Olahan', text: 'Apakah diolah dengan cara digoreng?' },
  { id: 'food_grilled', category: 'Rasa & Olahan', text: 'Apakah diolah dengan dibakar atau dipanggang?' },
  { id: 'food_sauce', category: 'Rasa & Olahan', text: 'Apakah memakai bumbu kacang atau saus kental?' },
  { id: 'food_meat', category: 'Bahan Utama', text: 'Apakah mengandung daging, ayam, atau ikan?' },
  { id: 'food_chicken', category: 'Bahan Utama', text: 'Apakah bahan utamanya daging ayam?' },
  { id: 'food_beef', category: 'Bahan Utama', text: 'Apakah bahan utamanya daging sapi?' },
  { id: 'food_seafood', category: 'Bahan Utama', text: 'Apakah mengandung ikan atau seafood?' },
  { id: 'food_noodle', category: 'Bahan Utama', text: 'Apakah berbahan mi atau pasta?' },
  { id: 'food_rice', category: 'Bahan Utama', text: 'Apakah berbahan nasi atau beras/ketan?' },
  { id: 'food_bread_cheese', category: 'Bahan Utama', text: 'Apakah memakai roti, adonan kue, atau keju?' },
];

export function evaluateFoodPresetQuestion(food: GWFoodItem, presetId: string): boolean {
  const t = food.traits;
  switch (presetId) {
    case 'food_broth':
      return t.broth;
    case 'food_heavy':
      return t.heavy;
    case 'food_cold':
      return t.cold;
    case 'food_bowl':
      return t.bowl;
    case 'food_indonesian':
      return t.indonesian;
    case 'food_sweet':
      return t.sweet;
    case 'food_savory':
      return t.savory;
    case 'food_spicy':
      return t.spicy;
    case 'food_fried':
      return t.fried;
    case 'food_grilled':
      return t.grilled;
    case 'food_sauce':
      return t.sauce;
    case 'food_meat':
      return t.meat;
    case 'food_chicken':
      return t.chicken;
    case 'food_beef':
      return t.beef;
    case 'food_seafood':
      return t.seafood;
    case 'food_noodle':
      return t.noodle;
    case 'food_rice':
      return t.rice;
    case 'food_bread_cheese':
      return t.breadCheese;
    default:
      return false;
  }
}

export function getFoodTraitBadges(food: GWFoodItem): string[] {
  const t = food.traits;
  const badges: string[] = [
    t.indonesian ? 'Kuliner Indonesia' : 'Kuliner Internasional',
    t.heavy ? 'Makanan Berat' : 'Camilan / Penutup',
    t.broth ? 'Berkuah' : 'Tanpa Kuah',
  ];

  if (t.cold) badges.push('Disajikan Dingin');
  if (t.bowl) badges.push('Disajikan di Mangkuk');
  if (t.sweet) badges.push('Rasa Manis');
  if (t.savory) badges.push('Rasa Gurih');
  if (t.spicy) badges.push('Pedas / Bersambal');
  if (t.fried) badges.push('Digoreng');
  if (t.grilled) badges.push('Dibakar / Dipanggang');
  if (t.chicken) badges.push('Daging Ayam');
  if (t.beef) badges.push('Daging Sapi');
  if (t.seafood) badges.push('Ikan / Seafood');
  if (t.noodle) badges.push('Mi / Pasta');
  if (t.rice) badges.push('Nasi / Beras');
  if (t.sauce) badges.push('Bumbu Kacang / Saus Kental');
  if (t.breadCheese) badges.push('Roti / Adonan / Keju');

  return badges;
}
