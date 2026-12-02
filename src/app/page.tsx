import { Suspense } from 'react'
import { connection } from 'next/server'
import Link from 'next/link'
import {
  ArrowRight,
  ClipboardCheck,
  Fan,
  Thermometer,
} from 'lucide-react'
import { getCurrentUser, getPublicWorkshops } from '@/lib/db'
import { FormPendaftaranWorkshop } from '@/components/form-workshop'
import { HeroTelemetryPreview } from '@/components/hero-telemetry-preview'
import { KasubiMark } from '@/components/kasubi-mark'
import { PwaRegisterAndBanner } from '@/components/pwa-banner'

async function PublicHomeContent() {
  await connection()
  const [workshops, user] = await Promise.all([
    getPublicWorkshops(),
    getCurrentUser(),
  ])

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#14201C] flex flex-col">
      <PwaRegisterAndBanner />

      {/* Navigasi tenang dan ringan */}
      <header className="sticky top-0 z-20 bg-[#F7F6F2]/92 backdrop-blur-sm border-b border-[#14201C]/[0.08]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6F5C]/40 rounded-lg"
          >
            <span className="w-8 h-8 rounded-lg bg-[#E6F2EE] text-[#1F6F5C] flex items-center justify-center shrink-0">
              <KasubiMark className="w-4 h-4" />
            </span>
            <span className="font-medium text-base text-[#14201C] truncate">
              Kasubi
            </span>
            <span className="hidden md:inline text-xs text-[#6F7C77] border-l border-[#14201C]/[0.12] pl-2.5 truncate">
              Smart Coop IoT · Kota Palu
            </span>
          </Link>

          <nav className="flex items-center gap-4 sm:gap-6 shrink-0">
            <a
              href="#cara-kerja"
              className="hidden sm:inline-block text-sm text-[#515E59] hover:text-[#14201C] transition-colors duration-150"
            >
              Cara kerja
            </a>
            <a
              href="#workshop"
              className="hidden sm:inline-block text-sm text-[#515E59] hover:text-[#14201C] transition-colors duration-150"
            >
              Workshop
            </a>
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white text-sm font-medium h-9 px-4 rounded-lg transition-colors duration-150 active:scale-[0.98]"
              >
                Buka dashboard ({user.nama.replace(/\([^)]*\)/g, '').trim().split(' ')[0]})
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm text-[#515E59] hover:text-[#14201C] transition-colors duration-150"
                >
                  Masuk
                </Link>
                <a
                  href="#workshop"
                  className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white text-sm font-medium h-9 px-4 rounded-lg transition-colors duration-150 active:scale-[0.98]"
                >
                  Daftar workshop
                </a>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero asimetris: copy kiri tenang + pratinjau telemetri nyata kanan */}
        <section className="max-w-6xl mx-auto px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:py-20 kasubi-enter">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 text-xs text-[#515E59]">
                <span className="w-2 h-2 rounded-full bg-[#1F6F5C]" />
                <span>Program SEED Wave 2 · Kota Palu</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-medium tracking-[-0.025em] text-[#14201C] leading-[1.08]">
                Pantau suhu dan kipas kandang ayam dari ponsel
              </h1>

              <p className="text-base sm:text-lg text-[#515E59] leading-relaxed max-w-lg">
                Smart Coop Kasubi membaca suhu, kelembaban, dan gas amonia
                setiap 60 detik, menyalakan kipas otomatis saat panas berlebih,
                dan mengirim alarm ke Telegram peternak rumah tangga.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#workshop"
                  className="inline-flex items-center justify-center gap-2 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium h-11 px-5 rounded-lg text-sm transition-colors duration-150 active:scale-[0.98]"
                >
                  Daftar workshop gratis
                </a>
                <Link
                  href={user ? '/dashboard' : '/login'}
                  className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#EFECE5] text-[#14201C] border border-[#14201C]/[0.12] font-medium h-11 px-5 rounded-lg text-sm transition-colors duration-150"
                >
                  {user ? 'Buka dashboard' : 'Masuk pengelola'}
                </Link>
              </div>

              <dl className="grid grid-cols-3 gap-4 pt-6 border-t border-[#14201C]/[0.09]">
                <div>
                  <dt className="text-xs text-[#6F7C77]">Interval sensor</dt>
                  <dd className="font-mono text-base font-medium tabular-nums text-[#14201C] mt-1">
                    60 dtk
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6F7C77]">Catat produksi</dt>
                  <dd className="font-mono text-base font-medium tabular-nums text-[#14201C] mt-1">
                    &lt; 1 mnt
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6F7C77]">Notifikasi</dt>
                  <dd className="text-base font-medium text-[#14201C] mt-1">
                    Telegram
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-7">
              <HeroTelemetryPreview />
            </div>
          </div>
        </section>

        {/* Tiga pilar operasional Smart Coop */}
        <section
          id="cara-kerja"
          className="border-t border-[#14201C]/[0.08] bg-white"
        >
          <div className="max-w-6xl mx-auto px-6 py-16 sm:py-20 space-y-10">
            <div className="max-w-xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#14201C] leading-snug">
                Dirancang untuk kandang ayam petelur skala rumah tangga
              </h2>
              <p className="text-sm sm:text-base text-[#515E59] leading-relaxed">
                Ayam petelur peka terhadap suhu tinggi dan penumpukan amonia.
                Kasubi menjaga kondisi kandang tetap stabil tanpa perlu dicek
                manual sepanjang hari.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl bg-[#F7F6F2] border border-[#14201C]/[0.08] p-6 space-y-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-[#14201C]/[0.08] text-[#1F6F5C] flex items-center justify-center">
                  <Thermometer className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-base text-[#14201C]">
                  Terpantau 24 jam dari ponsel
                </h3>
                <p className="text-sm text-[#515E59] leading-relaxed">
                  Suhu, kelembaban, kualitas udara, serta status aman, waspada,
                  dan bahaya tampil langsung dalam hitungan detik setelah sensor
                  membaca.
                </p>
              </div>

              <div className="rounded-2xl bg-[#F7F6F2] border border-[#14201C]/[0.08] p-6 space-y-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-[#14201C]/[0.08] text-[#1F6F5C] flex items-center justify-center">
                  <Fan className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-base text-[#14201C]">
                  Kipas bereaksi otomatis saat bahaya
                </h3>
                <p className="text-sm text-[#515E59] leading-relaxed">
                  Exhaust dan kipas sirkulasi menyala sendiri ketika suhu
                  melewati ambang bahaya, diikuti alarm Telegram ke peternak dan
                  tim pendamping.
                </p>
              </div>

              <div className="rounded-2xl bg-[#F7F6F2] border border-[#14201C]/[0.08] p-6 space-y-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-[#14201C]/[0.08] text-[#1F6F5C] flex items-center justify-center">
                  <ClipboardCheck className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-base text-[#14201C]">
                  Evaluasi berbasis data harian
                </h3>
                <p className="text-sm text-[#515E59] leading-relaxed">
                  Riwayat sensor dan catatan produksi harian (telur, pakan, dan
                  kesehatan ayam) tersimpan rapi dan dapat diunduh sebagai CSV
                  kapan saja.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pendaftaran Workshop & Info Kolaborasi */}
        <section
          id="workshop"
          className="scroll-mt-20 border-t border-[#14201C]/[0.08]"
        >
          <div className="max-w-6xl mx-auto px-6 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <FormPendaftaranWorkshop workshops={workshops} />
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#14201C]/[0.08] p-6 space-y-6">
              <div className="space-y-1">
                <h2 className="text-lg font-medium text-[#14201C]">
                  Kolaborasi &amp; spesifikasi sistem
                </h2>
                <p className="text-sm text-[#515E59]">
                  Dikembangkan bersama untuk program pengabdian masyarakat SEED
                  Wave 2 di Kota Palu, Sulawesi Tengah.
                </p>
              </div>

              <div className="rounded-xl bg-[#E6F2EE]/70 border border-[#1F6F5C]/[0.14] p-4 space-y-1.5 text-xs">
                <div className="font-medium text-[#14201C]">
                  Ambang otomasi kandang prototipe Palu
                </div>
                <div className="font-mono tabular-nums text-[#1F6F5C]">
                  Waspada 31,0 °C (3 mnt) · Bahaya 33,0 °C (2 mnt) · Histeresis 2 mnt
                </div>
                <div className="text-[#515E59]">
                  Aksi bahaya: nyalakan Exhaust Fan #1 &amp; Kipas Sirkulasi #1
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div className="text-xs font-medium text-[#6F7C77]">
                  Mitra kolaborasi Tim Kasubi
                </div>
                <ul className="space-y-2.5 text-[#515E59] text-xs leading-relaxed">
                  <li className="flex gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1F6F5C] shrink-0 mt-1.5" />
                    <span>
                      <strong className="font-medium text-[#14201C]">
                        SAUDAGRO
                      </strong>{' '}
                      — Rantai pasok dan akses mitra pasar telur
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1F6F5C] shrink-0 mt-1.5" />
                    <span>
                      <strong className="font-medium text-[#14201C]">
                        Sekolah Tani Muda Indonesia
                      </strong>{' '}
                      — Edukasi workshop &amp; pendampingan peternak
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1F6F5C] shrink-0 mt-1.5" />
                    <span>
                      <strong className="font-medium text-[#14201C]">
                        RINOYA UNTAD
                      </strong>{' '}
                      — Rekayasa IoT ESP32 &amp; kalibrasi sensor
                    </span>
                  </li>
                </ul>
              </div>

              <div className="pt-4 border-t border-[#14201C]/[0.08] space-y-2 text-xs">
                <div className="font-medium text-[#14201C]">
                  Tim pelaksana &amp; lokasi prototipe
                </div>
                <p className="text-[#515E59] leading-relaxed">
                  Rizki (Ketua Tim) · Pradani (Pengawasan) · Aida (Spesifikasi
                  IoT) · Dareean (Developer Web) · Deren (Lapangan) · Qhiran —
                  RINOYA (Teknis IoT)
                </p>
                <div className="text-[#515E59] pt-1">
                  <span className="font-medium text-[#14201C]">Lokasi:</span>{' '}
                  Kota Palu, Sulawesi Tengah
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-[#14201C]/[0.08] py-6 px-6 text-xs text-[#6F7C77]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            © 2026 Tim Kasubi — SAUDAGRO, Sekolah Tani Muda Indonesia &amp;
            RINOYA UNTAD
          </span>
          <span>Operasional &amp; telemetri Smart Coop · Kota Palu</span>
        </div>
      </footer>
    </div>
  )
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6 text-sm text-[#515E59]">
          Memuat halaman Kasubi Smart Coop
        </div>
      }
    >
      <PublicHomeContent />
    </Suspense>
  )
}
