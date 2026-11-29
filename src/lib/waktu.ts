// Seluruh tampilan waktu memakai WITA (Asia/Makassar); database menyimpan UTC (PRD Bab 7.2 & Bab 11)
export const ZONA_WAKTU_DEFAULT = 'Asia/Makassar'

export function formatWaktuWita(
  iso: string | Date | null | undefined,
  zonaWaktu = ZONA_WAKTU_DEFAULT
): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  const bagian = new Intl.DateTimeFormat('id-ID', {
    timeZone: zonaWaktu,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
  return `${bagian.replace(':', '.')} WITA`
}

export function formatJamWita(
  iso: string | Date | null | undefined,
  zonaWaktu = ZONA_WAKTU_DEFAULT
): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  const jam = new Intl.DateTimeFormat('id-ID', {
    timeZone: zonaWaktu,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
  return `${jam.replace(':', '.')} WITA`
}

export function formatTanggalIndo(
  tanggalYmdAtauIso: string | null | undefined,
  zonaWaktu = ZONA_WAKTU_DEFAULT
): string {
  if (!tanggalYmdAtauIso) return '—'
  const d =
    tanggalYmdAtauIso.length === 10
      ? new Date(`${tanggalYmdAtauIso}T04:00:00Z`)
      : new Date(tanggalYmdAtauIso)
  if (Number.isNaN(d.getTime())) return tanggalYmdAtauIso
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: zonaWaktu,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

export function tanggalLokalSekarang(zonaWaktu = ZONA_WAKTU_DEFAULT): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaWaktu,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '11'
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${d}`
}

export function geserTanggalYmd(ymd: string, selisihHari: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + selisihHari))
  return dt.toISOString().slice(0, 10)
}

export function selisihHariYmd(dariYmd: string, sampaiYmd: string): number {
  const [y1, m1, d1] = dariYmd.split('-').map(Number)
  const [y2, m2, d2] = sampaiYmd.split('-').map(Number)
  const t1 = Date.UTC(y1, m1 - 1, d1)
  const t2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((t2 - t1) / 86400000)
}

export function waktuRelatifIndo(
  iso: string | Date | null | undefined,
  acuan: Date = new Date()
): string {
  if (!iso) return 'belum pernah mengirim data'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  const detik = Math.max(0, Math.round((acuan.getTime() - d.getTime()) / 1000))
  if (detik < 45) return 'baru saja'
  const menit = Math.floor(detik / 60)
  if (menit < 60) return `${menit} menit lalu`
  const jam = Math.floor(menit / 60)
  const sisaMenit = menit % 60
  if (jam < 24) {
    return sisaMenit > 0 ? `${jam} jam ${sisaMenit} menit lalu` : `${jam} jam lalu`
  }
  const hari = Math.floor(jam / 24)
  return `${hari} hari lalu`
}

