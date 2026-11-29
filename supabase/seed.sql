-- =====================================================================
-- Web Kasubi — Seed Data Awal untuk Supabase
-- Kandang Prototipe Palu (Kapasitas fisik 12 ekor, Uji SMART goal 6 ekor)
-- =====================================================================

insert into public.coops (
  id, nama, lokasi, kapasitas_ekor, jumlah_uji_ekor, ukuran_kandang,
  status, zona_waktu, tanggal_mulai_uji
) values (
  '11111111-1111-4111-8111-111111111111',
  'Smart Coop Prototipe — Palu',
  'Kota Palu, Sulawesi Tengah',
  12,
  6,
  '2 × 2 × 4 m',
  'prototipe',
  'Asia/Makassar',
  '2026-10-22'
) on conflict (id) do nothing;

-- Trigger buat_ambang_awal() otomatis mengisi thresholds suhu, kelembaban, gas, offline_perangkat.
-- Tambahkan nilai awal kalibrasi contoh untuk gas (dapat diubah admin kapan saja):
update public.thresholds
set batas_waspada = 400, batas_bahaya = 550
where coop_id = '11111111-1111-4111-8111-111111111111' and parameter = 'gas' and batas_waspada is null;

-- Perangkat ESP32 Prototipe 01
-- Token contoh pengembangan: "kasubi-dev-token-prototipe-01"
-- SHA-256 hash: 9f64a747e1b97f131fabb6b447296c9b6f0201e79fb3c5356e6c77e89b6a806a (diganti saat produksi)
insert into public.devices (
  id, coop_id, nama, jenis, token_hash, token_aktif, status_online, versi_firmware
) values (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'ESP32 Prototipe 01',
  'esp32',
  encode(digest('kasubi-dev-token-prototipe-01', 'sha256'), 'hex'),
  true,
  true,
  'v1.0.0'
) on conflict (id) do nothing;

-- Unit Aktuator Awal (Q7 & Q9 — didaftarkan di database, dapat ditambah/diubah admin)
insert into public.actuator_states (
  coop_id, device_id, jenis_aktuator, nomor_unit, nama, menyala, mode, durasi_maks_menit
) values
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'kipas',   1, 'Kipas Sirkulasi 1', false, 'otomatis', null),
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'exhaust', 1, 'Exhaust Fan 12" #1', false, 'otomatis', null),
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'exhaust', 2, 'Exhaust Fan 12" #2', false, 'otomatis', null),
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'pompa',   1, 'Pompa Air Minum',   false, 'manual',   15)
on conflict (coop_id, jenis_aktuator, nomor_unit) do nothing;

-- Workshop Awal (Q23 & Q24 — placeholder siap diedit admin)
insert into public.workshops (
  id, judul, deskripsi, jadwal_mulai, jadwal_selesai, lokasi, kuota, status
) values (
  '33333333-3333-4333-8333-333333333333',
  'Workshop Household Smart Farming: Budidaya Ayam Petelur Rumah Tangga Berbasis Smart Coop IoT',
  'Pelatihan langsung bersama Tim Kasubi (SAUDAGRO, Sekolah Tani Muda Indonesia, dan RINOYA UNTAD) mengenai manajemen kandang ayam petelur skala rumah tangga, pemantauan suhu & kualitas udara berbasis IoT, serta pencatatan produksi harian.',
  '2026-12-05T01:00:00Z',
  '2026-12-05T05:00:00Z',
  '[Placeholder Lokasi Workshop — Kota Palu, Sulawesi Tengah]',
  15,
  'buka'
) on conflict (id) do nothing;

