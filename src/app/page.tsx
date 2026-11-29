import { Suspense } from 'react'
import { connection } from 'next/server'
import Link from 'next/link'
import {
  ClipboardCheck,
  Fan,
  Thermometer,
} from 'lucide-react'
import { getCurrentUser, getPublicWorkshops } from '@/lib/db'
import { FormPendaftaranWorkshop } from '@/components/form-workshop'
import { PwaRegisterAndBanner } from '@/components/pwa-banner'

async function PublicHomeContent() {
  await connection()
  const [workshops, user] = await Promise.all([
    getPublicWorkshops(),
    getCurrentUser(),
  ])

  return (
    <div className="min-h-screen bg-[#F5F7F6] text-[#14201C] flex flex-col">
      <PwaRegisterAndBanner />

      {/* Navigasi Halaman Publik — Mengikuti Frame 237 FigCraft */}
      <div className="sticky top-0 z-20 px-4 pt-4 bg-[#F5F7F6]/90 backdrop-blur-sm">
        <header className="max-w-6xl mx-auto bg-white rounded-2xl border border-[#D8DFDC]/80 px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#DDEFE8] text-[#1F6F5C] flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
                aria-hidden="true"
              >
                <path d="M3 17l6-7 4 5 3-3 5 5" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-base text-[#14201C] leading-tight truncate">
                Kasubi — Smart Coop IoT • Program SEED Wave 2
              </div>
              <div className="text-[11px] sm:text-xs text-[#5C6B66] truncate">
                &ldquo;Kolaborasi Membangun Harmoni&rdquo; • Household Smart Farming
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href="#workshop"
              className="hidden sm:inline-block text-xs sm:text-sm font-medium text-[#5C6B66] hover:text-[#1F6F5C] px-2.5 py-1.5 transition"
            >
              Daftar Workshop
            </a>
            {user ? (
              <Link
                href="/dashboard"
                className="bg-[#1F6F5C] hover:bg-[#18594A] text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-[10px] transition"
              >
                Buka Dashboard ({user.nama.split(' ')[0]}) →
              </Link>
            ) : (
              <Link
                href="/login"
                className="bg-[#1F6F5C] hover:bg-[#18594A] text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-[10px] transition"
              >
                Masuk Tim / Peternak →
              </Link>
            )}
          </div>
        </header>
      </div>

      <main className="max-w-6xl w-full mx-auto px-4 py-6 sm:py-8 space-y-8 flex-1">
        {/* Hero Gelap `#14201C` — Mengikuti Hero Card Frame 237 FigCraft */}
        <section className="bg-[#14201C] text-white rounded-[20px] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-3.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#6FB09B]">
              SAUDAGRO • SEKOLAH TANI MUDA INDONESIA • RINOYA UNTAD
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight">
              Household Smart Farming: Kandang Ayam Petelur Pintar Rumah Tangga
            </h1>

            <p className="text-xs sm:text-sm text-[#DDEFE8] leading-relaxed max-w-2xl">
              Pemantauan suhu, kelembaban &amp; gas amonia setiap 60 detik +
              kendali kipas otomatis &amp; alarm Telegram untuk peternak rumah
              tangga di Kota Palu.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#workshop"
                className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-5 py-2.5 rounded-xl text-xs sm:text-sm transition"
              >
                Daftar Peserta Workshop Gratis
              </a>
              <Link
                href="/login"
                className="bg-white/10 hover:bg-white/15 text-white border border-white/15 font-semibold px-5 py-2.5 rounded-xl text-xs sm:text-sm transition"
              >
                Login Pengelola Kandang
              </Link>
            </div>
          </div>

          <div className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 gap-2.5">
            <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
              <div className="text-lg sm:text-xl font-bold text-white">
                60 dtk
              </div>
              <div className="text-[11px] text-[#DDEFE8]">
                Interval Bacaan Sensor
              </div>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
              <div className="text-lg sm:text-xl font-bold text-white">
                &lt; 1 mnt
              </div>
              <div className="text-[11px] text-[#DDEFE8]">
                Input Produksi Telur Harian
              </div>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
              <div className="text-lg sm:text-xl font-bold text-[#6FB09B]">
                Telegram + Auto
              </div>
              <div className="text-[11px] text-[#DDEFE8]">
                Alarm &amp; Kipas Otomatis
              </div>
            </div>
          </div>
        </section>

        {/* Tiga Pilar Smart Coop */}
        <section className="space-y-4">
          <div className="max-w-2xl">
            <h2 className="text-xl sm:text-2xl font-bold text-[#14201C]">
              Mengapa Kandang Ayam Rumah Tangga Membutuhkan Smart Coop?
            </h2>
            <p className="text-xs sm:text-sm text-[#5C6B66] mt-1">
              Ayam petelur sangat peka terhadap panas berlebih dan penumpukan
              gas amonia dari kotoran. Smart Coop memantau kandang secara
              otomatis agar peternak tidak terlambat bertindak.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-[20px] border border-[#D8DFDC]/70 p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#DDEFE8] text-[#1F6F5C] flex items-center justify-center">
                <Thermometer className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-[#14201C]">
                1. Kandang Terpantau 24 Jam
              </h3>
              <p className="text-xs sm:text-sm text-[#5C6B66] leading-relaxed">
                Kondisi suhu, kelembaban, kualitas udara, dan status AMAN /
                WASPADA / BAHAYA tampil langsung di ponsel kurang dari 1 menit
                setelah sensor membaca.
              </p>
            </div>

            <div className="bg-white rounded-[20px] border border-[#D8DFDC]/70 p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center">
                <Fan className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-[#14201C]">
                2. Bereaksi Sendiri Saat Berbahaya
              </h3>
              <p className="text-xs sm:text-sm text-[#5C6B66] leading-relaxed">
                Kipas dan exhaust menyala otomatis saat ambang bahaya terlewati,
                disertai pengiriman alarm ke Telegram tim dan peternak tanpa
                menunggu dashboard dibuka.
              </p>
            </div>

            <div className="bg-white rounded-[20px] border border-[#D8DFDC]/70 p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#DDEFE8] text-[#1F6F5C] flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-[#14201C]">
                3. Evaluasi Berbasis Data Nyata
              </h3>
              <p className="text-xs sm:text-sm text-[#5C6B66] leading-relaxed">
                Seluruh bacaan sensor dan catatan produksi harian (telur, pakan,
                kesehatan ayam) tersimpan rapi dan dapat diekspor ke CSV untuk
                dokumen evaluasi program.
              </p>
            </div>
          </div>
        </section>

        {/* Grid 2 Kolom — Modul G (Workshop) & Info Kolaborasi/Sistem (Frame 237) */}
        <section
          id="workshop"
          className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
        >
          <div className="lg:col-span-7">
            <FormPendaftaranWorkshop workshops={workshops} />
          </div>

          <div className="lg:col-span-5 bg-white rounded-[20px] border border-[#D8DFDC]/70 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#14201C]">
                Kolaborasi &amp; Spesifikasi Sistem Kasubi
              </h2>
              <p className="text-xs text-[#5C6B66] mt-0.5">
                Tiga pihak kolaborasi program pengabdian masyarakat SEED Wave 2
                di Kota Palu, Sulawesi Tengah.
              </p>
            </div>

            <div className="rounded-xl bg-[#DDEFE8] p-3.5 space-y-1 text-xs">
              <div className="font-semibold text-[#14201C]">
                Ambang Otomasi Kandang Prototipe Palu
              </div>
              <div className="text-[#1F6F5C]">
                Suhu Waspada 31°C (3m) • Bahaya 33°C (2m) • Histeresis 2m
              </div>
              <div className="text-[#5C6B66]">
                Aksi Bahaya: Nyalakan Exhaust Fan #1 &amp; Kipas Sirkulasi #1
              </div>
            </div>

            <div className="rounded-xl bg-[#F5F7F6] p-3.5 space-y-1.5 text-xs">
              <div className="font-semibold text-[#14201C]">
                Tiga Pihak Kolaborasi Tim Kasubi
              </div>
              <ul className="space-y-1 text-[#5C6B66]">
                <li>
                  • <strong className="text-[#14201C]">SAUDAGRO:</strong> Rantai
                  pasok dan akses mitra pasar telur
                </li>
                <li>
                  •{' '}
                  <strong className="text-[#14201C]">
                    Sekolah Tani Muda Indonesia:
                  </strong>{' '}
                  Edukasi workshop &amp; pendampingan peternak
                </li>
                <li>
                  • <strong className="text-[#14201C]">RINOYA UNTAD:</strong>{' '}
                  Rekayasa IoT ESP32 &amp; kalibrasi sensor
                </li>
              </ul>
            </div>

            <div className="rounded-xl bg-[#F5F7F6] p-3.5 space-y-1 text-xs">
              <div className="font-semibold text-[#14201C]">
                Penanggung Jawab Tim &amp; Kontak
              </div>
              <div className="text-[#5C6B66] leading-relaxed">
                Rizki (Ketua Tim) • Pradani (Pengawasan) • Aida (Spek IoT) •
                Dareean (Developer Web) • Deren (Lapangan) • Qhiran — RINOYA
                (Teknis IoT)
              </div>
              <div className="text-[#5C6B66] pt-1">
                <strong className="text-[#14201C]">Lokasi Prototipe:</strong>{' '}
                Kota Palu, Sulawesi Tengah
              </div>
              <div className="text-[#5C6B66]">
                <strong className="text-[#14201C]">Kontak Placeholder:</strong>{' '}
                [Placeholder WhatsApp/Email Resmi Tim Kasubi]
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-[#D8DFDC]/80 py-5 px-4 text-center text-xs text-[#5C6B66]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            © 2026 Tim Kasubi (SAUDAGRO + Sekolah Tani Muda Indonesia + RINOYA
            UNTAD).
          </span>
          <span>
            Web Kasubi mengoperasikan perangkat Smart Coop • Berbeda dari Web
            Saudagro (Bab 2 PRD)
          </span>
        </div>
      </footer>
    </div>
  )
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F7F6] flex items-center justify-center p-6 text-sm text-[#5C6B66]">
          Memuat halaman Kasubi Smart Coop...
        </div>
      }
    >
      <PublicHomeContent />
    </Suspense>
  )
}
