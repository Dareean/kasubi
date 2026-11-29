'use client'

import { useState } from 'react'
import { Calendar, CheckCircle2, MapPin, Users } from 'lucide-react'
import { Workshop } from '@/lib/types'
import { formatWaktuWita } from '@/lib/waktu'

export function FormPendaftaranWorkshop({
  workshops,
}: {
  workshops: Workshop[]
}) {
  const [workshopTerpilihId, setWorkshopTerpilihId] = useState(
    workshops[0]?.id ?? ''
  )
  const [nama, setNama] = useState('')
  const [kontakWa, setKontakWa] = useState('')
  const [asal, setAsal] = useState('')
  const [sudahBeternak, setSudahBeternak] = useState<string>('belum')
  const [jumlahAyam, setJumlahAyam] = useState('')
  const [honeypot, setHoneypot] = useState('')

  const [sedangKirim, setSedangKirim] = useState(false)
  const [pesanSukses, setPesanSukses] = useState<string | null>(null)
  const [pesanError, setPesanError] = useState<string | null>(null)
  const [tambahanTerdaftar, setTambahanTerdaftar] = useState(0)

  const ws =
    workshops.find((w) => w.id === workshopTerpilihId) ?? workshops[0]

  if (!ws) {
    return (
      <div className="rounded-[20px] bg-white border border-[#D8DFDC]/80 p-6 text-center text-sm text-[#5C6B66]">
        Jadwal workshop berikutnya sedang disiapkan oleh Tim Kasubi.
      </div>
    )
  }

  const terdaftarSekarang = (ws.jumlah_terdaftar ?? 0) + tambahanTerdaftar
  const kuotaPenuh =
    ws.status !== 'buka' ||
    (ws.kuota !== null && terdaftarSekarang >= ws.kuota)

  return (
    <div className="bg-white rounded-[20px] border border-[#D8DFDC]/70 p-5 sm:p-6 space-y-5">
      {workshops.length > 1 && (
        <div>
          <label className="block text-xs font-semibold text-[#14201C] mb-1.5">
            Pilih Jadwal Workshop:
          </label>
          <select
            value={ws.id}
            onChange={(e) => {
              setWorkshopTerpilihId(e.target.value)
              setPesanSukses(null)
              setPesanError(null)
            }}
            className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3.5 py-2.5 text-sm font-medium text-[#14201C]"
          >
            {workshops.map((w) => (
              <option key={w.id} value={w.id}>
                {w.judul}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-3 border-b border-[#D8DFDC]/60 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#DDEFE8] text-[#1F6F5C]">
            Modul G • Tanpa Buat Akun
          </span>
          <span
            className={`text-xs font-semibold px-3 py-1 rounded-full ${
              kuotaPenuh
                ? 'bg-[#FBE9E4] text-[#B91C1C]'
                : 'bg-[#DDEFE8] text-[#1F6F5C]'
            }`}
          >
            {kuotaPenuh
              ? 'Pendaftaran Penuh / Ditutup'
              : `Kuota Tersedia: ${terdaftarSekarang} / ${ws.kuota ?? 15} peserta`}
          </span>
        </div>

        <h3 className="text-lg sm:text-xl font-bold text-[#14201C] leading-snug">
          {ws.judul}
        </h3>
        {ws.deskripsi && (
          <p className="text-xs sm:text-sm text-[#5C6B66] leading-relaxed">
            {ws.deskripsi}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs text-[#14201C]">
          <div className="flex items-center gap-2 bg-[#F5F7F6] rounded-xl px-3 py-2.5">
            <Calendar className="w-4 h-4 text-[#1F6F5C] shrink-0" />
            <span>
              <strong className="font-semibold">Waktu:</strong>{' '}
              <span className="text-[#5C6B66]">
                {formatWaktuWita(ws.jadwal_mulai)}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 bg-[#F5F7F6] rounded-xl px-3 py-2.5">
            <MapPin className="w-4 h-4 text-[#1F6F5C] shrink-0" />
            <span>
              <strong className="font-semibold">Lokasi:</strong>{' '}
              <span className="text-[#5C6B66]">
                {ws.lokasi ?? 'Kota Palu'}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 bg-[#F5F7F6] rounded-xl px-3 py-2.5">
            <Users className="w-4 h-4 text-[#1F6F5C] shrink-0" />
            <span>
              <strong className="font-semibold">Kuota:</strong>{' '}
              <span className="text-[#5C6B66]">
                {ws.kuota ?? 15} peserta (Gratis)
              </span>
            </span>
          </div>
        </div>
      </div>

      {pesanSukses ? (
        <div className="rounded-2xl bg-[#DDEFE8] border border-[#6FB09B] p-5 space-y-2 text-[#14201C]">
          <div className="flex items-center gap-2 font-bold text-base text-[#1F6F5C]">
            <CheckCircle2 className="w-5 h-5 text-[#1F6F5C]" />
            Pendaftaran Berhasil Dikirim!
          </div>
          <p className="text-xs sm:text-sm leading-relaxed text-[#14201C]">
            {pesanSukses}
          </p>
        </div>
      ) : kuotaPenuh ? (
        <div className="rounded-2xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-5 text-center space-y-1">
          <div className="font-bold text-sm text-[#92400E]">
            Pendaftaran Peserta Workshop Sudah Penuh
          </div>
          <p className="text-xs text-[#92400E]/90">
            Kuota {ws.kuota ?? 15} peserta untuk sesi ini telah terpenuhi.
            Silakan hubungi kontak Tim Kasubi di samping bila ingin masuk daftar
            tunggu sesi berikutnya.
          </p>
        </div>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setPesanError(null)
            setSedangKirim(true)
            try {
              const res = await fetch('/api/workshop/daftar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  workshop_id: ws.id,
                  nama,
                  kontak_wa: kontakWa,
                  asal: asal || null,
                  sudah_beternak: sudahBeternak === 'sudah',
                  jumlah_ayam_dimiliki:
                    sudahBeternak === 'sudah'
                      ? Number(jumlahAyam) || 0
                      : null,
                  website_url_hp: honeypot,
                }),
              })
              const json = await res.json()
              if (!res.ok || !json.ok) {
                setPesanError(
                  json.error ?? 'Gagal mengirim formulir pendaftaran.'
                )
                return
              }
              setTambahanTerdaftar((n) => n + 1)
              setPesanSukses(json.pesan)
            } finally {
              setSedangKirim(false)
            }
          }}
          className="space-y-3.5"
        >
          {pesanError && (
            <div className="rounded-xl bg-[#FBE9E4] border border-[#B91C1C]/30 px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
              {pesanError}
            </div>
          )}

          {/* Field Honeypot Tersembunyi untuk Anti-Spam (Modul G) */}
          <div className="hidden" aria-hidden="true">
            <label>
              Jangan diisi bila Anda manusia:
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#14201C] mb-1">
                Nama Lengkap Peserta *
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Ibu Rahmawati"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C] placeholder:text-[#5C6B66]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#14201C] mb-1">
                Nomor WhatsApp Aktif *
              </label>
              <input
                type="tel"
                inputMode="tel"
                required
                placeholder="Contoh: 081245678901"
                value={kontakWa}
                onChange={(e) => setKontakWa(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C] placeholder:text-[#5C6B66]"
              />
              <span className="block text-[11px] text-[#5C6B66] mt-1">
                Nomor WhatsApp bersifat rahasia (hanya untuk konfirmasi acara).
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#14201C] mb-1">
                Desa / Kelurahan / Instansi Asal
              </label>
              <input
                type="text"
                placeholder="Contoh: Kel. Tondo, Kota Palu"
                value={asal}
                onChange={(e) => setAsal(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C] placeholder:text-[#5C6B66]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#14201C] mb-1">
                Sudah Memelihara Ayam?
              </label>
              <div className="flex gap-2">
                <select
                  value={sudahBeternak}
                  onChange={(e) => setSudahBeternak(e.target.value)}
                  className="flex-1 rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3 py-2.5 text-sm text-[#14201C]"
                >
                  <option value="belum">Belum (Peternak Pemula)</option>
                  <option value="sudah">Sudah Beternak</option>
                </select>
                {sudahBeternak === 'sudah' && (
                  <input
                    type="number"
                    min={1}
                    placeholder="Jml ekor"
                    value={jumlahAyam}
                    onChange={(e) => setJumlahAyam(e.target.value)}
                    className="w-24 rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3 py-2.5 text-sm text-[#14201C]"
                  />
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={sedangKirim}
            className="w-full bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-6 py-3 rounded-xl text-sm transition disabled:opacity-50 cursor-pointer"
          >
            {sedangKirim
              ? 'Mengirim pendaftaran...'
              : 'Kirim Pendaftaran Workshop Gratis'}
          </button>
        </form>
      )}

      {/* Kotak Spesifikasi Prototipe Kandang Kasubi (sesuai Frame 237 FigCraft) */}
      <div className="rounded-2xl bg-[#DDEFE8] p-4 space-y-1.5 text-xs">
        <div className="font-bold text-[#14201C]">
          Spesifikasi Prototipe Kandang Kasubi (Kota Palu)
        </div>
        <div className="text-[#1F6F5C] font-medium">
          • Dimensi 2 × 2 × 4 m • 6 Ekor Uji (Kapasitas Fisik 12 Ekor)
        </div>
        <div className="text-[#5C6B66]">
          • Listrik PLN DC 12V + Aki Cadangan • Buffer Memori Offline ESP32
        </div>
        <div className="text-[#5C6B66]">
          • Berbeda dari Web Saudagro (Pasar) — Fokus Operasional &amp; Telemetri IoT
        </div>
      </div>
    </div>
  )
}
