import { NextRequest, NextResponse } from 'next/server'
import { catatAudit, getCurrentUser, isUserAdmin } from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { readLocalDb, writeLocalDb } from '@/lib/local-store'
import { SensorReading } from '@/lib/types'

async function bolehJalankanCron(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim()
  const auth = req.headers.get('authorization')
  if (secret && auth === `Bearer ${secret}`) return true
  const user = await getCurrentUser()
  return isUserAdmin(user)
}

// PRD 7.3: Agregasi ringkasan per jam & per hari serta retensi 90 hari dengan verifikasi jumlah_bacaan
export async function POST(req: NextRequest) {
  if (!(await bolehJalankanCron(req))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const [jamRes, hariRes, retRes] = await Promise.all([
      admin.rpc('agregasi_per_jam', { p_jam_ke_belakang: 48 }),
      admin.rpc('agregasi_per_hari', { p_hari_ke_belakang: 7 }),
      admin.rpc('jalankan_retensi'),
    ])
    return NextResponse.json({
      ok: true,
      ringkasan_jam_diperbarui: jamRes.data ?? 0,
      ringkasan_hari_diperbarui: hariRes.data ?? 0,
      retensi: retRes.data ?? {},
    })
  }

  const db = readLocalDb()
  const sekarang = new Date()
  const sekarangIso = sekarang.toISOString()
  let jamDiperbarui = 0

  // Agregasi jam untuk 24 jam terakhir di penyimpanan lokal
  const batasJam = Math.floor(sekarang.getTime() / 3600000) * 3600000
  const mulaiJam = batasJam - 24 * 3600000
  const perJam = new Map<string, SensorReading[]>()

  for (const r of db.sensor_readings) {
    const t = new Date(r.dibaca_pada).getTime()
    if (t < mulaiJam || t >= batasJam) continue
    const jamIso = new Date(Math.floor(t / 3600000) * 3600000).toISOString()
    const key = `${r.coop_id}|${jamIso}`
    const list = perJam.get(key) ?? []
    list.push(r)
    perJam.set(key, list)
  }

  for (const [key, list] of perJam.entries()) {
    const [coopId, periodeMulai] = key.split('|')
    const suhuVals = list
      .map((x) => x.suhu_c)
      .filter((v): v is number => v !== null)
    const tanahVals = list
      .map((x) => x.suhu_tanah_c)
      .filter((v): v is number => v !== null)
    const lembabVals = list
      .map((x) => x.kelembaban_pct)
      .filter((v): v is number => v !== null)
    const gasVals = list
      .map((x) => x.gas_nilai)
      .filter((v): v is number => v !== null)

    const avg = (arr: number[]) =>
      arr.length > 0
        ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2))
        : null

    const tMulai = new Date(periodeMulai).getTime()
    const jumlahAlarm = db.alerts.filter((a) => {
      const ta = new Date(a.dibuat_pada).getTime()
      return a.coop_id === coopId && ta >= tMulai && ta < tMulai + 3600000
    }).length

    const existing = db.reading_summaries.find(
      (s) =>
        s.coop_id === coopId &&
        s.jenis_periode === 'jam' &&
        s.periode_mulai === periodeMulai
    )
    if (existing) {
      existing.suhu_rata2 = avg(suhuVals)
      existing.suhu_min = suhuVals.length > 0 ? Math.min(...suhuVals) : null
      existing.suhu_maks = suhuVals.length > 0 ? Math.max(...suhuVals) : null
      existing.suhu_tanah_rata2 = avg(tanahVals)
      existing.kelembaban_rata2 = avg(lembabVals)
      existing.gas_rata2 = avg(gasVals)
      existing.gas_maks = gasVals.length > 0 ? Math.max(...gasVals) : null
      existing.jumlah_bacaan = list.length
      existing.jumlah_alarm = jumlahAlarm
      existing.dihitung_pada = sekarangIso
    } else {
      db.reading_summaries.push({
        id: db.seq_summary_id++,
        coop_id: coopId,
        jenis_periode: 'jam',
        periode_mulai: periodeMulai,
        suhu_rata2: avg(suhuVals),
        suhu_min: suhuVals.length > 0 ? Math.min(...suhuVals) : null,
        suhu_maks: suhuVals.length > 0 ? Math.max(...suhuVals) : null,
        suhu_tanah_rata2: avg(tanahVals),
        kelembaban_rata2: avg(lembabVals),
        gas_rata2: avg(gasVals),
        gas_maks: gasVals.length > 0 ? Math.max(...gasVals) : null,
        jumlah_bacaan: list.length,
        jumlah_alarm: jumlahAlarm,
        dihitung_pada: sekarangIso,
      })
    }
    jamDiperbarui += 1
  }

  // Retensi 90 hari dengan pengecekan kecocokan jumlah_bacaan (PRD 7.3)
  const batas90HariMs = sekarang.getTime() - 90 * 24 * 3600 * 1000
  let barisMentahDihapus = 0
  let jamDibatalkan = 0

  const grupLama = new Map<string, SensorReading[]>()
  for (const r of db.sensor_readings) {
    const t = new Date(r.dibaca_pada).getTime()
    if (t >= batas90HariMs) continue
    const jamIso = new Date(Math.floor(t / 3600000) * 3600000).toISOString()
    const key = `${r.coop_id}|${jamIso}`
    const arr = grupLama.get(key) ?? []
    arr.push(r)
    grupLama.set(key, arr)
  }

  const idsBolehHapus = new Set<number>()
  for (const [key, arr] of grupLama.entries()) {
    const [coopId, jamIso] = key.split('|')
    const sum = db.reading_summaries.find(
      (s) =>
        s.coop_id === coopId &&
        s.jenis_periode === 'jam' &&
        s.periode_mulai === jamIso &&
        s.jumlah_bacaan === arr.length
    )
    if (sum) {
      for (const r of arr) idsBolehHapus.add(r.id)
    } else {
      jamDibatalkan += 1
    }
  }

  if (idsBolehHapus.size > 0) {
    const sebelum = db.sensor_readings.length
    db.sensor_readings = db.sensor_readings.filter(
      (r) => !idsBolehHapus.has(r.id)
    )
    barisMentahDihapus = sebelum - db.sensor_readings.length
  }

  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: null,
    aksi: 'agregasi_dan_retensi_terjadwal',
    targetTabel: 'reading_summaries',
    detail: {
      ringkasan_jam_diperbarui: jamDiperbarui,
      baris_mentah_dihapus: barisMentahDihapus,
      jam_dibatalkan: jamDibatalkan,
    },
  })

  return NextResponse.json({
    ok: true,
    ringkasan_jam_diperbarui: jamDiperbarui,
    retensi: {
      baris_mentah_dihapus: barisMentahDihapus,
      jam_dibatalkan: jamDibatalkan,
    },
  })
}

export async function GET(req: NextRequest) {
  return POST(req)
}

