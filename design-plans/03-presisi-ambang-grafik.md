# Samakan presisi angka ambang di header grafik

Written against: unavailable (bukan git repo)

## Evidence chain

- Surface: `/dashboard` → tab monitoring, header grafik parameter suhu/kelembaban.
- Problem: nilai ambang yang sama tampil 0 desimal di subjudul, 1 desimal di legenda.
- Design evidence: `grafik-sensor.tsx:157,159` memakai `parameterAktif === 'gas' ? 0 : 0`; legenda `:249,255` memakai `parameterAktif === 'gas' ? 0 : 1`; `formatAngka` mengunci jumlah desimal (`utils.ts:16-19`) sehingga "30" vs "30,0".
- Owner: `src/components/grafik-sensor.tsx`.
- Scope and affected surfaces: teks ambang di subjudul grafik; legenda, axis, tooltip tidak berubah.
- Uncertainty: none (legenda jadi acuan presisi).

## Design decision

Samakan subjudul ke aturan presisi legenda yang sudah ada (`gas ? 0 : 1`). Akar masalah = ekspresi presisi ditulis dua kali dengan nilai berbeda.

## Reuse

- Ekspresi presisi legenda (`grafik-sensor.tsx:249,255`) dan `formatAngka`.
- Exemplar: `grafik-sensor.tsx:249`.

## Changes

1. `src/components/grafik-sensor.tsx:157`
   - Change: `parameterAktif === 'gas' ? 0 : 1`
   - Preserve: `satuan`, teks "Waspada".
   - Verify: suhu 30 → "Waspada 30,0°C".
2. `src/components/grafik-sensor.tsx:159`
   - Change: `parameterAktif === 'gas' ? 0 : 1`
   - Preserve: `satuan`, teks "Bahaya".
   - Verify: kelembaban 80 → "Bahaya 80,0%"; gas tetap 0 desimal.

## Scope

- Inherit: subjudul suhu & kelembaban.
- Verify: ketiga parameter, nilai ambang bulat dan desimal.
- Exclude: legenda, axis, tooltip, `ReferenceLine`.

## Validation

- Product: pembacaan ambang konsisten dalam satu header.
- Interface: parameter suhu/kelembaban/gas, rentang hari ini/7/30 hari.
- System: satu aturan presisi dipakai subjudul dan legenda.
- Repository: `npx tsc --noEmit` → 0 error; `npm run lint` → 0 error.

## Stop conditions

- Stop jika 0 desimal di subjudul memang format ringkas yang disengaja (maka legenda yang harus diubah).

## Design documentation

- After acceptance: none (mikro-konsistensi, tanpa aturan baru).
