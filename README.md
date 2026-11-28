# Web Kasubi

Dashboard monitoring Smart Coop Kasubi dengan Next.js, TypeScript, Supabase, dan MQTT.
Antarmuka menggunakan Bahasa Indonesia dan dirancang untuk ponsel.

## Menyiapkan proyek

1. Pasang Node.js 20.9 atau lebih baru dan Supabase CLI.
2. Salin `.env.example` menjadi `.env.local`, lalu isi URL Supabase, anon key, service role key, token perangkat, dan URL broker MQTT.
3. Jalankan `npm install`.
4. Jalankan Supabase lokal dengan `npx supabase start`.
5. Terapkan migration dan siapkan akun admin serta data awal dengan `npx supabase db reset` lalu `npm run seed`.
6. Jalankan dashboard dengan `npm run dev`.

Seed meminta nama, email, dan kata sandi admin melalui terminal. Kata sandi tidak ditampilkan dan akun dibuat melalui Supabase Auth. Gunakan Supabase lokal saat pertama kali mencoba seed.

## Alur MQTT dan simulator

Jalankan `npm run ingest:mqtt` di satu terminal dan `npm run simulator` di terminal lain. Simulator menerbitkan payload kontrak PRD setiap lima detik ke topik `kasubi/coop/{coop_id}/device/{device_id}/readings`.

Broker harus mendukung MQTT 5. Token perangkat dikirim sebagai MQTT User Property bernama `device_token`; isi payload JSON tetap sama dengan kontrak perangkat. Penerima memverifikasi hash token terhadap `devices.token_hash` sebelum menyimpan bacaan. Broker jarak jauh wajib menggunakan `mqtts://`; `mqtt://` hanya diterima untuk broker localhost oleh proses penerima. Token asli hanya berada di `.env.local`; database hanya menyimpan hash SHA-256.

`device_id` berbentuk slug pada payload dan dipetakan secara deterministik ke UUID v5 untuk `devices.id`. UUID kandang di topik MQTT juga diverifikasi terhadap relasi perangkat di database.

## Batas fase

Fase ini menyediakan login, monitoring, grafik suhu hari ini, status peralatan baca-saja, dan jalur ingest. Tidak ada kontrol aktuator, alarm Telegram, halaman publik, maupun pendaftaran workshop.

Data telur baru tampil setelah terdapat baris `production_logs` untuk tanggal kandang. Modul pengisian catatan produksi belum termasuk fase ini.

## Pemeriksaan

- `npm run lint` menjalankan lint Next.js.
- `npm test` menguji validasi kontrak payload ingest.
- `npm run build` membuat build produksi.
- `npx supabase db reset` hanya dapat memverifikasi migration saat Docker dan Supabase CLI tersedia.
