# AGENTS.md — Web Kasubi (Dashboard IoT Smart Coop)

Instruksi tetap untuk AI coding agent (Antigravity/Cursor/dll.) yang bekerja di repo ini.
Baca file ini sampai habis sebelum menulis kode apa pun. Bila ada konflik antara file ini
dan PRD, PRD menang untuk soal kebutuhan produk; file ini menang untuk soal cara kerja.

## Produk

Dashboard web untuk Smart Coop Kasubi: monitoring dan kontrol kandang ayam petelur
skala rumah tangga berbasis IoT (ESP32). Pengguna v1 adalah pengguna nyata
(peternak/pemilik kandang), bukan demo juri: wajib ada akun, data tiap kandang privat
per pemilik, dan onboarding sejak v1.

## Sumber kebenaran

- PRD: `docs/PRD.md` (PRD Web Kasubi v1.1) — berisi arsitektur, ERD, rancangan 12 tabel,
  contoh payload ESP32, dan keputusan terbuka. Jangan mengarang fitur di luar PRD.
- File ini: aturan kerja dan batas versi.

## Stack (sudah diputuskan, jangan diganti tanpa persetujuan pemilik)

- Frontend + web app: Next.js (App Router) + TypeScript
- Backend/data: Supabase (Postgres + Auth + Row Level Security)
- Ingest data sensor: MQTT (broker menyusul; selama pengembangan pakai data dummy)
- Notifikasi alarm: Telegram Bot API saja. BUKAN WhatsApp (API resmi berbayar).
- Deploy: Vercel
- Bahasa UI: Bahasa Indonesia.

## Batas versi 1 (PENTING)

- Daftar alat saat ini BELUM memiliki modul relay. Karena itu v1 = MONITORING SAJA:
  suhu, kelembapan, status perangkat, grafik riwayat, alarm. Jangan bangun kontrol
  kipas/pompa/aktuator sampai ada instruksi eksplisit bahwa relay sudah dibeli.
- Pengembangan dimulai dari DATA DUMMY (simulator payload sesuai contoh di PRD),
  bukan menunggu perangkat asli.
- Onboarding pengguna wajib mencakup pemasangan Telegram untuk menerima alarm
  (pengguna perlu chat_id).

## Struktur repo

- `app/` — halaman dan route Next.js
- `components/` — komponen UI
- `lib/` — klien Supabase, util MQTT, util Telegram, helper umum
- `supabase/migrations/` — migration skema database (dari rancangan 12 tabel di PRD)
- `simulator/` — pengirim data dummy meniru payload ESP32 di PRD
- `docs/` — PRD dan dokumen acuan lain

## Aturan data

- Skema database mengikuti rancangan 12 tabel di PRD. Perubahan skema = migration baru,
  jangan edit migration lama.
- Setiap tabel data kandang WAJIB punya Row Level Security: pengguna hanya bisa
  membaca/menulis data kandang miliknya.
- Rahasia (service role key, token bot Telegram, kredensial MQTT) hanya di `.env.local`
  dan tidak boleh pernah masuk commit. Sediakan `.env.example` berisi nama variabel saja.
- Jangan pernah menampilkan atau mencatat kredensial di log, UI, atau laporan.

## Aturan desain (WAJIB — hasil akhir tidak boleh terlihat seperti template AI generik)

1. WARNA: Dilarang gradasi ungu/biru sebagai palet bawaan. Pakai SATU warna brand utama, dan warna aksen hanya untuk elemen aksi (tombol CTA, tautan penting). Sisanya netral.
2. EMOJI: Dilarang memakai emoji di judul, heading, label tombol, dan daftar fitur. Ikon hanya bila memang ikon UI fungsional, bukan hiasan.
3. TANDA PISAH: Em dash maksimal satu per paragraf. Kalimat pendek, satu ide per kalimat.
4. HIERARKI KARTU: Dilarang tiga kartu fitur sama rata. Fitur terpenting mendapat ruang dan penekanan lebih besar.
5. TAGLINE: Dilarang pola "Ini bukan X. Ini adalah Y." Tulis langsung apa yang produk ini lakukan.
6. LABEL TOMBOL: Dilarang ikon sparkle dan label berbau teknologi ("AI Magic", "Generate"). Nama tombol = aksinya.
7. ANGKA: Dilarang mengarang statistik. Angka hanya tampil bila ada data nyatanya.
8. HERO: Dilarang hero jendela terminal/kode palsu. Tampilkan tampilan produk asli.

## Cara kerja agent

- Kerjakan per fase sesuai prompt tugas yang diberikan. Jangan melompat fase.
- Setelah tiap fase: jalankan build dan test yang ada, lalu tulis laporan akhir berisi:
  (1) file yang dibuat/diubah, (2) hasil build/test, (3) yang belum selesai dan kenapa,
  (4) keputusan yang butuh persetujuan pemilik sebelum lanjut.
- Jangan mengubah stack, skema di luar PRD, atau batas v1 tanpa persetujuan eksplisit.
- Bila instruksi tugas bertentangan dengan file ini, berhenti dan tanyakan dulu.
- Commit kecil per langkah yang selesai, pesan commit jelas dalam Bahasa Inggris.
