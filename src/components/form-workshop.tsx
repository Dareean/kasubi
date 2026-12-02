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
      <div className="rounded-2xl bg-white border border-[#14201C]/[0.08] p-6 text-center text-sm text-[#515E59]">
        Jadwal workshop berikutnya sedang disiapkan oleh Tim Kasubi
      </div>
    )
  }

  const terdaftarSekarang = (ws.jumlah_terdaftar ?? 0) + tambahanTerdaftar
  const kuotaPenuh =
    ws.status !== 'buka' ||
    (ws.kuota !== null && terdaftarSekarang >= ws.kuota)

  const lokasiTampil = (ws.lokasi ?? 'Kota Palu')
    .replace(/^\[Placeholder Lokasi\s*[—-]\s*/i, '')
    .replace(/\]$/, '')

  return (
    <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-6 space-y-6">
      {workshops.length > 1 && (
        <div>
          <label className="block text-xs font-medium text-[#14201C] mb-2">
            Pilih jadwal workshop
          </label>
          <select
            value={ws.id}
            onChange={(e) => {
              setWorkshopTerpilihId(e.target.value)
              setPesanSukses(null)
              setPesanError(null)
            }}
            className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F7F6F2] px-3 text-sm text-[#14201C] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 transition-colors duration-150"
          >
            {workshops.map((w) => (
              <option key={w.id} value={w.id}>
                {w.judul}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-4 border-b border-[#14201C]/[0.08] pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#6F7C77]">
            Pendaftaran terbuka · Tanpa akun
          </span>
          <span
            className={`inline-flex items-center gap-1.5 font-mono tabular-nums px-2 py-0.5 rounded-md ${
              kuotaPenuh
                ? 'bg-[#FCECE8] text-[#B91C1C]'
                : 'bg-[#E6F2EE] text-[#1F6F5C]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                kuotaPenuh ? 'bg-[#B91C1C]' : 'bg-[#1F6F5C]'
              }`}
            />
            {kuotaPenuh
              ? 'Kuota penuh'
              : `Terdaftar ${terdaftarSekarang} / ${ws.kuota ?? 15}`}
          </span>
        </div>

        <h3 className="text-xl font-medium text-[#14201C] leading-snug">
          {ws.judul}
        </h3>
        {ws.deskripsi && (
          <p className="text-sm text-[#515E59] leading-relaxed">
            {ws.deskripsi}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
          <div className="flex items-start gap-2.5 bg-[#F7F6F2] rounded-xl p-3">
            <Calendar
              className="w-4 h-4 text-[#6F7C77] shrink-0 mt-0.5"
              strokeWidth={1.5}
            />
            <div className="space-y-0.5">
              <div className="text-[#6F7C77]">Waktu</div>
              <div className="font-mono tabular-nums text-[#14201C]">
                {formatWaktuWita(ws.jadwal_mulai)}
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 bg-[#F7F6F2] rounded-xl p-3">
            <MapPin
              className="w-4 h-4 text-[#6F7C77] shrink-0 mt-0.5"
              strokeWidth={1.5}
            />
            <div className="space-y-0.5">
              <div className="text-[#6F7C77]">Lokasi</div>
              <div className="text-[#14201C]">{lokasiTampil}</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 bg-[#F7F6F2] rounded-xl p-3">
            <Users
              className="w-4 h-4 text-[#6F7C77] shrink-0 mt-0.5"
              strokeWidth={1.5}
            />
            <div className="space-y-0.5">
              <div className="text-[#6F7C77]">Kuota</div>
              <div className="font-mono tabular-nums text-[#14201C]">
                {ws.kuota ?? 15} peserta (Gratis)
              </div>
            </div>
          </div>
        </div>
      </div>

      {pesanSukses ? (
        <div className="rounded-xl bg-[#E6F2EE] border border-[#1F6F5C]/25 p-5 space-y-2 text-[#14201C]">
          <div className="flex items-center gap-2 font-medium text-base text-[#1F6F5C]">
            <CheckCircle2 className="w-4 h-4 text-[#1F6F5C]" strokeWidth={1.5} />
            Pendaftaran berhasil dikirim
          </div>
          <p className="text-sm leading-relaxed text-[#14201C]">
            {pesanSukses}
          </p>
        </div>
      ) : kuotaPenuh ? (
        <div className="rounded-xl bg-[#FEF7E6] border border-[#D97706]/30 p-5 space-y-1">
          <div className="font-medium text-sm text-[#A16207]">
            Kuota peserta workshop sudah terpenuhi
          </div>
          <p className="text-xs text-[#515E59] leading-relaxed">
            Kuota {ws.kuota ?? 15} peserta untuk sesi ini telah terisi.
            Informasi sesi berikutnya akan diumumkan oleh Tim Kasubi.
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
                  json.error ?? 'Gagal mengirim formulir pendaftaran'
                )
                return
              }
              setTambahanTerdaftar((n) => n + 1)
              setPesanSukses(json.pesan)
            } finally {
              setSedangKirim(false)
            }
          }}
          className="space-y-4"
        >
          {pesanError && (
            <div className="rounded-lg bg-[#FCECE8] border border-[#B91C1C]/25 px-4 py-3 text-xs font-medium text-[#B91C1C]">
              {pesanError}
            </div>
          )}

          {/* Field honeypot anti-spam */}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#14201C] mb-1.5">
                Nama lengkap peserta
              </label>
              <input
                type="text"
                required
                placeholder="Ibu Rahmawati"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F7F6F2] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] placeholder:text-[#6F7C77] transition-colors duration-150"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#14201C] mb-1.5">
                Nomor WhatsApp aktif
              </label>
              <input
                type="tel"
                inputMode="tel"
                required
                placeholder="081245678901"
                value={kontakWa}
                onChange={(e) => setKontakWa(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F7F6F2] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 font-mono text-sm tabular-nums text-[#14201C] placeholder:font-sans placeholder:text-[#6F7C77] transition-colors duration-150"
              />
              <span className="block text-[11px] text-[#6F7C77] mt-1">
                Hanya digunakan panitia untuk konfirmasi kehadiran
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#14201C] mb-1.5">
                Kelurahan atau instansi asal
              </label>
              <input
                type="text"
                placeholder="Kel. Tondo, Kota Palu"
                value={asal}
                onChange={(e) => setAsal(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F7F6F2] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] placeholder:text-[#6F7C77] transition-colors duration-150"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#14201C] mb-1.5">
                Pengalaman beternak ayam
              </label>
              <div className="flex gap-2">
                <select
                  value={sudahBeternak}
                  onChange={(e) => setSudahBeternak(e.target.value)}
                  className="flex-1 h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F7F6F2] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] transition-colors duration-150"
                >
                  <option value="belum">Belum (pemula)</option>
                  <option value="sudah">Sudah beternak</option>
                </select>
                {sudahBeternak === 'sudah' && (
                  <input
                    type="number"
                    min={1}
                    placeholder="Ekor"
                    value={jumlahAyam}
                    onChange={(e) => setJumlahAyam(e.target.value)}
                    className="w-24 h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F7F6F2] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 font-mono text-sm tabular-nums text-[#14201C]"
                  />
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={sedangKirim}
            className="w-full h-11 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-5 rounded-lg text-sm transition-colors duration-150 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {sedangKirim
              ? 'Mengirim pendaftaran'
              : 'Kirim pendaftaran workshop gratis'}
          </button>
        </form>
      )}

      {/* Spesifikasi prototipe kandang */}
      <div className="rounded-xl bg-[#F7F6F2] border border-[#14201C]/[0.06] p-4 space-y-1 text-xs">
        <div className="font-medium text-[#14201C]">
          Spesifikasi prototipe kandang Kasubi (Kota Palu)
        </div>
        <div className="font-mono tabular-nums text-[#1F6F5C]">
          Dimensi 2 × 2 × 4 m · 6 ekor uji (kapasitas fisik 12 ekor)
        </div>
        <div className="text-[#515E59]">
          Listrik PLN DC 12V + aki cadangan · Penyimpanan offline pada ESP32
        </div>
      </div>
    </div>
  )
}
