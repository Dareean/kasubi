# Sembunyikan kode teknis "(MQ)" dari layar peternak

Written against: unavailable (bukan git repo)

## Evidence chain

- Surface: `/dashboard` → tab **Monitoring & Grafik**: KPI 3 dan header grafik gas.
- Problem: label `(MQ)` tetap tampil untuk `peternak`, padahal tombol parameter sudah menyembunyikannya.
- Design evidence: gate `tampilkanGasMentah = role === 'admin' || 'viewer'` (`dashboard-client.tsx:309`) dipakai di `grafik-sensor.tsx:231`, tetapi tidak di `dashboard-client.tsx:1238`, `grafik-sensor.tsx:131`, `grafik-sensor.tsx:357`; NFR Bab 11 PRD (istilah teknis dihindari di layar peternak); komentar kode `dashboard-client.tsx:1234` (hormati Q21).
- Owner: `src/components/grafik-sensor.tsx` + `src/components/dashboard-client.tsx`.
- Scope and affected surfaces: tab monitoring (KPI 3, judul grafik, nama seri/tooltip gas). Tab lain tidak berubah.
- Uncertainty: none.

## Design decision

Terapkan gate peran yang sudah ada ke semua label gas primer, bukan hanya tombol. Akar masalah = aturan peran diterapkan sebagian, bukan labelnya.

## Reuse

- `tampilkanGasMentah` (prop yang sudah ada)
- Exemplar: `grafik-sensor.tsx:231`

Tidak ada primitif baru.

## Changes

1. `src/components/dashboard-client.tsx` (~1238)
   - Change: `Kualitas Udara{tampilkanGasMentah ? ' / Gas (MQ)' : ''}`
   - Preserve: angka/kata status (`BAIK/WASPADA/BURUK`) dan badge `LAMA`.
   - Verify: peternak melihat "Kualitas Udara"; admin/viewer tetap "Kualitas Udara / Gas (MQ)".
2. `src/components/grafik-sensor.tsx` (~131)
   - Change: cabang gas → `tampilkanGasMentah ? 'Grafik Kualitas Udara / Gas (MQ)' : 'Grafik Kualitas Udara'`
   - Preserve: judul suhu (termasuk `& DS18B20`) dan format rentang.
   - Verify: judul grafik peternak tanpa `(MQ)`.
3. `src/components/grafik-sensor.tsx` (~357)
   - Change: `name` Area → `tampilkanGasMentah ? 'Gas / Kualitas Udara' : 'Kualitas Udara'`
   - Preserve: `dataKey="nilaiUtama"`, warna, fill.
   - Verify: tooltip/legenda peternak hanya "Kualitas Udara".

## Scope

- Inherit: admin & viewer (tetap melihat `(MQ)`).
- Verify: tooltip, legenda, judul, KPI pada role peternak.
- Exclude: `DS18B20`/`DHT22` (ditolak di audit), nilai/skor mentah, logika data.

## Validation

- Product: peternak membaca kualitas udara tanpa istilah sensor.
- Interface: role `peternak` vs `admin`, viewport mobile (<768px) & desktop, parameter gas/suhu/kelembaban.
- System: satu sumber gate (`tampilkanGasMentah`), tidak ada kondisional peran duplikat.
- Repository: `npx tsc --noEmit` → 0 error; `npm run lint` → 0 error.

## Stop conditions

- Stop jika keputusan produk berubah: peternak memang boleh melihat nama sensor.

## Design documentation

- After acceptance: catat aturan "label sensor teknis hanya untuk admin/viewer" di PRD Bab 11 (tidak ada `DESIGN.md`).
