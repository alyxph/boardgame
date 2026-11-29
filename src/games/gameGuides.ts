import type { SelectedGame } from '../components/HomeScreen';

interface GuideSection {
  title: string;
  items: { label: string; text: string }[];
  ordered?: boolean;
}

interface GameGuide {
  name: string;
  objective: string;
  sections: GuideSection[];
}

export const gameGuides: Record<SelectedGame, GameGuide> = {
  sequence: {
    name: 'Sequence',
    objective: 'Susun lima chip tim Anda dalam satu garis mendatar, tegak, atau diagonal. Anda bisa memilih mode Target (2 Sequence di 2 tim / 1 Sequence di 3 tim) atau mode Sampai Habis (kumpulkan Sequence terbanyak hingga papan penuh atau seluruh kartu habis).',
    sections: [
      {
        title: 'Cara mengambil giliran',
        ordered: true,
        items: [
          { label: 'Pilih kartu dari tangan.', text: 'Papan akan menandai petak yang bisa Anda mainkan.' },
          { label: 'Ketuk petak yang ditandai.', text: 'Untuk kartu biasa, pilih salah satu petak kosong dengan angka dan lambang yang sama. Kartu pengganti diambil otomatis.' },
        ],
      },
      {
        title: 'Kartu dan petak khusus',
        items: [
          { label: 'Jack dua mata (J♦, J♣).', text: 'Letakkan chip di petak kosong mana pun.' },
          { label: 'Jack satu mata (J♠, J♥).', text: 'Cabut satu chip lawan yang belum terkunci dalam Sequence.' },
          { label: 'Petak sudut.', text: 'Keempat sudut boleh dihitung sebagai chip tim mana pun.' },
          { label: 'Kartu mati.', text: 'Jika kedua petak kartu biasa sudah terisi, pilih kartu itu lalu gunakan tombol Tukar. Penukaran tersedia sekali per giliran.' },
        ],
      },
    ],
  },
  guesswho: {
    name: 'Guess What?',
    objective: 'Temukan kartu rahasia lawan (Tebak Orang, Tebak Makanan, atau Tebak Angka) lebih dulu. Satu tebakan mengakhiri permainan. Jika tebakan salah, lawan menang.',
    sections: [
      {
        title: 'Cara bermain',
        ordered: true,
        items: [
          { label: 'Pilih karakter rahasia.', text: 'Ketuk satu wajah dan konfirmasi. Lawan akan berusaha menebak pilihan Anda.' },
          { label: 'Ajukan pertanyaan Ya/Tidak.', text: 'Saat giliran Anda, pilih pertanyaan dari daftar atau tulis sendiri, misalnya “Apakah karaktermu berkacamata?” Saat lawan bertanya, jawab sesuai karakter Anda.' },
          { label: 'Tutup wajah yang tidak cocok.', text: 'Jika jawabannya “Ya”, tutup wajah yang tidak berkacamata. Ketuk wajah untuk menutupnya atau gunakan Tutup Otomatis saat tersedia.' },
          { label: 'Akhiri giliran atau tebak.', text: 'Tekan Akhiri Giliran agar lawan bisa bertanya. Saat yakin, tekan Tebak, pilih wajah yang dimaksud, lalu konfirmasi.' },
        ],
      },
    ],
  },
  domino: {
    name: 'Domino',
    objective: 'Habiskan ubin tangan lebih dulu atau sisakan jumlah titik paling sedikit saat permainan buntu. Main sendiri di mode Solo atau berpasangan di Tim 2 lawan 2.',
    sections: [
      {
        title: 'Cara mengambil giliran',
        ordered: true,
        items: [
          { label: 'Pilih ubin dari tangan.', text: 'Cocokkan salah satu angkanya dengan ujung kiri atau kanan rangkaian. Contoh, ubin 2–5 bisa disambungkan ke ujung bernilai 5.' },
          { label: 'Pilih ujung yang cocok.', text: 'Jika kedua ujung cocok, Anda bisa memilih salah satunya.' },
          { label: 'Ambil ubin jika tidak ada yang cocok.', text: 'Di mode Solo, ambil ubin dari tumpukan bila masih tersedia. Lewati giliran jika tumpukan habis atau di mode tim.' },
        ],
      },
      {
        title: 'Skor dan pemenang',
        items: [
          { label: 'Akhir ronde.', text: 'Ronde selesai ketika tangan seseorang kosong atau semua pemain tidak bisa jalan. Saat buntu, pemain atau tim dengan jumlah titik tersisa paling sedikit menang. Jika imbang, ronde seri.' },
          { label: 'Target skor.', text: 'Pemenang ronde mendapat jumlah titik yang tersisa di tangan lawan. Pemain atau tim pertama yang mencapai target skor di lobi memenangkan pertandingan.' },
        ],
      },
    ],
  },
  quoridor: {
    name: 'Quoridor 2.5D',
    objective: 'Gerakkan bidak Anda menuju garis finish berwarna milik Anda di sisi seberang papan 9×9 lebih dulu daripada lawan.',
    sections: [
      {
        title: 'Persiapan & modal awal',
        items: [
          { label: 'Mode 2 Pemain.', text: 'Masing-masing pemain mulai dengan 10 tembok penghalang dan harus mencapai baris seberang.' },
          { label: 'Mode 4 Pemain.', text: 'Keempat pemain mulai dari tiap sisi papan dengan 5 tembok penghalang dan target sisi berlawanan.' },
        ],
      },
      {
        title: 'Cara mengambil giliran',
        ordered: true,
        items: [
          { label: 'Gerakkan bidak 1 petak.', text: 'Ketuk petak bercincin untuk pindah ke atas, bawah, kiri, atau kanan yang tidak terhalang tembok.' },
          { label: 'Lompat lurus atau diagonal.', text: 'Jika berhadapan langsung dengan bidak lawan tanpa tembok pemisah, Anda boleh melompat tepat ke belakangnya—atau melompat serong ke kiri/kanan bila petak belakang lawan tertutup tembok, tepi papan, atau bidak lain.' },
          { label: 'Atau pasang 1 tembok.', text: 'Pilih Tembok Horizontal atau Tembok Vertikal lalu arahkan ke celah papan. Di HP, tap sekali untuk pratinjau hijau/merah lalu tap Pasang Tembok.' },
        ],
      },
      {
        title: 'Aturan tembok & kontrol kamera',
        items: [
          { label: 'Dilarang mengurung total.', text: 'Tembok tidak boleh tumpang tindih, menyilang, atau menutup seluruh jalur semua pemain menuju garis finish.' },
          { label: 'Kamera & shortcut.', text: 'Geser papan untuk memutar sudut pandang 2.5D, tekan tombol Sudut 2.5D / Tampak Atas (shortcut V) untuk mengintip di balik tembok, atau R untuk memutar orientasi tembok.' },
        ],
      },
    ],
  },
  tacta: {
    name: 'Tacta',
    objective: 'Kumpulkan titik poin putih terbanyak yang masih terlihat di akhir permainan saat seluruh kartu telah dimainkan.',
    sections: [
      {
        title: 'Cara mengambil giliran',
        ordered: true,
        items: [
          { label: 'Pilih kartu mana saja dari tangan.', text: 'Seluruh sisa kartu di tangan ditampilkan terbuka. Saat kartu dipilih, bentuk di papan yang cocok akan menyala otomatis.' },
          { label: 'Ketuk bentuk bercahaya atau seret langsung.', text: 'Ketuk bentuk yang menyala untuk melihat pratinjau lalu gunakan Opsi Lain (R) / Balik (F) dan tekan Pasang, atau langsung seret dan lepaskan kartu ke bentuk tersebut.' },
          { label: 'Putar manual bila perlu.', text: 'Gunakan tombol Putar -45° / +45° (Q/R) dan Balik (F) kapan saja saat memilih atau menyeret kartu.' },
        ],
      },
      {
        title: 'Aturan penempatan & skor',
        items: [
          { label: 'Selalu di lapisan atas.', text: 'Kartu baru selalu diletakkan di atas kartu lama dengan menempelkan bentuk yang sama persis (persegi, persegi panjang, atau segitiga), kecuali dilarang menutupi 100% luas satu kartu lama.' },
          { label: 'Titik poin terlihat.', text: 'Setiap titik poin putih bernilai +1 hanya jika tidak tertutup oleh kartu mana pun di atasnya. Jika tidak ada langkah legal, tekan Lewati.' },
        ],
      },
    ],
  },
  trivia: {
    name: 'Trivia Cepat',
    objective: 'Kumpulkan poin terbanyak dengan menjawab soal cerdas cermat secara tepat dan secepat mungkin.',
    sections: [
      {
        title: 'Alur setiap soal',
        ordered: true,
        items: [
          { label: 'Baca soal di kartu utama.', text: 'Setelah hitung mundur, soal dan empat pilihan jawaban muncul serentak untuk semua pemain.' },
          { label: 'Kunci jawaban secepatnya.', text: 'Ketuk salah satu pilihan (atau tekan tombol keyboard 1–4 / A–D). Pilihan hanya bisa diklik satu kali per soal.' },
          { label: 'Reveal & klasemen.', text: 'Setelah semua menjawab atau waktu habis, kunci jawaban dan fakta singkat ditampilkan sebelum lanjut ke soal berikutnya.' },
        ],
      },
      {
        title: 'Sistem poin kecepatan',
        items: [
          { label: 'Poin dasar kecepatan (400–1.000).', text: 'Jawaban benar langsung memberi hingga 1.000 poin jika dijawab instan, dan turun bertahap hingga 400 poin menjelang waktu habis.' },
          { label: 'Bonus Tercepat & Streak.', text: 'Penjawab benar #1 mendapat tambahan +100 poin (#2 mendapat +50 jika peserta 3 orang atau lebih). Menjawab benar 3 soal berturut-turut atau lebih memberi bonus streak hingga +150 poin.' },
        ],
      },
    ],
  },
  checkers: {
    name: 'Checkers & Draughts',
    objective: 'Habiskan seluruh bidak lawan atau blokir semua langkah legal lawan untuk memenangkan pertandingan.',
    sections: [
      {
        title: 'Checkers Klasik (8×8)',
        items: [
          { label: 'Gerak & makan.', text: 'Bidak biasa maju 1 petak diagonal dan melompati bidak lawan ke depan. Fitur Wajib Makan secara bawaan Off dan dapat dinyalakan oleh Host kapan saja di pengaturan.' },
          { label: 'Lompat berantai & Raja.', text: 'Lompatan berantai berlanjut dengan bidak yang sama hingga tidak ada tangkapan lagi. Mendarat di baris ujung lawan langsung promosi menjadi Raja (di Klasik, giliran berakhir setelah promosi).' },
        ],
      },
      {
        title: 'Draughts Internasional / Raja Terbang',
        items: [
          { label: 'Tangkap segala arah & Raja Terbang.', text: 'Bidak biasa boleh menangkap ke depan maupun ke belakang. Raja Terbang dapat meluncur bebas dan melompati bidak lawan dari jarak jauh di garis diagonal.' },
          { label: 'Wajib Tangkap Terbanyak.', text: 'Saat Wajib Makan aktif dan ada beberapa jalur tangkap, Anda wajib memilih jalur yang memakan bidak lawan paling banyak. Bidak yang dilompati baru diangkat setelah rantai selesai.' },
        ],
      },
      {
        title: 'Hasil Seri',
        items: [
          { label: 'Seri otomatis atau sepakat.', text: 'Permainan seri otomatis setelah 40 langkah beruntun hanya menggeser Raja, pengulangan posisi 3 kali, atau melalui persetujuan Tawarkan Seri.' },
        ],
      },
    ],
  },
};
