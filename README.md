# Sequence — Multiplayer Web Board Game (P2P WebRTC)

Aplikasi web multiplayer board game **Sequence** yang berjalan 100% di sisi klien (frontend-only, tanpa backend/database) menggunakan arsitektur **Peer-to-Peer Host-Authoritative** melalui **PeerJS (WebRTC)**.

## Fitur Utama
- **Topologi Star P2P (Host-Authoritative):** Host menyimpan *source of truth* permainan (dek, tangan tiap pemain, papan 10x10, giliran, skor Sequence) dan hanya mengirim *sanitized state* ke tiap pemain.
- **Gabung Mudah:** Gunakan kode room 4 angka (`4821`) atau link undangan (`?game=sequence&room=4821`).
- **Opsi 1–2 Bot AI di Lobby:** Host dapat memilih 1 atau 2 Bot AI langsung saat membuat room atau menambah/menghapus Bot di ruang tunggu untuk mengetes permainan sendirian sebelum mabar.
- **Aturan Resmi Sequence:**
  - Papan 10x10 susunan spiral standar dengan 4 kotak sudut `FREE` dan 48 kartu unik (masing-masing muncul 2 kali).
  - Dek 104 kartu (2 dek standar tanpa Joker) dengan kocok ulang otomatis saat dek habis.
  - Mendukung 2, 3, 4, 6, 8, 9, 10, atau 12 pemain (2 tim: target 2 Sequence; 3 tim: target 1 Sequence) dengan giliran tim selang-seling.
  - Two-Eyed Jack (`J♦`, `J♣`) sebagai Wild card dan One-Eyed Jack (`J♠`, `J♥`) untuk mencabut chip lawan yang belum terkunci.
  - Deteksi & penukaran Dead Card (maksimal 1 kali per giliran sebelum langkah utama).
  - Deteksi Sequence akurat (termasuk kunci chip, batas pakai ulang maksimal 1 kotak pada garis berbeda, deret 6–9 chip = 1 Sequence, deret 10 chip penuh = 2 Sequence).

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

## Pengujian & Build Produksi

```bash
npm test
npm run build
```

## Deploy ke Vercel
Proyek ini sepenuhnya statis (Vite SPA). Cukup hubungkan repositori ke Vercel dengan preset **Vite** (build command `npm run build`, output directory `dist`).
