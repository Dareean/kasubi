import { AlertLevel, ParameterPantau } from './types'
import { formatAngka } from './utils'
import { formatJamWita } from './waktu'

export function labelParameter(param: ParameterPantau): string {
  switch (param) {
    case 'suhu':
      return 'Suhu kandang'
    case 'kelembaban':
      return 'Kelembaban kandang'
    case 'gas':
      return 'Kualitas udara / gas'
    case 'offline_perangkat':
      return 'Koneksi perangkat'
  }
}

export function satuanParameter(param: ParameterPantau): string {
  switch (param) {
    case 'suhu':
      return '°C'
    case 'kelembaban':
      return '%'
    case 'gas':
      return ''
    case 'offline_perangkat':
      return ' menit'
  }
}

export function susunPesanAlarmTelegram(opts: {
  level: AlertLevel
  namaKandang: string
  parameter: ParameterPantau
  nilai: number | null
  ambang: number | null
  waktuIso: string
  zonaWaktu?: string
  tindakanOtomatis: string | null
}): string {
  const judulLevel = opts.level === 'bahaya' ? 'BAHAYA' : 'WASPADA'
  const jamWita = formatJamWita(opts.waktuIso, opts.zonaWaktu)

  if (opts.parameter === 'offline_perangkat') {
    const menit = opts.nilai !== null ? Math.round(opts.nilai) : 15
    return [
      `${judulLevel} — ${opts.namaKandang}`,
      `Perangkat ESP32 tidak mengirim data selama ${menit} menit (batas: ${opts.ambang ?? 15} menit).`,
      `Waktu: ${jamWita}`,
      `Tindakan sistem: tidak ada aktuator jarak jauh yang dapat digerakkan; otomasi darurat lokal berjalan di ESP32.`,
      `Periksa listrik PLN/aki cadangan dan koneksi WiFi di kandang.`,
    ].join('\n')
  }

  const satuan = satuanParameter(opts.parameter)
  const desimal = opts.parameter === 'gas' ? 0 : 1
  const nilaiTeks = `${formatAngka(opts.nilai, desimal)}${satuan}`
  const ambangTeks = `${formatAngka(opts.ambang, desimal)}${satuan}`
  const namaParam = labelParameter(opts.parameter)
  const labelAmbang = opts.level === 'bahaya' ? 'ambang bahaya' : 'ambang waspada'
  const tindakan =
    opts.tindakanOtomatis && opts.tindakanOtomatis.trim().length > 0
      ? opts.tindakanOtomatis
      : 'tidak ada aktuator otomatis yang dinyalakan.'

  return [
    `${judulLevel} — ${opts.namaKandang}`,
    `${namaParam} ${nilaiTeks} (${labelAmbang}: di atas ${ambangTeks})`,
    `Waktu: ${jamWita}`,
    `Tindakan sistem: ${tindakan}`,
    `Buka dashboard untuk melihat kondisi terkini dan mengambil alih kontrol bila perlu.`,
  ].join('\n')
}

export function susunPesanKembaliAmanTelegram(opts: {
  namaKandang: string
  parameter: ParameterPantau
  levelTerakhir: AlertLevel
  nilaiSekarang: number | null
  waktuSelesaiIso: string
  durasiMenit: number
  zonaWaktu?: string
  tindakanPenutup?: string | null
}): string {
  const jamWita = formatJamWita(opts.waktuSelesaiIso, opts.zonaWaktu)
  const durasi = Math.max(1, Math.round(opts.durasiMenit))

  if (opts.parameter === 'offline_perangkat') {
    return [
      `KEMBALI AMAN — ${opts.namaKandang}`,
      `Perangkat ESP32 kembali terhubung pada ${jamWita}.`,
      `Kejadian offline berlangsung sekitar ${durasi} menit.`,
    ].join('\n')
  }

  const satuan = satuanParameter(opts.parameter)
  const desimal = opts.parameter === 'gas' ? 0 : 1
  const nilaiTeks = `${formatAngka(opts.nilaiSekarang, desimal)}${satuan}`
  const namaParam = labelParameter(opts.parameter)
  const barisTindakan = opts.tindakanPenutup ? `\n${opts.tindakanPenutup}` : ''

  return [
    `KEMBALI AMAN — ${opts.namaKandang}`,
    `${namaParam} turun ke ${nilaiTeks} pada ${jamWita}.`,
    `Kejadian ${opts.levelTerakhir} berlangsung sekitar ${durasi} menit.${barisTindakan}`,
  ].join('\n')
}

export async function kirimPesanTelegramKeChatIds(
  chatIds: string[],
  pesan: string
): Promise<{ terkirim: boolean; jumlahBerhasil: number; detail: string }> {
  const unik = Array.from(
    new Set(chatIds.map((c) => c?.trim()).filter((c): c is string => Boolean(c)))
  )

  if (unik.length === 0) {
    return {
      terkirim: false,
      jumlahBerhasil: 0,
      detail: 'Belum ada penerima dengan telegram_chat_id aktif untuk kandang ini',
    }
  }

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
  if (!token) {
    return {
      terkirim: false,
      jumlahBerhasil: 0,
      detail: 'TELEGRAM_BOT_TOKEN belum dikonfigurasi di .env.local',
    }
  }

  let berhasil = 0
  for (const chatId of unik) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: pesan,
        }),
      })
      if (res.ok) {
        berhasil += 1
      }
    } catch {
      // Lanjutkan ke penerima berikutnya bila satu gagal
    }
  }

  return {
    terkirim: berhasil > 0,
    jumlahBerhasil: berhasil,
    detail:
      berhasil > 0
        ? `Terkirim ke ${berhasil}/${unik.length} penerima Telegram`
        : 'Gagal menghubungi API Telegram',
  }
}

