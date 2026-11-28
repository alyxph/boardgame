export const gameCatalog = {
  sequence: {
    title: 'Sequence',
    image: '/images/sequence-cover.jpg',
    alt: 'Papan Sequence dengan kartu dan chip di atas meja',
    players: '2–12 pemain',
    category: 'Strategi kartu',
    description: 'Mainkan kartu dan susun lima chip sejajar sebelum tim lawan.',
    tone: 'sequence',
  },
  guesswho: {
    title: 'Guess What?',
    image: '/images/guess-who-cover.jpg',
    alt: 'Papan biru dengan deretan kartu karakter',
    players: '2 pemain',
    category: 'Tebak kartu',
    description: 'Ajukan pertanyaan ya atau tidak dan temukan kartu rahasia lawan.',
    tone: 'guess',
  },
  domino: {
    title: 'Domino',
    image: '/images/domino-cover.jpg',
    alt: 'Ubin domino tersusun di atas alas gelap',
    players: '2–4 pemain',
    category: 'Solo & tim',
    description: 'Sambungkan angka yang sama dan habiskan ubin sebelum lawan.',
    tone: 'domino',
  },
  quoridor: {
    title: 'Quoridor 2.5D',
    image: '/images/quoridor-cover.jpg',
    alt: 'Papan dengan bidak dan penghalang kayu',
    players: '2 / 4 pemain',
    category: 'Balapan strategi',
    description: 'Cari rute ke seberang papan sambil mengatur posisi penghalang.',
    tone: 'sequence',
  },
} as const;

export type SelectedGame = keyof typeof gameCatalog;
