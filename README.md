# Web Kasubi — Dashboard IoT Smart Coop

Aplikasi web berbasis **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase** untuk sistem pemantauan dan kendali kandang ayam pintar (*Smart Coop*) bertenaga surya di **Palu, Sulawesi Tengah**, bagian dari program pengabdian masyarakat **PKM-PM Kasubi**.

Seluruh fitur dibangun sesuai dokumen [PRD Web Kasubi — Dashboard IoT Smart Coop.md](./PRD%20Web%20Kasubi%20%E2%80%94%20Dashboard%20IoT%20Smart%20Coop.md) dan hasil klarifikasi kebutuhan (Q1–Q30).

---

## Fitur Utama (Modul A–H)

- **Modul A — Monitoring Real-Time:** Status kandang (`AMAN` / `WASPADA` / `BAHAYA`), kartu 4 parameter utama (Suhu, Kelembapan, Kualitas Udara/Gas, Cahaya) + Suhu DS18B20 sekunder, serta status konektivitas perangkat ESP32 (`ONLINE` / `OFFLINE`).
- **Modul B — Riwayat Data & Grafik:** Grafik interaktif rentang `24 Jam`, `7 Hari`, `30 Hari`, dan `90 Hari` (dengan agregasi otomatis per menit/jam/hari), garis batas waspada/bahaya, titik alarm yang dapat diklik untuk membuka detail alarm, serta tabel bacaan terbaru.
- **Modul C — Kontrol Aktuator:** Mode Otomatis / Manual per unit aktuator (kipas, lampu, pompa), tombol NYALAKAN/MATIKAN di mode manual, *optimistic state* `Mengirim perintah...` hingga ESP32 mengirim konfirmasi (*ack*) atau *timeout* 15 detik, proteksi pompa manual dengan durasi maksimum otomatis mati, dan sinkronisasi status otomatis saat ESP32 *boot/online*.
- **Modul D — Sistem Alarm & Notifikasi:** Evaluasi ambang batas dengan durasi minimum terpisah (`durasi_waspada_menit` & `durasi_bahaya_menit`), aksi otomatis menyalakan aktuator saat level **bahaya**, pemulihan histeresis (`histeresis_menit`), anti-spam Telegram 30 menit, proteksi *replay buffer* (`waktu_baca` lampau), deteksi perangkat *offline*, dan format pesan Telegram sesuai **Lampiran B PRD**.
- **Modul E — Catatan Produksi Harian:** Formulir input harian (telur butir & kg, pakan kg, air liter, mortalitas, catatan), kalkulasi otomatis *Hen-Day Egg Production* (HDEP %) dan *Feed Conversion Ratio* (FCR) bergulir 7 hari, pengingat hari yang belum diisi, dan batas koreksi 7 hari ke belakang untuk peternak.
- **Modul F — Manajemen Sistem & Admin:** Kelola kandang, perangkat ESP32 & *hash* token SHA-256, tambah/edit unit aktuator per kandang, pengguna & peran (`admin`, `peternak`, `viewer`) + wajib ganti *password* saat login pertama, penugasan anggota kandang (`pengelola`, `pencatat`, `viewer`), aturan ambang batas, jadwal workshop, ekspor CSV ber-UTF-8 BOM (dengan isolasi kandang di sisi server), serta log audit sistem.
- **Modul G — Halaman Publik & Edukasi:** Halaman depan tanpa login berisi profil program PKM-PM Kasubi, cuplikan kondisi kandang percontohan *real-time*, panduan praktis *Smart Coop*, dan formulir pendaftaran workshop publik (dilengkapi *honeypot* anti-spam).
- **Modul H — PWA (Progressive Web App):** Manifest, *service worker*, dan *banner* instalasi ke layar utama ponsel Android/iOS.

---

## Cara Menjalankan Secara Lokal (Mode Tanpa Konfigurasi Cloud)

Secara bawaan, jika variabel lingkungan Supabase di `.env.local` belum diisi, aplikasi otomatis berjalan menggunakan **Database Lokal Berbasis File** (`.data/kasubi-local.json`) yang sudah terisi data awal (*seed*) lengkap (2 kandang untuk uji isolasi akses, perangkat ESP32, 7 hari bacaan sensor, 30 hari ringkasan jam/hari, riwayat alarm, log kontrol, dan 14 hari catatan produksi).

```bash
# 1. Jalankan server pengembangan
npm run dev
```

Buka `http://localhost:3000` di peramban.

### Akun Uji Coba Bawaan (Mode Lokal)

| Peran Sistem | Peran Kandang | Email | Password | Akses Kandang |
| :--- | :--- | :--- | :--- | :--- |
| **Admin** | Semua Kandang | `dareean@kasubi.id` | `kasubi2026` | Kandang 1 (Palu) & Kandang 2 (Sigi) |
| **Peternak (Palu)** | `pengelola` | `pak.r@kasubi.id` | `peternak123` | Hanya Kandang 1 (Smart Coop Prototipe — Palu) |
| **Peternak (Sigi)** | `pengelola` | `peternak.sigi@kasubi.id` | `sigi123` | Hanya Kandang 2 (Smart Coop Pilot 01 — Sigi) |
| **Viewer** | `pemantau` | `viewer@kasubi.id` | `viewer123` | Hanya Kandang 1 (Palu) — hanya baca & unduh CSV |

### Simulasi Perangkat ESP32 (Tahap 1 & 2)

Anda dapat menguji pengiriman bacaan sensor dan *ack* perintah aktuator melalui:
1. **Panel Simulator di Dashboard Admin** (Tab **Admin & Sistem** → bagian **Simulator Perangkat IoT**), atau
2. **Skrip CLI:**
   ```bash
   # Kirim bacaan kondisi normal + cek perintah pending + kirim ACK
   npm run simulasi

   # Simulasi kondisi panas berlebih (memicu alarm & kipas otomatis setelah durasi minimum)
   npm run simulasi -- --skenario=panas

   # Simulasi kondisi gas/amonia tinggi
   npm run simulasi -- --skenario=gas

   # Simulasi kirim buffer bacaan yang tertunda (offline replay)
   npm run simulasi -- --skenario=buffer
   ```

---

## Menghubungkan ke Supabase Cloud & Bot Telegram

Saat proyek Supabase dan Bot Telegram Anda sudah siap:

1. Salin `.env.example` menjadi `.env.local` dan isi kredensialnya:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   SUPABASE_SERVICE_ROLE_KEY=eyJ...
   APP_BASE_URL=https://domain-web-kasubi
   TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
   NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=KasubiSmartCoopBot
   CRON_SECRET=rahasia-cron-anda
   ```
2. Jalankan file migrasi SQL secara berurutan di **Supabase SQL Editor**:
   - [`supabase/migrations/0001_skema_awal.sql`](./supabase/migrations/0001_skema_awal.sql) — Membuat seluruh tabel, *enum*, indeks, *Row-Level Security* (RLS), *grant* kolom terbatas untuk halaman publik, dan publikasi *Supabase Realtime*.
   - [`supabase/migrations/0002_agregasi_retensi.sql`](./supabase/migrations/0002_agregasi_retensi.sql) — Membuat *trigger* nilai ambang awal otomatis (`buat_ambang_awal`), fungsi RPC grafik (`bacaan_per_ember`), agregasi per jam (`agregasi_per_jam`) & per hari (`agregasi_per_hari`), serta retensi 90 hari (`jalankan_retensi`).
   - [`supabase/seed.sql`](./supabase/seed.sql) — Data awal kandang prototipe Palu, perangkat ESP32 (`token_perangkat_kasubi_palu_01`), 4 unit aktuator, dan jadwal workshop awal.
3. Daftarkan **Webhook Bot Telegram** (agar pengguna cukup klik tautan `/start <kode>` untuk mengisi `telegram_chat_id` otomatis) dengan skrip:
   ```bash
   npm run telegram:setup
   ```
   Skrip memanggil `getMe`, `setWebhook` (menyertakan `secret_token` bila `TELEGRAM_WEBHOOK_SECRET` diisi), lalu `getWebhookInfo`. Manual lewat peramban/`curl`:
   ```
   https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://<DOMAIN_WEB_KASUBI>/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>
   ```

---

## Endpoint HTTP Fallback Perangkat IoT (Format JSON Identik Bab 8 PRD)

| Endpoint | Metode | Header Autentikasi | Fungsi |
| :--- | :--- | :--- | :--- |
| `/api/readings` | `POST` | `Authorization: Bearer <token_perangkat>` | Menerima 1 bacaan atau *array batch* bacaan sensor dari ESP32 |
| `/api/commands/pending` | `GET` | `Authorization: Bearer <token_perangkat>` | Mengambil antrean perintah aktuator berstatus `menunggu` / `terkirim` |
| `/api/commands/ack` | `POST` | `Authorization: Bearer <token_perangkat>` | Konfirmasi eksekusi perintah (`dieksekusi` / `gagal`) dari ESP32 |
| `/api/device/status` | `POST` | `Authorization: Bearer <token_perangkat>` | Laporan status *online/boot* ESP32 + memicu sinkronisasi mode & state aktuator terakhir |
| `/api/cron/offline-check` | `GET`/`POST` | `Authorization: Bearer <CRON_SECRET>` | Memeriksa perangkat tidak melapor > 5 menit, *timeout* perintah > 15 detik, dan batas durasi pompa manual |
| `/api/cron/aggregate` | `GET`/`POST` | `Authorization: Bearer <CRON_SECRET>` | Menjalankan agregasi per jam, per hari, dan retensi data mentah > 90 hari |

---

## Kesiapan MQTT (Opsional — Aktifkan Saat Tim IoT Siap)

MQTT adalah rekomendasi jalur utama (Keputusan Terbuka 2). Web sudah menyiapkan penerima datanya tanpa mengubah kontrak Bab 8. Selama `MQTT_URL` kosong, semuanya tetap berjalan lewat HTTP.

**Topik (Bab 8.2):**

| Topik | Arah |
| :--- | :--- |
| `kasubi/coop/{coop_id}/device/{device_id}/readings` | ESP32 → server |
| `kasubi/coop/{coop_id}/device/{device_id}/status` | ESP32 → server |
| `kasubi/coop/{coop_id}/device/{device_id}/commands` | server → ESP32 |
| `kasubi/coop/{coop_id}/device/{device_id}/commands/ack` | ESP32 → server |

`device_id` pada topik adalah UUID perangkat (tabel `devices`); `device_id` di dalam payload diabaikan.

**Endpoint khusus bridge** (dijaga `BRIDGE_SECRET`, bukan untuk perangkat langsung):
- `POST /api/iot/ingest` — body `{ tipe: "readings"|"status"|"ack", device_id, payload }`.
- `GET /api/iot/commands/pending` — daftar perintah menunggu + `device_id` tujuan, lalu ditandai `terkirim`.

**Menjalankan bridge** (butuh host yang hidup terus; bukan Vercel serverless):
```bash
# isi MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD, BRIDGE_SECRET, APP_BASE_URL di .env.local
node scripts/mqtt-bridge.mjs --selftest   # cek parser topik
npm run mqtt-bridge                        # jalankan bridge
```

Bridge meneruskan `readings`/`status`/`ack` ke `/api/iot/ingest` dan mempublikasikan perintah ke topik `.../commands`. Koneksi wajib TLS; kredensial MQTT per perangkat dapat dicabut tanpa mengganggu kandang lain.
