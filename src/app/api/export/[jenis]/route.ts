import { NextRequest, NextResponse } from 'next/server'
import {
  bolehLihatKandang,
  getCoopById,
  getCurrentUser,
  isUserAdmin,
} from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { readLocalDb } from '@/lib/local-store'
import { formatWaktuWita } from '@/lib/waktu'
import {
  AlertRecord,
  ControlCommand,
  ProductionLog,
  ReadingSummary,
  SensorReading,
  WorkshopRegistration,
} from '@/lib/types'

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return ''
  const str = String(val)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function susunCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',')
  const bodyLines = rows.map((r) => r.map(escapeCsvCell).join(','))
  // Tambahkan UTF-8 BOM agar langsung rapi saat dibuka di Microsoft Excel / Spreadsheet
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`
}

// Modul H & Lampiran A #34: Ekspor CSV untuk evaluasi (diverifikasi haknya di server)
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ jenis: string }> }
) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'Wajib login untuk mengekspor data' },
      { status: 401 }
    )
  }

  const { jenis } = await ctx.params
  const coopId = req.nextUrl.searchParams.get('coop_id')?.trim() ?? ''
  const dari = req.nextUrl.searchParams.get('dari')?.trim() ?? ''
  const sampai = req.nextUrl.searchParams.get('sampai')?.trim() ?? ''
  const workshopId = req.nextUrl.searchParams.get('workshop_id')?.trim() ?? ''

  // Ekspor peserta workshop hanya untuk Admin (Modul G)
  if (jenis === 'peserta-workshop') {
    if (!isUserAdmin(user)) {
      return NextResponse.json(
        { ok: false, error: 'Daftar peserta workshop hanya dapat diunduh admin' },
        { status: 403 }
      )
    }

    let regs: WorkshopRegistration[] = []
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      let q = admin
        .from('workshop_registrations')
        .select('*')
        .order('terdaftar_pada', { ascending: true })
      if (workshopId) q = q.eq('workshop_id', workshopId)
      const { data } = await q
      regs = (data ?? []) as WorkshopRegistration[]
    } else {
      const db = readLocalDb()
      regs = db.workshop_registrations.filter(
        (r) => !workshopId || r.workshop_id === workshopId
      )
    }

    const csv = susunCsv(
      [
        'nama_peserta',
        'nomor_whatsapp',
        'asal_desa_instansi',
        'sudah_beternak',
        'jumlah_ayam_dimiliki_ekor',
        'status_kehadiran',
        'terdaftar_pada_wita',
      ],
      regs.map((r) => [
        r.nama,
        r.kontak_wa,
        r.asal ?? '',
        r.sudah_beternak === null ? '' : r.sudah_beternak ? 'Ya' : 'Belum',
        r.jumlah_ayam_dimiliki ?? '',
        r.status_hadir,
        formatWaktuWita(r.terdaftar_pada),
      ])
    )

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="peserta-workshop-kasubi.csv"`,
      },
    })
  }

  // Untuk ekspor data kandang: wajib cek hak akses per kandang di server!
  if (!coopId || !(await bolehLihatKandang(user, coopId))) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Akses ditolak oleh server: Anda tidak berhak mengekspor data kandang ini.',
      },
      { status: 403 }
    )
  }

  const coop = await getCoopById(coopId)
  if (!coop) {
    return NextResponse.json(
      { ok: false, error: 'Kandang tidak ditemukan' },
      { status: 404 }
    )
  }

  const dariIso = dari ? new Date(`${dari}T00:00:00+08:00`).toISOString() : ''
  const sampaiIso = sampai
    ? new Date(`${sampai}T23:59:59+08:00`).toISOString()
    : ''

  if (jenis === 'ringkasan-harian') {
    let rows: ReadingSummary[] = []
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      let q = admin
        .from('reading_summaries')
        .select('*')
        .eq('coop_id', coopId)
        .eq('jenis_periode', 'hari')
        .order('periode_mulai', { ascending: true })
      if (dariIso) q = q.gte('periode_mulai', dariIso)
      if (sampaiIso) q = q.lte('periode_mulai', sampaiIso)
      const { data } = await q
      rows = (data ?? []) as ReadingSummary[]
    } else {
      const db = readLocalDb()
      rows = db.reading_summaries
        .filter(
          (s) =>
            s.coop_id === coopId &&
            s.jenis_periode === 'hari' &&
            (!dariIso || s.periode_mulai >= dariIso) &&
            (!sampaiIso || s.periode_mulai <= sampaiIso)
        )
        .sort((a, b) => a.periode_mulai.localeCompare(b.periode_mulai))
    }

    const csv = susunCsv(
      [
        'nama_kandang',
        'tanggal_wita',
        'suhu_rata2_c',
        'suhu_min_c',
        'suhu_maks_c',
        'suhu_ds18b20_rata2_c',
        'kelembaban_rata2_pct',
        'gas_mq_rata2',
        'gas_mq_maks',
        'jumlah_bacaan_masuk',
        'jumlah_kejadian_alarm',
      ],
      rows.map((r) => [
        coop.nama,
        new Intl.DateTimeFormat('en-CA', {
          timeZone: coop.zona_waktu,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(r.periode_mulai)),
        r.suhu_rata2 ?? '',
        r.suhu_min ?? '',
        r.suhu_maks ?? '',
        r.suhu_tanah_rata2 ?? '',
        r.kelembaban_rata2 ?? '',
        r.gas_rata2 ?? '',
        r.gas_maks ?? '',
        r.jumlah_bacaan,
        r.jumlah_alarm,
      ])
    )

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ringkasan-bacaan-harian-${coopId.slice(0, 8)}.csv"`,
      },
    })
  }

  if (jenis === 'produksi') {
    let rows: ProductionLog[] = []
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      let q = admin
        .from('production_logs')
        .select('*')
        .eq('coop_id', coopId)
        .order('tanggal', { ascending: true })
      if (dari) q = q.gte('tanggal', dari)
      if (sampai) q = q.lte('tanggal', sampai)
      const { data } = await q
      rows = (data ?? []) as ProductionLog[]
    } else {
      const db = readLocalDb()
      rows = db.production_logs
        .filter(
          (l) =>
            l.coop_id === coopId &&
            (!dari || l.tanggal >= dari) &&
            (!sampai || l.tanggal <= sampai)
        )
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
    }

    const csv = susunCsv(
      [
        'nama_kandang',
        'tanggal',
        'jumlah_ayam_uji_ekor',
        'kapasitas_fisik_ekor',
        'telur_butir',
        'telur_rusak_butir',
        'pakan_gram',
        'ayam_sakit_ekor',
        'ayam_mati_ekor',
        'catatan',
        'diperbarui_pada_wita',
      ],
      rows.map((l) => [
        coop.nama,
        l.tanggal,
        coop.jumlah_uji_ekor ?? 6,
        coop.kapasitas_ekor,
        l.telur_butir,
        l.telur_rusak_butir ?? 0,
        l.pakan_gram ?? '',
        l.ayam_sakit_ekor,
        l.ayam_mati_ekor,
        l.catatan ?? '',
        formatWaktuWita(l.diperbarui_pada, coop.zona_waktu),
      ])
    )

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="catatan-produksi-harian-${coopId.slice(0, 8)}.csv"`,
      },
    })
  }

  if (jenis === 'alarm') {
    let rows: AlertRecord[] = []
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      let q = admin
        .from('alerts')
        .select('*')
        .eq('coop_id', coopId)
        .order('dibuat_pada', { ascending: false })
      if (dariIso) q = q.gte('dibuat_pada', dariIso)
      if (sampaiIso) q = q.lte('dibuat_pada', sampaiIso)
      const { data } = await q
      rows = (data ?? []) as AlertRecord[]
    } else {
      const db = readLocalDb()
      rows = db.alerts
        .filter(
          (a) =>
            a.coop_id === coopId &&
            (!dariIso || a.dibuat_pada >= dariIso) &&
            (!sampaiIso || a.dibuat_pada <= sampaiIso)
        )
        .sort((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada))
    }

    const csv = susunCsv(
      [
        'nama_kandang',
        'waktu_kejadian_wita',
        'waktu_selesai_wita',
        'durasi_menit',
        'parameter',
        'level',
        'nilai_saat_kejadian',
        'ambang_dilewati',
        'telegram_terkirim',
        'pesan_alarm',
      ],
      rows.map((a) => {
        const durasi = a.selesai_pada
          ? Math.max(
              1,
              Math.round(
                (new Date(a.selesai_pada).getTime() -
                  new Date(a.dibuat_pada).getTime()) /
                  60000
              )
            )
          : 'Masih berlangsung'
        return [
          coop.nama,
          formatWaktuWita(a.dibuat_pada, coop.zona_waktu),
          a.selesai_pada ? formatWaktuWita(a.selesai_pada, coop.zona_waktu) : '',
          durasi,
          a.parameter,
          a.level,
          a.nilai_saat_kejadian ?? '',
          a.ambang_dilewati ?? '',
          a.telegram_terkirim ? 'Ya' : 'Tidak',
          a.pesan.replace(/\r?\n/g, ' | '),
        ]
      })
    )

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="daftar-alarm-${coopId.slice(0, 8)}.csv"`,
      },
    })
  }

  if (jenis === 'perintah-kontrol') {
    let rows: ControlCommand[] = []
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      let q = admin
        .from('control_commands')
        .select('*')
        .eq('coop_id', coopId)
        .order('dibuat_pada', { ascending: false })
      if (dariIso) q = q.gte('dibuat_pada', dariIso)
      if (sampaiIso) q = q.lte('dibuat_pada', sampaiIso)
      const { data } = await q
      rows = (data ?? []) as ControlCommand[]
    } else {
      const db = readLocalDb()
      rows = db.control_commands
        .filter(
          (c) =>
            c.coop_id === coopId &&
            (!dariIso || c.dibuat_pada >= dariIso) &&
            (!sampaiIso || c.dibuat_pada <= sampaiIso)
        )
        .sort((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada))
        .map((c) => ({
          ...c,
          oleh_user_nama: c.oleh_user_id
            ? db.users.find((u) => u.id === c.oleh_user_id)?.nama ?? c.oleh_user_id
            : 'Sistem Otomatis',
        }))
    }

    const csv = susunCsv(
      [
        'nama_kandang',
        'waktu_perintah_wita',
        'jenis_aktuator',
        'nomor_unit',
        'perintah',
        'sumber',
        'pelaku',
        'alasan',
        'status_kirim',
        'waktu_dikonfirmasi_wita',
      ],
      rows.map((c) => [
        coop.nama,
        formatWaktuWita(c.dibuat_pada, coop.zona_waktu),
        c.jenis_aktuator,
        c.nomor_unit,
        c.perintah,
        c.sumber,
        c.oleh_user_nama ?? c.oleh_user_id ?? 'Sistem Otomatis',
        c.alasan ?? '',
        c.status_kirim,
        c.dikonfirmasi_pada
          ? formatWaktuWita(c.dikonfirmasi_pada, coop.zona_waktu)
          : '',
      ])
    )

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="riwayat-perintah-kontrol-${coopId.slice(0, 8)}.csv"`,
      },
    })
  }

  // Cadangan penuh bacaan mentah (PRD 7.3 & Bab 11)
  if (jenis === 'bacaan-mentah') {
    let rows: SensorReading[] = []
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      let q = admin
        .from('sensor_readings')
        .select('*')
        .eq('coop_id', coopId)
        .order('dibaca_pada', { ascending: false })
        .limit(5000)
      if (dariIso) q = q.gte('dibaca_pada', dariIso)
      if (sampaiIso) q = q.lte('dibaca_pada', sampaiIso)
      const { data } = await q
      rows = (data ?? []) as SensorReading[]
    } else {
      const db = readLocalDb()
      rows = db.sensor_readings
        .filter(
          (r) =>
            r.coop_id === coopId &&
            (!dariIso || r.dibaca_pada >= dariIso) &&
            (!sampaiIso || r.dibaca_pada <= sampaiIso)
        )
        .sort((a, b) => b.dibaca_pada.localeCompare(a.dibaca_pada))
    }

    const csv = susunCsv(
      [
        'id_bacaan',
        'nama_kandang',
        'device_id',
        'dibaca_pada_wita',
        'diterima_pada_wita',
        'suhu_udara_c',
        'suhu_ds18b20_c',
        'kelembaban_pct',
        'gas_mq_nilai',
        'kipas_aktif',
        'pompa_aktif',
        'rssi_wifi_dbm',
      ],
      rows.map((r) => [
        r.id,
        coop.nama,
        r.device_id,
        formatWaktuWita(r.dibaca_pada, coop.zona_waktu),
        formatWaktuWita(r.diterima_pada, coop.zona_waktu),
        r.suhu_c ?? '',
        r.suhu_tanah_c ?? '',
        r.kelembaban_pct ?? '',
        r.gas_nilai ?? '',
        r.kipas_aktif === null ? '' : r.kipas_aktif ? 'Ya' : 'Tidak',
        r.pompa_aktif === null ? '' : r.pompa_aktif ? 'Ya' : 'Tidak',
        r.rssi_wifi ?? '',
      ])
    )

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="cadangan-penuh-sensor-readings-${coopId.slice(0, 8)}.csv"`,
      },
    })
  }

  return NextResponse.json(
    { ok: false, error: 'Jenis ekspor tidak dikenal' },
    { status: 400 }
  )
}

