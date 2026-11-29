import type { TriviaCategory, TriviaQuestion } from './types';

export const TRIVIA_CATEGORIES: readonly TriviaCategory[] = [
  'film',
  'music',
  'history',
  'science',
  'sports',
  'misc',
] as const;

export const TRIVIA_CATEGORY_META: Record<
  TriviaCategory,
  {
    label: string;
    shortLabel: string;
    color: string;
    badgeBg: string;
    description: string;
  }
> = {
  film: {
    label: 'Film & Serial',
    shortLabel: 'Film',
    color: '#C95248',
    badgeBg: '#FEF2F2',
    description: 'Film Indonesia, animasi, anime & blockbuster',
  },
  music: {
    label: 'Musik',
    shortLabel: 'Musik',
    color: '#7C3AED',
    badgeBg: '#F5F3FF',
    description: 'Band lokal, hits nusantara, OST & pop dunia',
  },
  history: {
    label: 'Sejarah & Nusantara',
    shortLabel: 'Nusantara',
    color: '#15803D',
    badgeBg: '#F0FDF4',
    description: 'Sejarah RI, geografi, kuliner & budaya daerah',
  },
  science: {
    label: 'Pengetahuan Umum & Sains',
    shortLabel: 'Sains',
    color: '#2563EB',
    badgeBg: '#EFF6FF',
    description: 'Antariksa, hewan, teknologi & fakta sehari-hari',
  },
  sports: {
    label: 'Olahraga & Game',
    shortLabel: 'Olahraga',
    color: '#D97706',
    badgeBg: '#FFFBEB',
    description: 'Sepak bola, bulu tangkis, esports & game populer',
  },
  misc: {
    label: 'Serba-Serbi / Acak',
    shortLabel: 'Serba-Serbi',
    color: '#0F766E',
    badgeBg: '#F0FDFA',
    description: 'Istilah populer, tebak cerdas & trivia ringan',
  },
};

export const TRIVIA_QUESTIONS: readonly TriviaQuestion[] = [
  // =========================================================================
  // 1. FILM & SERIAL (20 soal)
  // =========================================================================
  {
    id: 'flm-01',
    category: 'film',
    prompt: 'Siapa pemeran tokoh Rangga dalam film legendaris Ada Apa dengan Cinta?',
    options: ['Nicholas Saputra', 'Reza Rahadian', 'Vino G. Bastian', 'Chicco Jerikho'],
    correctIndex: 0,
    fact: 'Nicholas Saputra memerankan Rangga di film AADC (2002) dan sekuelnya pada 2016.',
  },
  {
    id: 'flm-02',
    category: 'film',
    prompt: 'Film Indonesia manakah yang berlatar sekolah di Pulau Belitung dan diadaptasi dari novel Andrea Hirata?',
    options: ['Laskar Pelangi', 'Sang Pemimpi', 'Negeri 5 Menara', 'Perahu Kertas'],
    correctIndex: 0,
    fact: 'Laskar Pelangi (2008) garapan Riri Riza syuting langsung di Belitung.',
  },
  {
    id: 'flm-03',
    category: 'film',
    prompt: 'Dalam film Studio Ghibli Spirited Away, siapa nama asli tokoh gadis kecil utamanya?',
    options: ['Chihiro Ogino', 'Satsuki Kusakabe', 'Kiki Moriyama', 'San Ashitaka'],
    correctIndex: 0,
    fact: 'Chihiro kemudian diberi nama panggilan "Sen" oleh penyihir Yubaba.',
  },
  {
    id: 'flm-04',
    category: 'film',
    prompt: 'Siapa nama karakter hantu ibu ikonik dalam film horor Pengabdi Setan?',
    options: ['Mawarni Suwono', 'Larasati Wijaya', 'Kartika Dewi', 'Sundel Bolong'],
    correctIndex: 0,
    fact: 'Tokoh Ibu bernama Mawarni Suwono merupakan penyanyi populer di era 1980-an.',
  },
  {
    id: 'flm-05',
    category: 'film',
    prompt: 'Di film Pixar Toy Story, siapa nama pemilik awal mainan Woody dan Buzz Lightyear?',
    options: ['Andy Davis', 'Sid Phillips', 'Bonnie Anderson', 'Molly Reed'],
    correctIndex: 0,
    fact: 'Andy kemudian mewariskan semua mainannya kepada Bonnie pada akhir Toy Story 3.',
  },
  {
    id: 'flm-06',
    category: 'film',
    prompt: 'Dalam serial anime One Piece, apa nama kapal pertama yang dinaiki kelompok Topi Jerami?',
    options: ['Going Merry', 'Thousand Sunny', 'Oro Jackson', 'Moby Dick'],
    correctIndex: 0,
    fact: 'Going Merry dihadiahkan oleh Kaya di Desa Syrup sebelum digantikan Thousand Sunny.',
  },
  {
    id: 'flm-07',
    category: 'film',
    prompt: 'Siapa tokoh koboi yang selalu berpasangan dengan Pitung dalam serial atau film aksi Betawi?',
    options: ['Si Jampang', 'Wiro Sableng', 'Si Pitung', 'Gundala'],
    correctIndex: 0,
    fact: 'Si Jampang dan Si Pitung dikenal sebagai pendekar legendaris dari kisah rakyat Betawi.',
  },
  {
    id: 'flm-08',
    category: 'film',
    prompt: 'Film animasi Indonesia mana yang berkisah tentang anak laki-laki yang ingin membuat pertunjukan pentas seni bersama teman hantunya?',
    options: ['Jumbo', 'Si Juki the Movie', 'Nussa', 'Adit Sopo Jarwo'],
    correctIndex: 0,
    fact: 'Film animasi Jumbo (2025) diproduksi oleh Visinema Studios dan memecahkan rekor penonton animasi lokal.',
  },
  {
    id: 'flm-09',
    category: 'film',
    prompt: 'Dalam Avengers: Endgame, berapa jumlah batu keabadian (Infinity Stones) yang dikumpulkan?',
    options: ['Enam batu', 'Lima batu', 'Tujuh batu', 'Empat batu'],
    correctIndex: 0,
    fact: 'Keenam batu tersebut adalah Space, Mind, Reality, Power, Time, dan Soul Stone.',
  },
  {
    id: 'flm-10',
    category: 'film',
    prompt: 'Serial Netflix asal Korea Selatan mana yang menghadirkan permainan "Lampu Merah, Lampu Hijau"?',
    options: ['Squid Game', 'All of Us Are Dead', 'Sweet Home', 'Alice in Borderland'],
    correctIndex: 0,
    fact: 'Boneka raksasa Young-hee menjadi ikon permainan pertama dalam serial Squid Game.',
  },
  {
    id: 'flm-11',
    category: 'film',
    prompt: 'Siapa sutradara Indonesia yang menggarap film The Raid dan The Raid 2?',
    options: ['Gareth Evans', 'Joko Anwar', 'Timo Tjahjanto', 'Mouly Surya'],
    correctIndex: 0,
    fact: 'Gareth Evans bekerja sama dengan Iko Uwais untuk mempopulerkan pencak silat di kancah dunia.',
  },
  {
    id: 'flm-12',
    category: 'film',
    prompt: 'Di dunia Harry Potter, apa nama olahraga sapu terbang yang dimainkan para penyihir?',
    options: ['Quidditch', 'Triwizard', 'Gobstones', 'Bludgerball'],
    correctIndex: 0,
    fact: 'Harry Potter bermain sebagai Seeker yang bertugas menangkap bola emas Golden Snitch.',
  },
  {
    id: 'flm-13',
    category: 'film',
    prompt: 'Siapa pemeran tokoh Dilan dalam film Dilan 1990?',
    options: ['Iqbaal Ramadhan', 'Jefri Nichol', 'Angga Yunanda', 'Adipati Dolken'],
    correctIndex: 0,
    fact: 'Film adaptasi novel Pidi Baiq ini meraih lebih dari 6 juta penonton di bioskop.',
  },
  {
    id: 'flm-14',
    category: 'film',
    prompt: 'Dalam anime Naruto, makhluk rubah berekor sembilan yang tersegel di tubuh Naruto bernama siapa?',
    options: ['Kurama', 'Shukaku', 'Gyuki', 'Matatabi'],
    correctIndex: 0,
    fact: 'Kurama awalnya ditakuti sebagai Kyuubi sebelum akhirnya menjadi rekan setia Naruto.',
  },
  {
    id: 'flm-15',
    category: 'film',
    prompt: 'Film komedi Indonesia manakah yang dibintangi grup legendaris Dono, Kasino, dan Indro?',
    options: ['Maju Kena Mundur Kena', 'Keluarga Cemara', 'Cek Toko Sebelah', 'Warkop Reborn'],
    correctIndex: 0,
    fact: 'Maju Kena Mundur Kena (1983) adalah salah satu film terlaris Warkop DKI.',
  },
  {
    id: 'flm-16',
    category: 'film',
    prompt: 'Dalam film Disney Coco, alat musik apa yang sangat dicintai tokoh utama Miguel?',
    options: ['Gitar', 'Biola', 'Terompet', 'Akordeon'],
    correctIndex: 0,
    fact: 'Miguel diam-diam belajar bermain gitar dengan menonton rekaman idolanya, Ernesto de la Cruz.',
  },
  {
    id: 'flm-17',
    category: 'film',
    prompt: 'Apa nama julukan ayah mertua dalam film Cek Toko Sebelah karya Ernest Prakasa?',
    options: ['Koh Afuk', 'Engkoh Lim', 'Pak RT', 'Babeh Sabeni'],
    correctIndex: 0,
    fact: 'Tokoh Koh Afuk diperankan oleh Chew Kin Wah dan memenangkan penghargaan aktor pendukung.',
  },
  {
    id: 'flm-18',
    category: 'film',
    prompt: 'Dalam anime Demon Slayer (Kimetsu no Yaiba), siapa nama adik Tanjiro yang berubah menjadi iblis?',
    options: ['Nezuko', 'Kanao', 'Shinobu', 'Mitsuri'],
    correctIndex: 0,
    fact: 'Nezuko Kamado selalu dibawa Tanjiro di dalam kotak kayu agar terlindung dari matahari.',
  },
  {
    id: 'flm-19',
    category: 'film',
    prompt: 'Film keluarga Ngeri-Ngeri Sedap mengangkat latar budaya suku apa di Indonesia?',
    options: ['Suku Batak', 'Suku Minang', 'Suku Jawa', 'Suku Bugis'],
    correctIndex: 0,
    fact: 'Film garapan Bene Dion Rajagukguk ini syuting di kawasan Danau Toba, Sumatera Utara.',
  },
  {
    id: 'flm-20',
    category: 'film',
    prompt: 'Di film Parasite (2019), keluarga Kim berasal dari negara mana?',
    options: ['Korea Selatan', 'Jepang', 'Thailand', 'Taiwan'],
    correctIndex: 0,
    fact: 'Parasite menjadi film berbahasa non-Inggris pertama yang memenangkan Oscar Best Picture.',
  },

  // =========================================================================
  // 2. MUSIK (20 soal)
  // =========================================================================
  {
    id: 'msc-01',
    category: 'music',
    prompt: 'Band asal Yogyakarta mana yang mempopulerkan lagu "Dan" dan "Sephia"?',
    options: ['Sheila on 7', 'Padi', 'Dewa 19', 'Peterpan'],
    correctIndex: 0,
    fact: 'Sheila on 7 dibentuk di Yogyakarta pada tahun 1996 dengan Duta sebagai vokalis.',
  },
  {
    id: 'msc-02',
    category: 'music',
    prompt: 'Siapakah musisi legendaris pencipta lagu "Bento" dan "Bongkar" bersama grup Swami?',
    options: ['Iwan Fals', 'Ebiet G. Ade', 'Chrisye', 'Ahmad Albar'],
    correctIndex: 0,
    fact: 'Lagu Bongkar dirilis pada tahun 1989 melalui album proyek Swami.',
  },
  {
    id: 'msc-03',
    category: 'music',
    prompt: 'Grup musik NOAH sebelumnya dikenal luas di Indonesia dengan nama apa?',
    options: ['Peterpan', 'Ungu', 'Nidji', 'Samsons'],
    correctIndex: 0,
    fact: 'Band asal Bandung ini resmi berganti nama dari Peterpan menjadi NOAH pada 2012.',
  },
  {
    id: 'msc-04',
    category: 'music',
    prompt: 'Lagu "Sial" dan "Kisah Sempurna" dipopulerkan oleh penyanyi solo jebolan Indonesian Idol siapa?',
    options: ['Mahalini', 'Lyodra', 'Tiara Andini', 'Ziva Magnolya'],
    correctIndex: 0,
    fact: 'Mahalini merupakan finalis Indonesian Idol musim kesepuluh asal Bali.',
  },
  {
    id: 'msc-05',
    category: 'music',
    prompt: 'Siapa penyanyi Indonesia yang membawakan lagu "Hati-Hati di Jalan" dalam album Manusia?',
    options: ['Tulus', 'Raisa', 'Afgan', 'Kunto Aji'],
    correctIndex: 0,
    fact: 'Hati-Hati di Jalan menjadi salah satu lagu Indonesia yang paling banyak diputar di Spotify.',
  },
  {
    id: 'msc-06',
    category: 'music',
    prompt: 'Band rock legendaris Inggris mana yang merilis lagu "Bohemian Rhapsody"?',
    options: ['Queen', 'The Beatles', 'Coldplay', 'Pink Floyd'],
    correctIndex: 0,
    fact: 'Bohemian Rhapsody ditulis oleh Freddie Mercury dan dirilis pada album A Night at the Opera (1975).',
  },
  {
    id: 'msc-07',
    category: 'music',
    prompt: 'Lagu K-Pop populer "Dynamite" dan "Butter" dinyanyikan oleh grup mana?',
    options: ['BTS', 'EXO', 'SEVENTEEN', 'NCT 127'],
    correctIndex: 0,
    fact: 'Dynamite (2020) menjadi lagu berbahasa Inggris penuh pertama dari BTS yang memuncaki Billboard Hot 100.',
  },
  {
    id: 'msc-08',
    category: 'music',
    prompt: 'Siapa penyanyi dangdut asal Ngawi yang dijuluki "The Godfather of Broken Heart"?',
    options: ['Didi Kempot', 'Denny Caknan', 'Rhoma Irama', 'Cak Sodiq'],
    correctIndex: 0,
    fact: 'Didi Kempot menciptakan ratusan lagu campursari populer seperti Stasiun Balapan dan Sewu Kutho.',
  },
  {
    id: 'msc-09',
    category: 'music',
    prompt: 'Lagu soundtrack film Laskar Pelangi dinyanyikan oleh grup band Indonesia yang mana?',
    options: ['Nidji', 'd’Masiv', 'Gigi', 'Letto'],
    correctIndex: 0,
    fact: 'Lagu "Laskar Pelangi" oleh Nidji dirilis pada 2008 dan identik dengan filmnya.',
  },
  {
    id: 'msc-10',
    category: 'music',
    prompt: 'Alat musik tradisional asal Nusa Tenggara Timur yang terbuat dari daun lontar berbentuk setengah lingkaran adalah?',
    options: ['Sasando', 'Angklung', 'Kolintang', 'Tifa'],
    correctIndex: 0,
    fact: 'Sasando adalah alat musik petik khas Pulau Rote yang memiliki suara lembut seperti harpa.',
  },
  {
    id: 'msc-11',
    category: 'music',
    prompt: 'Siapakah penulis sekaligus penyanyi lagu nasional "Indonesia Raya"?',
    options: ['W.R. Supratman', 'Ismail Marzuki', 'Ibu Sud', 'H. Mutahar'],
    correctIndex: 0,
    fact: 'Wage Rudolf Supratman pertama kali memperdengarkan lagu ini pada Kongres Pemuda II tahun 1928.',
  },
  {
    id: 'msc-12',
    category: 'music',
    prompt: 'Siapa vokalis utama sekaligus pendiri grup musik Dewa 19 yang juga pemain kibor?',
    options: ['Ahmad Dhani', 'Once Mekel', 'Ari Lasso', 'Andra Ramadhan'],
    correctIndex: 0,
    fact: 'Ahmad Dhani mendirikan Dewa 19 di Surabaya pada tahun 1986 bersama teman sekolahnya.',
  },
  {
    id: 'msc-13',
    category: 'music',
    prompt: 'Penyanyi wanita dunia manakah yang terkenal dengan tur konser bertajuk "The Eras Tour"?',
    options: ['Taylor Swift', 'Ariana Grande', 'Billie Eilish', 'Dua Lipa'],
    correctIndex: 0,
    fact: 'The Eras Tour merangkum perjalanan musik Taylor Swift dari seluruh era albumnya.',
  },
  {
    id: 'msc-14',
    category: 'music',
    prompt: 'Lagu "Kangen" yang terkenal dengan lirik "Kutrima suratmu, tlah kubaca..." merupakan hits milik siapa?',
    options: ['Dewa 19', 'KLa Project', 'Slank', 'Jamrud'],
    correctIndex: 0,
    fact: 'Kangen dirilis pada album perdana Dewa 19 tahun 1992 dengan vokal Ari Lasso.',
  },
  {
    id: 'msc-15',
    category: 'music',
    prompt: 'Girl group K-Pop BLACKPINK memiliki berapa orang anggota?',
    options: ['Empat orang', 'Lima orang', 'Tujuh orang', 'Tiga orang'],
    correctIndex: 0,
    fact: 'Keempat anggota BLACKPINK adalah Jisoo, Jennie, Rosé, dan Lisa.',
  },
  {
    id: 'msc-16',
    category: 'music',
    prompt: 'Lagu legendaris "Lilin-Lilin Kecil" yang ditulis James F. Sundah dipopulerkan oleh penyanyi siapa?',
    options: ['Chrisye', 'Broery Marantika', 'Gombloh', 'Fariz RM'],
    correctIndex: 0,
    fact: 'Lagu ini keluar dari Lomba Cipta Lagu Remaja Prambors tahun 1977.',
  },
  {
    id: 'msc-17',
    category: 'music',
    prompt: 'Pada alat musik gitar akustik standar, biasanya terdapat berapa buah senar?',
    options: ['Enam senar', 'Empat senar', 'Lima senar', 'Delapan senar'],
    correctIndex: 0,
    fact: 'Urutan nada standar gitar 6 senar dari atas ke bawah adalah E-A-D-G-B-E.',
  },
  {
    id: 'msc-18',
    category: 'music',
    prompt: 'Band Coldplay berasal dari negara mana?',
    options: ['Inggris', 'Amerika Serikat', 'Australia', 'Kanada'],
    correctIndex: 0,
    fact: 'Coldplay dibentuk di London pada tahun 1997 oleh Chris Martin dan kawan-kawan.',
  },
  {
    id: 'msc-19',
    category: 'music',
    prompt: 'Siapa penyanyi Indonesia yang sukses merilis lagu "Kartonyono Medot Janji"?',
    options: ['Denny Caknan', 'Happy Asmara', 'Ndarboy Genk', 'Guyon Waton'],
    correctIndex: 0,
    fact: 'Lagu berbahasa Jawa tersebut melambungkan nama Denny Caknan sejak dirilis tahun 2019.',
  },
  {
    id: 'msc-20',
    category: 'music',
    prompt: 'Lagu anak-anak "Cicak-Cicak di Dinding" biasanya dinyanyikan dengan tempo seperti apa?',
    options: ['Sedang dan ceria', 'Sangat lambat', 'Mars militer', 'Rock cepat'],
    correctIndex: 0,
    fact: 'Cicak-Cicak di Dinding adalah salah satu lagu anak tradisional ciptaan A.T. Mahmud.',
  },

  // =========================================================================
  // 3. SEJARAH & NUSANTARA (20 soal)
  // =========================================================================
  {
    id: 'his-01',
    category: 'history',
    prompt: 'Di kota mana teks Proklamasi Kemerdekaan Indonesia pertama kali dirumuskan pada malam 16 Agustus 1945?',
    options: ['Jakarta', 'Rengasdengklok', 'Bandung', 'Yogyakarta'],
    correctIndex: 0,
    fact: 'Teks proklamasi dirumuskan di rumah Laksamana Tadashi Maeda di Jalan Imam Bonjol, Jakarta.',
  },
  {
    id: 'his-02',
    category: 'history',
    prompt: 'Siapakah nama patih Kerajaan Majapahit yang terkenal dengan Sumpah Palapa?',
    options: ['Gajah Mada', 'Hayam Wuruk', 'Ken Arok', 'Raden Wijaya'],
    correctIndex: 0,
    fact: 'Gajah Mada bersumpah tidak akan menikmati palapa sebelum menyatukan Nusantara.',
  },
  {
    id: 'his-03',
    category: 'history',
    prompt: 'Pulau terbesar di wilayah Indonesia yang terbagi dengan Malaysia dan Brunei adalah pulau apa?',
    options: ['Kalimantan', 'Sumatera', 'Papua', 'Sulawesi'],
    correctIndex: 0,
    fact: 'Pulau Kalimantan (Borneo) adalah pulau terbesar ketiga di dunia.',
  },
  {
    id: 'his-04',
    category: 'history',
    prompt: 'Makanan khas Padang yang berbahan dasar daging sapi dimasak santan dan rempah hingga kering kecokelatan adalah?',
    options: ['Rendang', 'Gudeg', 'Rawon', 'Soto Betawi'],
    correctIndex: 0,
    fact: 'Rendang berasal dari Minangkabau, Sumatera Barat, dan diakui dunia sebagai kuliner lezat.',
  },
  {
    id: 'his-05',
    category: 'history',
    prompt: 'Candi Buddha terbesar di dunia yang berada di Magelang, Jawa Tengah adalah?',
    options: ['Candi Borobudur', 'Candi Prambanan', 'Candi Mendut', 'Candi Muaro Jambi'],
    correctIndex: 0,
    fact: 'Candi Borobudur dibangun pada masa Dinasti Syailendra sekitar abad ke-8 dan ke-9.',
  },
  {
    id: 'his-06',
    category: 'history',
    prompt: 'Tanggal berapakah Hari Pahlawan Indonesia diperingati setiap tahunnya?',
    options: ['10 November', '17 Agustus', '28 Oktober', '20 Mei'],
    correctIndex: 0,
    fact: 'Hari Pahlawan memperingati pertempuran besar di Surabaya pada 10 November 1945.',
  },
  {
    id: 'his-07',
    category: 'history',
    prompt: 'Rumah adat khas masyarakat Toraja di Sulawesi Selatan yang beratap melengkung mirip perahu disebut?',
    options: ['Tongkonan', 'Rumah Gadang', 'Joglo', 'Honai'],
    correctIndex: 0,
    fact: 'Tongkonan berfungsi sebagai pusat kehidupan sosial sekaligus tempat upacara adat Toraja.',
  },
  {
    id: 'his-08',
    category: 'history',
    prompt: 'Kerajaan Hindu-Buddha maritim besar di Palembang yang berjaya sekitar abad ke-7 hingga ke-12 adalah?',
    options: ['Sriwijaya', 'Tarumanegara', 'Singasari', 'Kutai'],
    correctIndex: 0,
    fact: 'Sriwijaya menguasai jalur perdagangan penting di Selat Malaka dan Laut Jawa.',
  },
  {
    id: 'his-09',
    category: 'history',
    prompt: 'Siapakah tokoh pahlawan wanita asal Jepara yang dikenal lewat buku Habis Gelap Terbitlah Terang?',
    options: ['R.A. Kartini', 'Cut Nyak Dien', 'Dewi Sartika', 'Martha Christina Tiahahu'],
    correctIndex: 0,
    fact: 'Hari lahir R.A. Kartini pada 21 April diperingati sebagai Hari Kartini.',
  },
  {
    id: 'his-10',
    category: 'history',
    prompt: 'Danau vulkanik terbesar di Indonesia dan Asia Tenggara yang terletak di Sumatera Utara adalah?',
    options: ['Danau Toba', 'Danau Singkarak', 'Danau Maninjau', 'Danau Poso'],
    correctIndex: 0,
    fact: 'Di tengah Danau Toba terdapat Pulau Samosir yang luasnya hampir setara negara Singapura.',
  },
  {
    id: 'his-11',
    category: 'history',
    prompt: 'Kuliner khas Palembang berbahan olahan ikan tenggiri dan sagu yang disajikan dengan kuah cuko adalah?',
    options: ['Pempek', 'Otak-otak', 'Tekwan', 'Siomay'],
    correctIndex: 0,
    fact: 'Pempek memiliki banyak variasi bentuk seperti kapal selam, lenjer, dan adaan.',
  },
  {
    id: 'his-12',
    category: 'history',
    prompt: 'Peradaban Mesir Kuno terkenal membangun piramida raksasa terutama di kawasan mana?',
    options: ['Giza', 'Alexandria', 'Luxor', 'Aswan'],
    correctIndex: 0,
    fact: 'Piramida Agung Giza dibangun untuk Firaun Khufu lebih dari 4.500 tahun lalu.',
  },
  {
    id: 'his-13',
    category: 'history',
    prompt: 'Siapa presiden pertama Republik Indonesia sekaligus pembaca teks Proklamasi?',
    options: ['Ir. Soekarno', 'Mohammad Hatta', 'Soeharto', 'Sutan Sjahrir'],
    correctIndex: 0,
    fact: 'Soekarno berpasangan dengan Mohammad Hatta sebagai Proklamator kemerdekaan RI.',
  },
  {
    id: 'his-14',
    category: 'history',
    prompt: 'Ikan hias atau reptil purba endemik Indonesia yang hanya hidup liar di Kepulauan Nusa Tenggara Timur adalah?',
    options: ['Komodo', 'Anoa', 'Cenderawasih', 'Orangutan'],
    correctIndex: 0,
    fact: 'Komodo adalah spesies kadal terbesar di dunia yang dilindungi di Taman Nasional Komodo.',
  },
  {
    id: 'his-15',
    category: 'history',
    prompt: 'Apa nama samudra yang membentang di sebelah barat Pulau Sumatera dan selatan Pulau Jawa?',
    options: ['Samudra Hindia', 'Samudra Pasifik', 'Samudra Atlantik', 'Samudra Arktik'],
    correctIndex: 0,
    fact: 'Indonesia diapit dua samudra besar, yaitu Samudra Hindia dan Samudra Pasifik.',
  },
  {
    id: 'his-16',
    category: 'history',
    prompt: 'Makanan tradisional Yogyakarta yang terbuat dari nangka muda dan dimasak berjam-jam dengan gula aren adalah?',
    options: ['Gudeg', 'Tongseng', 'Brongkos', 'Garang Asem'],
    correctIndex: 0,
    fact: 'Gudeg biasa disajikan bersama krecek, ayam kampung, telur pindang, dan areh santan.',
  },
  {
    id: 'his-17',
    category: 'history',
    prompt: 'Tari Kecak yang dimainkan puluhan penari pria melingkar berasal dari provinsi mana?',
    options: ['Bali', 'Jawa Timur', 'Lombok', 'Aceh'],
    correctIndex: 0,
    fact: 'Tari Kecak tidak diiringi alat musik, melainkan paduan suara "cak-cak-cak" para penari.',
  },
  {
    id: 'his-18',
    category: 'history',
    prompt: 'Tembok raksasa sepanjang ribuan kilometer yang dibangun oleh kekaisaran kuno berada di negara mana?',
    options: ['Tiongkok', 'India', 'Jepang', 'Mongolia'],
    correctIndex: 0,
    fact: 'Tembok Besar Tiongkok dibangun bertahap oleh berbagai dinasti untuk pertahanan wilayah utara.',
  },
  {
    id: 'his-19',
    category: 'history',
    prompt: 'Peristiwa bersejarah "Bandung Lautan Api" terjadi pada tahun berapa?',
    options: ['Tahun 1946', 'Tahun 1945', 'Tahun 1948', 'Tahun 1949'],
    correctIndex: 0,
    fact: 'Bandung Lautan Api terjadi pada 23–24 Maret 1946 untuk mencegah kota jatuh utuh ke tangan Sekutu.',
  },
  {
    id: 'his-20',
    category: 'history',
    prompt: 'Semboyan negara Indonesia "Bhinneka Tunggal Ika" diambil dari kitab kuno karya Mpu Tantular berjudul apa?',
    options: ['Kitab Sutasoma', 'Kitab Negarakertagama', 'Kitab Pararaton', 'Kitab Arjunawiwaha'],
    correctIndex: 0,
    fact: 'Semboyan ini berarti "Berbeda-beda tetapi tetap satu jua".',
  },

  // =========================================================================
  // 4. PENGETAHUAN UMUM & SAINS (20 soal)
  // =========================================================================
  {
    id: 'sci-01',
    category: 'science',
    prompt: 'Planet manakah di Tata Surya kita yang dikenal paling dekat jaraknya dengan Matahari?',
    options: ['Merkurius', 'Venus', 'Mars', 'Bumi'],
    correctIndex: 0,
    fact: 'Meski paling dekat dengan Matahari, suhu rata-rata Venus lebih panas karena atmosfernya tebal.',
  },
  {
    id: 'sci-02',
    category: 'science',
    prompt: 'Gas apa yang paling banyak terkandung di dalam atmosfer Bumi?',
    options: ['Nitrogen', 'Oksigen', 'Karbon dioksida', 'Argon'],
    correctIndex: 0,
    fact: 'Atmosfer Bumi tersusun sekitar 78% gas nitrogen dan sekitar 21% oksigen.',
  },
  {
    id: 'sci-03',
    category: 'science',
    prompt: 'Hewan mamalia laut terbesar di dunia yang pernah hidup di Bumi adalah?',
    options: ['Paus biru', 'Paus pembunuh', 'Hiu paus', 'Dugong'],
    correctIndex: 0,
    fact: 'Panjang tubuh paus biru dewasa bisa mencapai lebih dari 25–30 meter.',
  },
  {
    id: 'sci-04',
    category: 'science',
    prompt: 'Proses tumbuhan hijau mengubah cahaya matahari, air, dan karbon dioksida menjadi makanan disebut?',
    options: ['Fotosintesis', 'Respirasi', 'Evaporasi', 'Fermentasi'],
    correctIndex: 0,
    fact: 'Klorofil pada daun berperan menyerap energi cahaya untuk proses fotosintesis.',
  },
  {
    id: 'sci-05',
    category: 'science',
    prompt: 'Dalam tabel periodik kimia, simbol unsur "Fe" melambangkan logam apa?',
    options: ['Besi', 'Tembaga', 'Perak', 'Emas'],
    correctIndex: 0,
    fact: 'Simbol Fe berasal dari kata bahasa Latin untuk besi, yaitu Ferrum.',
  },
  {
    id: 'sci-06',
    category: 'science',
    prompt: 'Pada suhu berapa derajat Celsius air murni mendidih pada tekanan 1 atmosfer standar?',
    options: ['100 °C', '90 °C', '110 °C', '80 °C'],
    correctIndex: 0,
    fact: 'Di puncak gunung yang tinggi, tekanan udara lebih rendah sehingga air mendidih di bawah 100 °C.',
  },
  {
    id: 'sci-07',
    category: 'science',
    prompt: 'Organ tubuh manusia manakah yang bertugas menyaring limbah dari darah dan menghasilkan urine?',
    options: ['Ginjal', 'Hati', 'Lambung', 'Limpa'],
    correctIndex: 0,
    fact: 'Manusia normal memiliki sepasang ginjal berbentuk seperti kacang di punggung bagian bawah.',
  },
  {
    id: 'sci-08',
    category: 'science',
    prompt: 'Satuan internasional (SI) untuk mengukur kuat arus listrik adalah?',
    options: ['Ampere', 'Volt', 'Watt', 'Ohm'],
    correctIndex: 0,
    fact: 'Nama satuan Ampere diambil dari fisikawan Prancis André-Marie Ampère.',
  },
  {
    id: 'sci-09',
    category: 'science',
    prompt: 'Berapa jumlah total kromosom normal di dalam satu sel tubuh manusia?',
    options: ['46 buah', '44 buah', '48 buah', '23 buah'],
    correctIndex: 0,
    fact: 'Sel tubuh manusia memiliki 23 pasang kromosom yang setengahnya diwariskan dari ayah dan ibu.',
  },
  {
    id: 'sci-10',
    category: 'science',
    prompt: 'Dalam teknologi komputer, singkatan "CPU" merujuk pada istilah apa?',
    options: ['Central Processing Unit', 'Computer Power Unit', 'Core Program Utility', 'Central Protocol User'],
    correctIndex: 0,
    fact: 'CPU sering disebut sebagai otak komputer karena mengeksekusi instruksi program.',
  },
  {
    id: 'sci-11',
    category: 'science',
    prompt: 'Planet Tata Surya mana yang dijuluki "Planet Merah" karena permukaan oksida besinya?',
    options: ['Mars', 'Jupiter', 'Saturnus', 'Venus'],
    correctIndex: 0,
    fact: 'Mars memiliki gunung tertinggi di Tata Surya, yaitu Olympus Mons.',
  },
  {
    id: 'sci-12',
    category: 'science',
    prompt: 'Vitamin apa yang banyak dibantu pembentukannya oleh paparan sinar matahari pagi di kulit?',
    options: ['Vitamin D', 'Vitamin C', 'Vitamin A', 'Vitamin B12'],
    correctIndex: 0,
    fact: 'Vitamin D penting untuk membantu penyerapan kalsium dan menjaga kekuatan tulang.',
  },
  {
    id: 'sci-13',
    category: 'science',
    prompt: 'Bagian mata manusia yang mengatur jumlah cahaya yang masuk ke dalam pupil adalah?',
    options: ['Iris', 'Kornea', 'Retina', 'Saraf optik'],
    correctIndex: 0,
    fact: 'Iris juga yang memberi warna khas pada mata manusia, seperti cokelat, biru, atau hijau.',
  },
  {
    id: 'sci-14',
    category: 'science',
    prompt: 'Hewan darat tercepat di dunia saat berlari jarak pendek adalah?',
    options: ['Cheetah', 'Singa', 'Antelop', 'Serigala'],
    correctIndex: 0,
    fact: 'Cheetah mampu berakselerasi hingga sekitar 100 km/jam dalam beberapa detik.',
  },
  {
    id: 'sci-15',
    category: 'science',
    prompt: 'Logam manakah yang tetap berwujud cair pada suhu ruangan normal (sekitar 25 °C)?',
    options: ['Raksa (Merkuri)', 'Aluminium', 'Timah', 'Tembaga'],
    correctIndex: 0,
    fact: 'Raksa dahulu banyak dipakai di termometer sebelum digantikan termometer digital.',
  },
  {
    id: 'sci-16',
    category: 'science',
    prompt: 'Jika angka 12 dikali 12, lalu hasilnya dikurangi 44, berapakah nilai akhirnya?',
    options: ['100', '104', '96', '110'],
    correctIndex: 0,
    fact: '12 × 12 = 144, lalu 144 − 44 menghasilkan tepat 100.',
  },
  {
    id: 'sci-17',
    category: 'science',
    prompt: 'Bunyi tidak dapat merambat di ruang hampa udara karena gelombang bunyi memerlukan apa?',
    options: ['Medium perantara', 'Medan magnet', 'Cahaya pantul', 'Listrik statis'],
    correctIndex: 0,
    fact: 'Gelombang bunyi adalah gelombang mekanik yang merambat lewat zat padat, cair, atau gas.',
  },
  {
    id: 'sci-18',
    category: 'science',
    prompt: 'Siapa ilmuwan yang merumuskan hukum gravitasi universal setelah mengamati gerak benda jatuh?',
    options: ['Isaac Newton', 'Albert Einstein', 'Galileo Galilei', 'Nikola Tesla'],
    correctIndex: 0,
    fact: 'Isaac Newton menerbitkan teori gravitasi dan hukum geraknya dalam buku Principia (1687).',
  },
  {
    id: 'sci-19',
    category: 'science',
    prompt: 'Berapa lama rata-rata waktu yang dibutuhkan cahaya Matahari untuk sampai ke Bumi?',
    options: ['Sekitar 8 menit', 'Sekitar 1 detik', 'Sekitar 2 jam', 'Sekitar 45 detik'],
    correctIndex: 0,
    fact: 'Dengan jarak ~150 juta km, cahaya Matahari menempuh Bumi sekitar 8 menit 20 detik.',
  },
  {
    id: 'sci-20',
    category: 'science',
    prompt: 'Di antara pilihan berikut, hewan mana yang bernapas menggunakan insang sepanjang hidupnya?',
    options: ['Ikan lele', 'Lumba-lumba', 'Paus sperma', 'Katak dewasa'],
    correctIndex: 0,
    fact: 'Lumba-lumba dan paus adalah mamalia laut yang bernapas dengan paru-paru.',
  },

  // =========================================================================
  // 5. OLAHRAGA & GAME (20 soal)
  // =========================================================================
  {
    id: 'spt-01',
    category: 'sports',
    prompt: 'Dalam pertandingan sepak bola resmi, berapa jumlah pemain satu tim yang berada di lapangan?',
    options: ['11 pemain', '10 pemain', '12 pemain', '9 pemain'],
    correctIndex: 0,
    fact: 'Setiap tim menurunkan maksimal 11 pemain termasuk satu penjaga gawang.',
  },
  {
    id: 'spt-02',
    category: 'sports',
    prompt: 'Dalam sistem skor bulu tangkis modern (rally point), satu gim dimenangkan oleh pemain yang mencapai poin berapa?',
    options: ['21 poin', '15 poin', '25 poin', '11 poin'],
    correctIndex: 0,
    fact: 'Jika skor imbang 20–20, pertandingan berlanjut hingga selisih 2 poin atau maksimal poin ke-30.',
  },
  {
    id: 'spt-03',
    category: 'sports',
    prompt: 'Siapa pasangan ganda putri Indonesia yang meraih medali emas Olimpiade Tokyo 2020?',
    options: ['Greysia Polii & Apriyani', 'Susi Susanti & Mia Audina', 'Liliyana & Debby', 'Nitya & Greysia'],
    correctIndex: 0,
    fact: 'Greysia Polii dan Apriyani Rahayu mencetak sejarah sebagai ganda putri Indonesia pertama peraih emas Olimpiade.',
  },
  {
    id: 'spt-04',
    category: 'sports',
    prompt: 'Dalam game Mobile Legends, wilayah tengah peta yang mempertemukan dua mage disebut jalur apa?',
    options: ['Mid Lane', 'Gold Lane', 'EXP Lane', 'Roam Path'],
    correctIndex: 0,
    fact: 'Midlaner berperan membantu rotasi cepat ke jalur atas maupun bawah bersama roamer.',
  },
  {
    id: 'spt-05',
    category: 'sports',
    prompt: 'Negara manakah yang menjuarai Piala Dunia FIFA 2022 di Qatar?',
    options: ['Argentina', 'Prancis', 'Brasil', 'Kroasia'],
    correctIndex: 0,
    fact: 'Argentina mengalahkan Prancis lewat adu penalti di final setelah bermain imbang 3–3.',
  },
  {
    id: 'spt-06',
    category: 'sports',
    prompt: 'Di game Minecraft, balok keras berwarna ungu kehitaman yang hanya bisa ditambang dengan beliung berlian atau netherite adalah?',
    options: ['Obsidian', 'Bedrock', 'Cobblestone', 'End Stone'],
    correctIndex: 0,
    fact: 'Obsidian terbentuk ketika air mengenai sumber lava dan digunakan untuk membuat Nether Portal.',
  },
  {
    id: 'spt-07',
    category: 'sports',
    prompt: 'Berapa poin yang didapat tim bola basket saat pemain sukses memasukkan bola dari luar garis lengkung tiga angka?',
    options: ['3 poin', '2 poin', '4 poin', '1 poin'],
    correctIndex: 0,
    fact: 'Lemparan bebas (free throw) bernilai 1 poin, sedangkan tembakan dalam busur bernilai 2 poin.',
  },
  {
    id: 'spt-08',
    category: 'sports',
    prompt: 'Pebulu tangkis tunggal putra legendaris Indonesia yang meraih emas Olimpiade Athena 2004 adalah?',
    options: ['Taufik Hidayat', 'Alan Budikusuma', 'Rudy Hartono', 'Liem Swie King'],
    correctIndex: 0,
    fact: 'Taufik Hidayat terkenal dengan pukulan backhand smash kerasnya yang melegenda.',
  },
  {
    id: 'spt-09',
    category: 'sports',
    prompt: 'Dalam game Valorant, berapa jumlah ronde yang harus dimenangkan untuk memenangi pertandingan standar tanpa overtime?',
    options: ['13 ronde', '16 ronde', '10 ronde', '15 ronde'],
    correctIndex: 0,
    fact: 'Mode kompetitif Valorant memakai format best-of-24, jadi tim pertama yang mencapai 13 menang.',
  },
  {
    id: 'spt-10',
    category: 'sports',
    prompt: 'Piala beregu putra bulu tangkis paling bergengsi di dunia dikenal dengan nama piala apa?',
    options: ['Thomas Cup', 'Uber Cup', 'Sudirman Cup', 'All England'],
    correctIndex: 0,
    fact: 'Indonesia adalah negara pengoleksi gelar Thomas Cup terbanyak sepanjang sejarah.',
  },
  {
    id: 'spt-11',
    category: 'sports',
    prompt: 'Dalam permainan catur, bidak manakah yang hanya bisa bergerak secara diagonal?',
    options: ['Gajah (Bishop)', 'Benteng (Rook)', 'Kuda (Knight)', 'Raja (King)'],
    correctIndex: 0,
    fact: 'Setiap pemain memulai dengan satu gajah petak terang dan satu gajah petak gelap.',
  },
  {
    id: 'spt-12',
    category: 'sports',
    prompt: 'Di sirkuit MotoGP Indonesia, nama sirkuit internasional yang berada di Lombok Tengah adalah?',
    options: ['Sirkuit Mandalika', 'Sirkuit Sentul', 'Sirkuit Sepang', 'Sirkuit Buriram'],
    correctIndex: 0,
    fact: 'Pertamina Mandalika International Circuit mulai rutin menggelar MotoGP sejak 2022.',
  },
  {
    id: 'spt-13',
    category: 'sports',
    prompt: 'Dalam game battle royale PUBG atau Free Fire, istilah zona aman yang terus menyempit sering disebut apa?',
    options: ['Safe Zone', 'Spawn Area', 'Jungle Camp', 'Lobby Ring'],
    correctIndex: 0,
    fact: 'Berada di luar lingkaran Safe Zone membuat HP pemain terus berkurang akibat blue zone.',
  },
  {
    id: 'spt-14',
    category: 'sports',
    prompt: 'Berapa jumlah maksimal sentuhan bola per tim sebelum mengembalikan bola ke sisi lawan dalam bola voli?',
    options: ['3 kali sentuhan', '2 kali sentuhan', '4 kali sentuhan', '5 kali sentuhan'],
    correctIndex: 0,
    fact: 'Blok di atas net tidak dihitung sebagai salah satu dari tiga sentuhan tim.',
  },
  {
    id: 'spt-15',
    category: 'sports',
    prompt: 'Karakter tukang ledeng ikonik berbaju merah milik Nintendo yang selalu menyelamatkan Putri Peach adalah?',
    options: ['Mario', 'Luigi', 'Sonic', 'Link'],
    correctIndex: 0,
    fact: 'Mario pertama kali muncul pada game Donkey Kong tahun 1981 dengan julukan Jumpman.',
  },
  {
    id: 'spt-16',
    category: 'sports',
    prompt: 'Dalam sepak bola, istilah "hat-trick" merujuk pada kondisi apa?',
    options: ['Satu pemain mencetak tiga gol', 'Menang tiga laga beruntun', 'Tiga kartu kuning di satu tim', 'Tiga kali tendangan sudut'],
    correctIndex: 0,
    fact: 'Pemain yang mencetak hat-trick di pertandingan profesional umumnya berhak membawa pulang bola laga.',
  },
  {
    id: 'spt-17',
    category: 'sports',
    prompt: 'Turnamen kejuaraan dunia Mobile Legends tingkat global dikenal dengan sebutan seri apa?',
    options: ['M-Series', 'MSC Asia', 'MPL Cup', 'IESF Finals'],
    correctIndex: 0,
    fact: 'Tim asal Indonesia EVOS Legends menjuarai kejuaraan dunia M1 pada tahun 2019.',
  },
  {
    id: 'spt-18',
    category: 'sports',
    prompt: 'Olahraga lari maraton penuh menempuh jarak resmi sekitar berapa kilometer?',
    options: ['42,195 km', '21,1 km', '50,0 km', '35,5 km'],
    correctIndex: 0,
    fact: 'Jarak 42,195 km ditetapkan resmi sejak Olimpiade London tahun 1908.',
  },
  {
    id: 'spt-19',
    category: 'sports',
    prompt: 'Dalam game Genshin Impact, wilayah bertema elemen Geo yang terinspirasi Tiongkok bernama apa?',
    options: ['Liyue', 'Mondstadt', 'Inazuma', 'Sumeru'],
    correctIndex: 0,
    fact: 'Liyue Harbour dikenal sebagai kota pelabuhan perdagangan paling makmur di Teyvat.',
  },
  {
    id: 'spt-20',
    category: 'sports',
    prompt: 'Berapa tahun sekali pesta olahraga Olimpiade Musim Panas digelar secara reguler?',
    options: ['Empat tahun sekali', 'Dua tahun sekali', 'Lima tahun sekali', 'Tiga tahun sekali'],
    correctIndex: 0,
    fact: 'Siklus empat tahunan Olimpiade dikenal juga sebagai satu periode Olympiad.',
  },

  // =========================================================================
  // 6. SERBA-SERBI / ACAK (20 soal)
  // =========================================================================
  {
    id: 'msc-x01',
    category: 'misc',
    prompt: 'Dalam bahasa gaul internet, singkatan "FOMO" berasal dari kata apa?',
    options: ['Fear of Missing Out', 'Fast Online Market Order', 'Find Our Main Option', 'Follow More Often'],
    correctIndex: 0,
    fact: 'FOMO menggambarkan rasa cemas tertinggal tren, acara, atau momen yang sedang ramai.',
  },
  {
    id: 'msc-x02',
    category: 'misc',
    prompt: 'Dalam aturan lalu lintas Indonesia, warna lampu apa yang menyala tepat di antara hijau dan merah?',
    options: ['Kuning', 'Biru', 'Putih', 'Oranye tua'],
    correctIndex: 0,
    fact: 'Lampu kuning menandakan pengemudi harus bersiap mengurangi kecepatan atau berhenti.',
  },
  {
    id: 'msc-x03',
    category: 'misc',
    prompt: 'Jika bulan ini adalah bulan Oktober, maka empat bulan sebelumnya adalah bulan apa?',
    options: ['Juni', 'Juli', 'Mei', 'Agustus'],
    correctIndex: 0,
    fact: 'Hitung mundur empat langkah dari Oktober: September (1), Agustus (2), Juli (3), Juni (4).',
  },
  {
    id: 'msc-x04',
    category: 'misc',
    prompt: 'Apa kepanjangan dari singkatan resmi "BMKG" di Indonesia?',
    options: [
      'Badan Meteorologi, Klimatologi, dan Geofisika',
      'Badan Manajemen Keamanan dan Geologi',
      'Balai Monitoring Kelautan dan Gunung',
      'Biro Meteorologi Kota dan Geografis',
    ],
    correctIndex: 0,
    fact: 'BMKG memantau prakiraan cuaca, iklim, kualitas udara, hingga informasi gempa bumi.',
  },
  {
    id: 'msc-x05',
    category: 'misc',
    prompt: 'Mata uang resmi negara Jepang yang sering menjadi tujuan wisata populer adalah?',
    options: ['Yen', 'Won', 'Yuan', 'Baht'],
    correctIndex: 0,
    fact: 'Simbol mata uang Yen adalah ¥ dan kode internasionalnya adalah JPY.',
  },
  {
    id: 'msc-x06',
    category: 'misc',
    prompt: 'Warna primer subtraktif yang umum dicampurkan dalam cat untuk menghasilkan warna hijau adalah biru dan?',
    options: ['Kuning', 'Merah', 'Ungu', 'Hitam'],
    correctIndex: 0,
    fact: 'Campuran warna biru dan kuning secara merata menghasilkan warna sekunder hijau.',
  },
  {
    id: 'msc-x07',
    category: 'misc',
    prompt: 'Dalam permainan kartu remi standar tanpa Joker, ada berapa jumlah total kartu di dalam satu dek?',
    options: ['52 kartu', '54 kartu', '48 kartu', '40 kartu'],
    correctIndex: 0,
    fact: 'Satu dek terdiri atas 4 lambang (sekop, hati, keriting, wajik) yang masing-masing punya 13 kartu.',
  },
  {
    id: 'msc-x08',
    category: 'misc',
    prompt: 'Minuman khas Indonesia yang dibuat dari perasan air kelapa yang difermentasi hingga kenyal bernama?',
    options: ['Nata de coco', 'Cincau hijau', 'Dawet ayu', 'Agar-agar'],
    correctIndex: 0,
    fact: 'Nata de coco kerap menjadi isian es campur dan minuman segar saat berbuka puasa.',
  },
  {
    id: 'msc-x09',
    category: 'misc',
    prompt: 'Di antara kata-kata berikut, manakah yang penulisan bakunya tepat menurut KBBI?',
    options: ['Apotek', 'Apotik', 'Praktek', 'Resiko'],
    correctIndex: 0,
    fact: 'Bentuk baku di KBBI adalah apotek, praktik, dan risiko.',
  },
  {
    id: 'msc-x10',
    category: 'misc',
    prompt: 'Berapakah jumlah sisi yang dimiliki oleh sebuah bangun ruang kubus?',
    options: ['Enam sisi', 'Delapan sisi', 'Empat sisi', 'Dua belas sisi'],
    correctIndex: 0,
    fact: 'Kubus memiliki 6 sisi persegi kongruen, 12 rusuk, dan 8 titik sudut.',
  },
  {
    id: 'msc-x11',
    category: 'misc',
    prompt: 'Di papan ketik komputer QWERTY, huruf apakah yang berada tepat di antara huruf W dan R?',
    options: ['Huruf E', 'Huruf Q', 'Huruf T', 'Huruf S'],
    correctIndex: 0,
    fact: 'Susunan baris atas papan ketik standar dimulai dari Q-W-E-R-T-Y.',
  },
  {
    id: 'msc-x12',
    category: 'misc',
    prompt: 'Simbol "@" pada alamat surat elektronik (email) dalam bahasa Indonesia dibaca apa?',
    options: ['At atau a keong', 'Pagar', 'Tanda seru', 'Tilde'],
    correctIndex: 0,
    fact: 'Simbol @ dipilih oleh Ray Tomlinson pada 1971 untuk memisahkan nama pengguna dan host.',
  },
  {
    id: 'msc-x13',
    category: 'misc',
    prompt: 'Jika sebuah lomba lari diikuti banyak peserta dan Anda menyalip orang di posisi ke-2, sekarang Anda berada di posisi berapa?',
    options: ['Posisi ke-2', 'Posisi ke-1', 'Posisi ke-3', 'Posisi ke-4'],
    correctIndex: 0,
    fact: 'Anda mengambil posisi pelari ke-2 yang disalip, sedangkan pelari posisi ke-1 masih di depan.',
  },
  {
    id: 'msc-x14',
    category: 'misc',
    prompt: 'Zona waktu apakah yang berlaku untuk wilayah Jakarta, Bandung, dan Surabaya?',
    options: ['WIB (UTC+7)', 'WITA (UTC+8)', 'WIT (UTC+9)', 'WIB (UTC+8)'],
    correctIndex: 0,
    fact: 'Indonesia terbagi menjadi tiga zona waktu: WIB (UTC+7), WITA (UTC+8), dan WIT (UTC+9).',
  },
  {
    id: 'msc-x15',
    category: 'misc',
    prompt: 'Buah manakah yang kulitnya berduri tajam, aromanya sangat khas, dan sering dijuluki "Raja Buah"?',
    options: ['Durian', 'Nangka', 'Sirsak', 'Salak'],
    correctIndex: 0,
    fact: 'Durian berasal dari Asia Tenggara dan memiliki puluhan varietas unggulan di Indonesia.',
  },
  {
    id: 'msc-x16',
    category: 'misc',
    prompt: 'Pada permainan batu-gunting-kertas klasik, pilihan mana yang dikalahkan oleh gunting?',
    options: ['Kertas', 'Batu', 'Gunting lainnya', 'Semua pilihan'],
    correctIndex: 0,
    fact: 'Gunting memotong kertas, kertas membungkus batu, dan batu mematahkan gunting.',
  },
  {
    id: 'msc-x17',
    category: 'misc',
    prompt: 'Berapa jumlah total menit dalam kurun waktu 2 jam 30 menit?',
    options: ['150 menit', '120 menit', '180 menit', '135 menit'],
    correctIndex: 0,
    fact: '2 jam = 120 menit, ditambah 30 menit menjadi 150 menit.',
  },
  {
    id: 'msc-x18',
    category: 'misc',
    prompt: 'Istilah kopi susu kekinian yang populer menggunakan campuran pemanis tradisional khas Indonesia adalah?',
    options: ['Kopi susu gula aren', 'Kopi tubruk hitam', 'Espresso macchiato', 'Americano dingin'],
    correctIndex: 0,
    fact: 'Es kopi susu gula aren menjadi tren kedai kopi lokal Indonesia sejak sekitar tahun 2017.',
  },
  {
    id: 'msc-x19',
    category: 'misc',
    prompt: 'Dalam sistem kalender Masehi, bulan apa yang jumlah harinya paling sedikit sepanjang tahun?',
    options: ['Februari', 'April', 'September', 'November'],
    correctIndex: 0,
    fact: 'Februari memiliki 28 hari pada tahun biasa dan 29 hari setiap tahun kabisat.',
  },
  {
    id: 'msc-x20',
    category: 'misc',
    prompt: 'Dalam lomba cerdas cermat, jika jarum jam pendek tepat menunjuk angka 3 dan jarum panjang di angka 12, berapa besar sudut terkecilnya?',
    options: ['90 derajat', '60 derajat', '120 derajat', '45 derajat'],
    correctIndex: 0,
    fact: 'Setiap perpindahan satu angka pada jam bernilai 30°, sehingga pukul 03.00 membentuk sudut 90°.',
  },
];

const VALID_CATEGORIES = new Set<TriviaCategory>(TRIVIA_CATEGORIES);

/**
 * Validasi dan normalisasi JSON paket soal kustom yang diimpor Host di lobby.
 * Mendukung array langsung atau objek `{ questions: [...] }`.
 */
export function parseCustomQuestionsJson(rawJson: string): {
  questions: TriviaQuestion[];
  error?: string;
} {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { questions: [], error: 'Tempel JSON soal terlebih dahulu.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { questions: [], error: 'Format JSON tidak valid. Periksa tanda koma dan kurung.' };
  }

  const rawList: unknown = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { questions?: unknown }).questions)
      ? (parsed as { questions: unknown[] }).questions
      : null;

  if (!Array.isArray(rawList) || rawList.length === 0) {
    return {
      questions: [],
      error: 'JSON harus berupa array soal atau objek { "questions": [...] } yang tidak kosong.',
    };
  }

  const questions: TriviaQuestion[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as Partial<TriviaQuestion> | null;
    if (!item || typeof item !== 'object') {
      return { questions: [], error: `Soal ke-${i + 1} bukan objek yang valid.` };
    }

    const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : '';
    if (!prompt) {
      return { questions: [], error: `Soal ke-${i + 1} harus memiliki "prompt" teks pertanyaan.` };
    }

    if (!Array.isArray(item.options) || item.options.length !== 4) {
      return { questions: [], error: `Soal ke-${i + 1} harus memiliki tepat 4 pilihan pada "options".` };
    }
    const cleanOptions = item.options.map((opt) =>
      typeof opt === 'string' ? opt.trim() : '',
    ) as [string, string, string, string];
    if (cleanOptions.some((opt) => !opt)) {
      return { questions: [], error: `Semua 4 pilihan jawaban di soal ke-${i + 1} tidak boleh kosong.` };
    }

    const idx = item.correctIndex;
    if (idx !== 0 && idx !== 1 && idx !== 2 && idx !== 3) {
      return {
        questions: [],
        error: `Soal ke-${i + 1} harus memiliki "correctIndex" bernilai 0, 1, 2, atau 3.`,
      };
    }

    const category: TriviaCategory =
      typeof item.category === 'string' && VALID_CATEGORIES.has(item.category as TriviaCategory)
        ? (item.category as TriviaCategory)
        : 'misc';

    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `custom-${Date.now()}-${i + 1}`;

    const fact =
      typeof item.fact === 'string' && item.fact.trim() ? item.fact.trim() : undefined;

    questions.push({
      id,
      category,
      prompt,
      options: cleanOptions,
      correctIndex: idx,
      fact,
    });
  }

  return { questions };
}
