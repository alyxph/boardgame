import type {
  BoardTile,
  MonopolyCard,
  PropertyColorGroup,
} from './types';

export const MONOPOLY_TOKENS: ReadonlyArray<{
  label: string;
  symbol: string;
  bg: string;
  border: string;
}> = [
  { label: 'Merah', symbol: '▲', bg: '#DC2626', border: '#991B1B' },
  { label: 'Biru', symbol: '●', bg: '#2563EB', border: '#1E40AF' },
  { label: 'Kuning', symbol: '★', bg: '#EAB308', border: '#A16207' },
  { label: 'Hijau', symbol: '◆', bg: '#16A34A', border: '#166534' },
  { label: 'Ungu', symbol: '■', bg: '#9333EA', border: '#6B21A8' },
  { label: 'Oranye', symbol: '✦', bg: '#EA580C', border: '#9A3412' },
];

export const COLOR_GROUP_META: Record<
  PropertyColorGroup,
  { label: string; color: string; textColor: string; tiles: readonly number[] }
> = {
  brown: { label: 'Cokelat', color: '#8B4513', textColor: '#FFFFFF', tiles: [1, 3] },
  lightblue: { label: 'Biru Muda', color: '#38BDF8', textColor: '#0F172A', tiles: [6, 8, 9] },
  pink: { label: 'Merah Muda', color: '#EC4899', textColor: '#FFFFFF', tiles: [11, 13, 14] },
  orange: { label: 'Oranye', color: '#F97316', textColor: '#FFFFFF', tiles: [16, 18, 19] },
  red: { label: 'Merah', color: '#DC2626', textColor: '#FFFFFF', tiles: [21, 23, 24] },
  yellow: { label: 'Kuning', color: '#EAB308', textColor: '#0F172A', tiles: [26, 27, 29] },
  green: { label: 'Hijau', color: '#16A34A', textColor: '#FFFFFF', tiles: [31, 32, 34] },
  darkblue: { label: 'Biru Tua', color: '#1D4ED8', textColor: '#FFFFFF', tiles: [37, 39] },
};

export const BUILDING_TIER_LABELS = [
  'Tanah',
  'Villa',
  'Gedung',
  'Hotel',
  'Grand Hotel',
  'Landmark',
] as const;

export const RAILROAD_INDICES = [5, 15, 25, 35] as const;
export const UTILITY_INDICES = [12, 28] as const;

export const BOARD_TILES: readonly BoardTile[] = [
  { index: 0, name: 'START', shortName: 'START', kind: 'go' },
  {
    index: 1,
    name: 'Bangkok',
    shortName: 'Bangkok',
    landmarkName: 'Grand Palace',
    kind: 'property',
    group: 'brown',
    price: 60,
    houseCost: 50,
    rents: [2, 10, 30, 90, 160, 250],
  },
  { index: 2, name: 'Dana Umum', shortName: 'Dana', kind: 'community' },
  {
    index: 3,
    name: 'Beijing',
    shortName: 'Beijing',
    landmarkName: 'Kota Terlarang',
    kind: 'property',
    group: 'brown',
    price: 60,
    houseCost: 50,
    rents: [4, 20, 60, 180, 320, 450],
  },
  {
    index: 4,
    name: 'Pajak Penghasilan',
    shortName: 'Pajak $200',
    kind: 'tax',
    taxAmount: 200,
  },
  {
    index: 5,
    name: 'Pulau Bintan',
    shortName: 'Bintan',
    kind: 'railroad',
    price: 200,
  },
  {
    index: 6,
    name: 'Taipei',
    shortName: 'Taipei',
    landmarkName: 'Taipei 101',
    kind: 'property',
    group: 'lightblue',
    price: 100,
    houseCost: 50,
    rents: [6, 30, 90, 270, 400, 550],
  },
  { index: 7, name: 'Kesempatan', shortName: 'Ksmptn', kind: 'chance' },
  {
    index: 8,
    name: 'New Delhi',
    shortName: 'New Delhi',
    landmarkName: 'Taj Mahal',
    kind: 'property',
    group: 'lightblue',
    price: 100,
    houseCost: 50,
    rents: [6, 30, 90, 270, 400, 550],
  },
  {
    index: 9,
    name: 'Seoul',
    shortName: 'Seoul',
    landmarkName: 'N Seoul Tower',
    kind: 'property',
    group: 'lightblue',
    price: 120,
    houseCost: 50,
    rents: [8, 40, 100, 300, 450, 600],
  },
  { index: 10, name: 'Pulau Terpencil', shortName: 'Pulau', kind: 'jail' },
  {
    index: 11,
    name: 'Kairo',
    shortName: 'Kairo',
    landmarkName: 'Piramida Giza',
    kind: 'property',
    group: 'pink',
    price: 140,
    houseCost: 100,
    rents: [10, 50, 150, 450, 625, 750],
  },
  {
    index: 12,
    name: 'PLN Listrik',
    shortName: 'PLN',
    kind: 'utility',
    price: 150,
  },
  {
    index: 13,
    name: 'Tokyo',
    shortName: 'Tokyo',
    landmarkName: 'Tokyo Tower',
    kind: 'property',
    group: 'pink',
    price: 140,
    houseCost: 100,
    rents: [10, 50, 150, 450, 625, 750],
  },
  {
    index: 14,
    name: 'Sydney',
    shortName: 'Sydney',
    landmarkName: 'Opera House',
    kind: 'property',
    group: 'pink',
    price: 160,
    houseCost: 100,
    rents: [12, 60, 180, 500, 700, 900],
  },
  {
    index: 15,
    name: 'Pulau Phuket',
    shortName: 'Phuket',
    kind: 'railroad',
    price: 200,
  },
  {
    index: 16,
    name: 'Singapura',
    shortName: 'Singapura',
    landmarkName: 'Marina Bay',
    kind: 'property',
    group: 'orange',
    price: 180,
    houseCost: 100,
    rents: [14, 70, 200, 550, 750, 950],
  },
  { index: 17, name: 'Dana Umum', shortName: 'Dana', kind: 'community' },
  {
    index: 18,
    name: 'Sao Paulo',
    shortName: 'Sao Paulo',
    landmarkName: 'Patung Kristus',
    kind: 'property',
    group: 'orange',
    price: 180,
    houseCost: 100,
    rents: [14, 70, 200, 550, 750, 950],
  },
  {
    index: 19,
    name: 'Praha',
    shortName: 'Praha',
    landmarkName: 'Kastil Praha',
    kind: 'property',
    group: 'orange',
    price: 200,
    houseCost: 100,
    rents: [16, 80, 220, 600, 800, 1000],
  },
  { index: 20, name: 'Festival Dunia', shortName: 'Festival', kind: 'free_parking' },
  {
    index: 21,
    name: 'Berlin',
    shortName: 'Berlin',
    landmarkName: 'Gerbang Brandenburg',
    kind: 'property',
    group: 'red',
    price: 220,
    houseCost: 150,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  { index: 22, name: 'Kesempatan', shortName: 'Ksmptn', kind: 'chance' },
  {
    index: 23,
    name: 'Moskow',
    shortName: 'Moskow',
    landmarkName: 'Katedral St. Basil',
    kind: 'property',
    group: 'red',
    price: 220,
    houseCost: 150,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  {
    index: 24,
    name: 'Jenewa',
    shortName: 'Jenewa',
    landmarkName: "Jet d'Eau",
    kind: 'property',
    group: 'red',
    price: 240,
    houseCost: 150,
    rents: [20, 100, 300, 750, 925, 1100],
  },
  {
    index: 25,
    name: 'Pulau Hawaii',
    shortName: 'Hawaii',
    kind: 'railroad',
    price: 200,
  },
  {
    index: 26,
    name: 'Roma',
    shortName: 'Roma',
    landmarkName: 'Colosseum',
    kind: 'property',
    group: 'yellow',
    price: 260,
    houseCost: 150,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  {
    index: 27,
    name: 'London',
    shortName: 'London',
    landmarkName: 'Big Ben',
    kind: 'property',
    group: 'yellow',
    price: 260,
    houseCost: 150,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  {
    index: 28,
    name: 'PDAM Air',
    shortName: 'PDAM',
    kind: 'utility',
    price: 150,
  },
  {
    index: 29,
    name: 'Paris',
    shortName: 'Paris',
    landmarkName: 'Menara Eiffel',
    kind: 'property',
    group: 'yellow',
    price: 280,
    houseCost: 150,
    rents: [24, 120, 360, 850, 1025, 1200],
  },
  { index: 30, name: 'Ke Pulau Terpencil', shortName: 'Ke Pulau', kind: 'go_to_jail' },
  {
    index: 31,
    name: 'Dubai',
    shortName: 'Dubai',
    landmarkName: 'Burj Khalifa',
    kind: 'property',
    group: 'green',
    price: 300,
    houseCost: 200,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  {
    index: 32,
    name: 'New York',
    shortName: 'New York',
    landmarkName: 'Patung Liberty',
    kind: 'property',
    group: 'green',
    price: 300,
    houseCost: 200,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  { index: 33, name: 'Dana Umum', shortName: 'Dana', kind: 'community' },
  {
    index: 34,
    name: 'Los Angeles',
    shortName: 'LA',
    landmarkName: 'Hollywood Sign',
    kind: 'property',
    group: 'green',
    price: 320,
    houseCost: 200,
    rents: [28, 150, 450, 1000, 1200, 1400],
  },
  {
    index: 35,
    name: 'Pulau Maldives',
    shortName: 'Maldives',
    kind: 'railroad',
    price: 200,
  },
  { index: 36, name: 'Kesempatan', shortName: 'Ksmptn', kind: 'chance' },
  {
    index: 37,
    name: 'Bali',
    shortName: 'Bali',
    landmarkName: 'Pura Ulun Danu',
    kind: 'property',
    group: 'darkblue',
    price: 350,
    houseCost: 200,
    rents: [35, 175, 500, 1100, 1300, 1500],
  },
  {
    index: 38,
    name: 'Pajak Mewah',
    shortName: 'Pajak $100',
    kind: 'tax',
    taxAmount: 100,
  },
  {
    index: 39,
    name: 'Jakarta',
    shortName: 'Jakarta',
    landmarkName: 'Monas',
    kind: 'property',
    group: 'darkblue',
    price: 400,
    houseCost: 200,
    rents: [50, 200, 600, 1400, 1700, 2000],
  },
];

export const CHANCE_CARDS: readonly MonopolyCard[] = [
  {
    id: 'ch-go',
    deck: 'chance',
    title: 'Maju ke START',
    description: 'Maju langsung ke petak START dan terima gaji $200.',
    effect: { kind: 'move_to', targetIndex: 0, collectGo: true },
  },
  {
    id: 'ch-menteng',
    deck: 'chance',
    title: 'Terbang ke Jakarta',
    description: 'Langsung menuju Jakarta (petak 39).',
    effect: { kind: 'move_to', targetIndex: 39, collectGo: true },
  },
  {
    id: 'ch-makassar',
    deck: 'chance',
    title: 'Kunjungan Bisnis ke Berlin',
    description: 'Maju ke Berlin. Jika melewati START, terima $200.',
    effect: { kind: 'move_to', targetIndex: 21, collectGo: true },
  },
  {
    id: 'ch-malang',
    deck: 'chance',
    title: 'Liburan ke Kairo',
    description: 'Maju ke Kairo. Jika melewati START, terima $200.',
    effect: { kind: 'move_to', targetIndex: 11, collectGo: true },
  },
  {
    id: 'ch-rail',
    deck: 'chance',
    title: 'Wisata Pulau Ekspres',
    description: 'Maju ke Pulau Wisata terdekat. Jika sudah dimiliki, bayar sewa 2× lipat.',
    effect: { kind: 'nearest_railroad' },
  },
  {
    id: 'ch-util',
    deck: 'chance',
    title: 'Inspeksi Utilitas',
    description: 'Maju ke fasilitas PLN/PDAM terdekat.',
    effect: { kind: 'nearest_utility' },
  },
  {
    id: 'ch-div',
    deck: 'chance',
    title: 'Dividen Saham Bank',
    description: 'Bank membayar dividen sebesar $50 kepada Anda.',
    effect: { kind: 'cash', delta: 50 },
  },
  {
    id: 'ch-jailfree',
    deck: 'chance',
    title: 'Kartu Bebas Penjara',
    description: 'Simpan kartu ini untuk keluar dari penjara kapan saja tanpa membayar denda.',
    effect: { kind: 'jail_free' },
  },
  {
    id: 'ch-back3',
    deck: 'chance',
    title: 'Salah Jalan',
    description: 'Mundur 3 langkah dari posisi Anda sekarang.',
    effect: { kind: 'move_rel', steps: -3 },
  },
  {
    id: 'ch-jail',
    deck: 'chance',
    title: 'Ditahan Polisi!',
    description: 'Masuk Penjara secara langsung tanpa melewati START.',
    effect: { kind: 'go_to_jail' },
  },
  {
    id: 'ch-repairs',
    deck: 'chance',
    title: 'Renovasi Bangunan',
    description: 'Bayar biaya perbaikan: $25 per rumah dan $100 per hotel yang Anda miliki.',
    effect: { kind: 'repairs', perHouse: 25, perHotel: 100 },
  },
  {
    id: 'ch-chair',
    deck: 'chance',
    title: 'Ketua Dewan Kota',
    description: 'Terpilih sebagai ketua dewan. Bayar $50 kepada setiap pemain aktif.',
    effect: { kind: 'to_all_players', amount: 50 },
  },
];

export const COMMUNITY_CARDS: readonly MonopolyCard[] = [
  {
    id: 'cm-go',
    deck: 'community',
    title: 'Maju ke START',
    description: 'Maju langsung ke petak START dan terima $200.',
    effect: { kind: 'move_to', targetIndex: 0, collectGo: true },
  },
  {
    id: 'cm-bankerr',
    deck: 'community',
    title: 'Kesalahan Audit Bank',
    description: 'Keuntungan memihak Anda! Terima $200 dari Bank.',
    effect: { kind: 'cash', delta: 200 },
  },
  {
    id: 'cm-doctor',
    deck: 'community',
    title: 'Biaya Dokter',
    description: 'Bayar tagihan pemeriksaan kesehatan sebesar $50.',
    effect: { kind: 'cash', delta: -50 },
  },
  {
    id: 'cm-stock',
    deck: 'community',
    title: 'Penjualan Obligasi',
    description: 'Terima keuntungan $50 dari penjualan obligasi.',
    effect: { kind: 'cash', delta: 50 },
  },
  {
    id: 'cm-jailfree',
    deck: 'community',
    title: 'Kartu Bebas Penjara',
    description: 'Gunakan kartu ini kapan saja untuk bebas dari penjara.',
    effect: { kind: 'jail_free' },
  },
  {
    id: 'cm-jail',
    deck: 'community',
    title: 'Pelanggaran Pajak',
    description: 'Masuk Penjara secara langsung tanpa mengambil gaji START.',
    effect: { kind: 'go_to_jail' },
  },
  {
    id: 'cm-bday',
    deck: 'community',
    title: 'Hari Ulang Tahun!',
    description: 'Terima hadiah $10 dari setiap pemain aktif.',
    effect: { kind: 'from_all_players', amount: 10 },
  },
  {
    id: 'cm-taxrefund',
    deck: 'community',
    title: 'Pengembalian Pajak',
    description: 'Kelebihan pajak dikembalikan. Terima $20.',
    effect: { kind: 'cash', delta: 20 },
  },
  {
    id: 'cm-hospital',
    deck: 'community',
    title: 'Iuran Rumah Sakit',
    description: 'Bayar biaya fasilitas kesehatan kota sebesar $100.',
    effect: { kind: 'cash', delta: -100 },
  },
  {
    id: 'cm-school',
    deck: 'community',
    title: 'Biaya Pendidikan',
    description: 'Bayar uang sekolah sebesar $50.',
    effect: { kind: 'cash', delta: -50 },
  },
  {
    id: 'cm-street',
    deck: 'community',
    title: 'Perbaikan Jalan & Kota',
    description: 'Bayar $40 per rumah dan $115 per hotel yang Anda miliki.',
    effect: { kind: 'repairs', perHouse: 40, perHotel: 115 },
  },
  {
    id: 'cm-inherit',
    deck: 'community',
    title: 'Dana Warisan Keluarga',
    description: 'Terima dana warisan sebesar $100.',
    effect: { kind: 'cash', delta: 100 },
  },
];

export const MONOPOLY_CARDS_BY_ID: Record<string, MonopolyCard> = Object.fromEntries(
  [...CHANCE_CARDS, ...COMMUNITY_CARDS].map((card) => [card.id, card]),
);

/**
 * Mengembalikan koordinat CSS Grid 11×11 (1-based) untuk setiap petak 0..39.
 * 0 (START) di kanan bawah (11,11), berputar searah jarum jam:
 * 0..10 bawah kanan->kiri, 10..20 kiri bawah->atas, 20..30 atas kiri->kanan, 30..39 kanan atas->bawah.
 */
export function getBoardGridPosition(index: number): {
  row: number;
  col: number;
  side: 'bottom' | 'left' | 'top' | 'right' | 'corner';
} {
  if (index === 0) return { row: 11, col: 11, side: 'corner' };
  if (index === 10) return { row: 11, col: 1, side: 'corner' };
  if (index === 20) return { row: 1, col: 1, side: 'corner' };
  if (index === 30) return { row: 1, col: 11, side: 'corner' };

  if (index > 0 && index < 10) {
    return { row: 11, col: 11 - index, side: 'bottom' };
  }
  if (index > 10 && index < 20) {
    return { row: 21 - index, col: 1, side: 'left' };
  }
  if (index > 20 && index < 30) {
    return { row: 1, col: index - 19, side: 'top' };
  }
  return { row: index - 29, col: 11, side: 'right' };
}
