# Brief Prototipe UI — Web Kasubi

Sumber layar: PRD Web Kasubi v1.1 Bab 9 (Modul A–H). Status: DRAF untuk diputuskan user.
Mockup layar utama: `mockup-dashboard.png` (tampilan ponsel, data contoh).

## Prinsip tampilan

- Mobile-first: pengguna utama (peternak) membuka dari ponsel. Desktop tetap rapi, tapi desain dimulai dari layar ponsel.
- Satu warna brand: hijau tua (#1E6B3C) — warna aksi dan identitas. Sisanya netral (putih, abu hangat).
- Status selalu berupa KATA + warna sekaligus (AMAN hijau, WASPADA kuning, BAHAYA merah), sesuai kriteria PRD — tidak mengandalkan warna saja.
- Angka sensor utama besar, terbaca dari jarak satu meter (kriteria Modul A).
- Tanpa gradasi ungu, tanpa emoji di label, tanpa statistik karangan (aturan anti-vibecode).

## Daftar layar

### Area login (peternak / tim / admin)
1. **Dashboard** (Modul A + ringkasan B) — layar pertama setelah login.
   Kartu status besar (kata status + suhu besar + "terakhir diperbarui ... lalu"),
   ubin kelembaban, gas, suhu alas, telur hari ini; status peralatan (MENYALA/MATI + mode);
   grafik suhu hari ini dengan garis ambang waspada/bahaya; pintasan isi catatan produksi.
   Bila perangkat offline: banner jelas "Perangkat tidak terhubung sejak ..." dan angka
   terakhir ditandai sebagai data lama.
2. **Grafik** (Modul B) — grafik suhu, kelembaban, gas; rentang hari ini / 7 hari / 30 hari;
   garis ambang; titik alarm bisa diklik untuk melihat isi alarmnya.
3. **Kontrol** (Modul C) — saklar kipas/exhaust/pompa per unit + pilihan mode otomatis/manual.
   CATATAN: layar ini baru berfungsi penuh bila relay sudah ada; sebelum itu tampil
   status saja (monitoring) atau disembunyikan sampai ada keputusan.
4. **Produksi** (Modul E) — form catatan harian (telur, telur rusak, pakan, ayam sakit/mati,
   catatan bebas) + riwayat catatan. Satu hari satu catatan per kandang.
5. **Alarm** (Modul D) — riwayat alarm (waspada/bahaya, nilai saat kejadian, durasi,
   status terkirim ke Telegram).
6. **Pengaturan** (Modul F + G ambang) — profil & Telegram chat_id; ambang batas per kandang
   (Modul G ambang di PRD Bab 10); khusus admin: kelola kandang, perangkat, pengguna.

### Area publik (tanpa login)
7. **Landing page Kasubi** (Modul G) — penjelasan Smart Coop dengan bahasa sederhana,
   foto kandang prototipe, ajakan ikut workshop. Teks ditulis di kode (tanpa CMS untuk MVP).
8. **Form pendaftaran workshop** (Modul G) — nama, nomor WA, asal, sudah beternak/belum,
   jumlah ayam; ada perlindungan spam; daftar pendaftar hanya bisa dilihat admin.

### Lainnya
9. **Login** — email + kata sandi (Supabase Auth). Akun dibuatkan admin; tidak ada pendaftaran mandiri.
10. **Ekspor** (Modul H) — bukan layar sendiri: tombol di area admin untuk unduh CSV
    dan laporan ringkas evaluasi.

## Keputusan yang perlu diputuskan user

1. Warna brand hijau tua seperti mockup — setuju, atau mau warna lain?
2. Layar Kontrol: ditampilkan sejak awal (status saja) atau disembunyikan sampai relay dibeli?
3. Navigasi bawah 4 menu (Dashboard, Grafik, Produksi, Pengaturan) — Kontrol dan Alarm
   masuk lewat Dashboard/Pengaturan. Setuju, atau Kontrol mau jadi menu utama?
