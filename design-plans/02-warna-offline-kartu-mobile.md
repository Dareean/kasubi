# Warna status offline di kartu mobile

Written against: unavailable (bukan git repo)

## Evidence chain

- Surface: `/dashboard` → tab monitoring, kartu status `md:hidden` (mobile).
- Problem: teks `OFFLINE` dirender hijau brand `#1F6F5C`, warna yang sama dengan online/AMAN.
- Design evidence: `dashboard-client.tsx:1157` kelas `text-[#1F6F5C]` tanpa kondisi; offline merah di `:949` (`WifiOff`), `:1680` (banner), `:1241` (badge `LAMA`); hijau = online/AMAN (`:947`, `:932`).
- Owner: `src/components/dashboard-client.tsx`.
- Scope and affected surfaces: hanya kartu status mobile, state offline. Desktop header tidak berubah.
- Uncertainty: none.

## Design decision

Warnai baris status sesuai konektivitas memakai token yang sudah ada: hijau saat online, merah saat offline. Satu perubahan kelas, tanpa markup baru.

## Reuse

- `#1F6F5C` (online) dan `#B91C1C` (offline) — sudah dipakai di header/banner.
- Exemplar: `dashboard-client.tsx:949`, `:1680`.

## Changes

1. `src/components/dashboard-client.tsx:1157`
   - Change: `className={\`text-xs font-medium ${snapshot.perangkatOnline ? 'text-[#1F6F5C]' : 'text-[#B91C1C]'}\`}`
   - Preserve: isi teks (nama kandang, ONLINE/OFFLINE, waktu relatif), latar kartu berbasis `statusKeamanan`.
   - Verify: `perangkatOnline=false` → baris merah; `true` → hijau.

## Scope

- Inherit: seluruh baris (termasuk nama kandang) ikut merah saat offline — disengaja agar satu baris konsisten.
- Verify: mobile <768px, state online/offline, status AMAN/WASPADA/BAHAYA.
- Exclude: desktop header, banner, badge (sudah benar).

## Validation

- Product: peternak langsung mengenali perangkat terputus.
- Interface: viewport mobile, kedua state konektivitas.
- System: tidak menambah token/warna baru.
- Repository: `npx tsc --noEmit` → 0 error; `npm run lint` → 0 error.

## Stop conditions

- Stop jika hijau pada baris itu memang keputusan brand yang mengabaikan state konektivitas.

## Design documentation

- After acceptance: catat pemetaan "hijau = online/AMAN, merah = offline/BAHAYA" di PRD Bab 11.
