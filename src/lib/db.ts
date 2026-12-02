import crypto from 'crypto'
import { cookies } from 'next/headers'
import {
  ActuatorState,
  AktuatorJenis,
  AktuatorMode,
  AlertRecord,
  AuditLog,
  ControlCommand,
  Coop,
  CoopMember,
  CoopStatus,
  Device,
  HadirStatus,
  ParameterPantau,
  PeranKandang,
  PerintahJenis,
  PerintahSumber,
  ProductionLog,
  ReadingSummary,
  SensorReading,
  StatusKeamanan,
  ThresholdRule,
  ThresholdState,
  UserProfile,
  UserRole,
  Workshop,
  WorkshopRegistration,
  WorkshopStatus,
} from './types'
import { isSupabaseConfigured } from './supabase/client'
import { createSupabaseServerClient } from './supabase/server'
import { createSupabaseAdminClient } from './supabase/admin'
import {
  LocalUserWithPassword,
  readLocalDb,
  writeLocalDb,
} from './local-store'
import {
  buatKodeTautanTelegram,
  buatTokenPerangkatBaru,
  hashTokenSha256,
} from './crypto-hash'
import { geserTanggalYmd, selisihHariYmd, tanggalLokalSekarang } from './waktu'

export const LOCAL_SESSION_COOKIE = 'kasubi_local_uid'

function stripPassword(u: LocalUserWithPassword): UserProfile {
  const { password_hash: _pw, ...profil } = u
  void _pw
  return profil
}

// =====================================================================
// AUTENTIKASI & HAK AKSES
// =====================================================================

export async function getCurrentUser(): Promise<UserProfile | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient()
    if (!supabase) return null
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return null
    const admin = createSupabaseAdminClient() ?? supabase
    const { data } = await admin
      .from('users')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()
    if (!data || !data.aktif) return null
    return data as UserProfile
  }

  const cookieStore = await cookies()
  const uid = cookieStore.get(LOCAL_SESSION_COOKIE)?.value
  if (!uid) return null
  const db = readLocalDb()
  const u = db.users.find((x) => x.id === uid && x.aktif)
  return u ? stripPassword(u) : null
}

export function isUserAdmin(user: UserProfile | null): boolean {
  return Boolean(user && user.aktif && user.role === 'admin')
}

export async function getCoopMembershipsForUser(
  userId: string
): Promise<CoopMember[]> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) return []
    const { data } = await admin
      .from('coop_members')
      .select('*')
      .eq('user_id', userId)
    return (data ?? []) as CoopMember[]
  }
  const db = readLocalDb()
  return db.coop_members.filter((m) => m.user_id === userId)
}

export async function bolehLihatKandang(
  user: UserProfile | null,
  coopId: string
): Promise<boolean> {
  if (!user || !user.aktif) return false
  if (user.role === 'admin') return true
  const memberships = await getCoopMembershipsForUser(user.id)
  return memberships.some((m) => m.coop_id === coopId)
}

export async function bolehKontrolKandang(
  user: UserProfile | null,
  coopId: string
): Promise<boolean> {
  if (!user || !user.aktif) return false
  if (user.role === 'admin') return true
  if (user.role === 'viewer') return false
  const memberships = await getCoopMembershipsForUser(user.id)
  return memberships.some(
    (m) => m.coop_id === coopId && m.peran_di_kandang === 'pengelola'
  )
}

export async function bolehCatatProduksi(
  user: UserProfile | null,
  coopId: string
): Promise<boolean> {
  if (!user || !user.aktif) return false
  if (user.role === 'admin') return true
  if (user.role === 'viewer') return false
  const memberships = await getCoopMembershipsForUser(user.id)
  return memberships.some(
    (m) =>
      m.coop_id === coopId &&
      (m.peran_di_kandang === 'pengelola' || m.peran_di_kandang === 'pencatat')
  )
}

export async function getPeranUserDiKandang(
  user: UserProfile | null,
  coopId: string
): Promise<'admin' | PeranKandang | null> {
  if (!user || !user.aktif) return null
  if (user.role === 'admin') return 'admin'
  const memberships = await getCoopMembershipsForUser(user.id)
  const m = memberships.find((x) => x.coop_id === coopId)
  if (!m) return null
  if (user.role === 'viewer') return 'pemantau'
  return m.peran_di_kandang
}

export async function catatAudit(opts: {
  pelakuUserId: string | null
  aksi: string
  targetTabel?: string | null
  targetId?: string | null
  detail?: Record<string, unknown> | null
}): Promise<void> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) return
    await admin.from('audit_logs').insert({
      pelaku_user_id: opts.pelakuUserId,
      aksi: opts.aksi,
      target_tabel: opts.targetTabel ?? null,
      target_id: opts.targetId ?? null,
      detail: opts.detail ?? null,
    })
    return
  }
  const db = readLocalDb()
  db.audit_logs.unshift({
    id: db.seq_audit_id++,
    pelaku_user_id: opts.pelakuUserId,
    aksi: opts.aksi,
    target_tabel: opts.targetTabel ?? null,
    target_id: opts.targetId ?? null,
    detail: opts.detail ?? null,
    dibuat_pada: new Date().toISOString(),
  })
  writeLocalDb(db)
}

// =====================================================================
// KANDANG (COOPS) & SNAPSHOT DASHBOARD
// =====================================================================

export async function getAccessibleCoops(user: UserProfile): Promise<Coop[]> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) return []
    if (user.role === 'admin') {
      const { data } = await admin
        .from('coops')
        .select('*')
        .order('dibuat_pada', { ascending: true })
      return (data ?? []) as Coop[]
    }
    const memberships = await getCoopMembershipsForUser(user.id)
    const ids = memberships.map((m) => m.coop_id)
    if (ids.length === 0) return []
    const { data } = await admin
      .from('coops')
      .select('*')
      .in('id', ids)
      .order('dibuat_pada', { ascending: true })
    return (data ?? []) as Coop[]
  }

  const db = readLocalDb()
  if (user.role === 'admin') {
    return db.coops
  }
  const allowedIds = new Set(
    db.coop_members.filter((m) => m.user_id === user.id).map((m) => m.coop_id)
  )
  return db.coops.filter((c) => allowedIds.has(c.id))
}

export async function getCoopById(coopId: string): Promise<Coop | null> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) return null
    const { data } = await admin
      .from('coops')
      .select('*')
      .eq('id', coopId)
      .maybeSingle()
    return (data as Coop) ?? null
  }
  const db = readLocalDb()
  return db.coops.find((c) => c.id === coopId) ?? null
}

// Khusus bridge MQTT: ambil perangkat berdasarkan id tanpa token (bridge tepercaya).
export async function getPerangkatById(deviceId: string): Promise<Device | null> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) return null
    const { data } = await admin
      .from('devices')
      .select('*')
      .eq('id', deviceId)
      .maybeSingle()
    return (data as Device) ?? null
  }
  const db = readLocalDb()
  return db.devices.find((d) => d.id === deviceId) ?? null
}

export interface CoopDashboardSnapshot {
  coop: Coop
  peranUser: 'admin' | PeranKandang
  bolehKontrol: boolean
  bolehCatat: boolean
  devices: Device[]
  perangkatOnline: boolean
  terakhirKirimPada: string | null
  bacaanTerakhir: SensorReading | null
  actuators: ActuatorState[]
  thresholds: ThresholdRule[]
  alertsAktif: AlertRecord[]
  alertsTerbaru: AlertRecord[]
  commandsTerbaru: ControlCommand[]
  statusKeamanan: StatusKeamanan
  kualitasUdaraLabel: 'BAIK' | 'WASPADA' | 'BURUK' | 'BELUM ADA DATA'
  logHariIni: ProductionLog | null
  ringkasanProduksi7Hari: {
    totalTelur7Hari: number
    rataTelurPerHari: number
    totalKematianUji: number
    tanggalBelumDiisi: string[]
  }
}

export async function getCoopDashboardSnapshot(
  user: UserProfile,
  coopId: string
): Promise<CoopDashboardSnapshot | null> {
  const boleh = await bolehLihatKandang(user, coopId)
  if (!boleh) return null

  const coop = await getCoopById(coopId)
  if (!coop) return null

  const peranUser = (await getPeranUserDiKandang(user, coopId)) ?? 'pemantau'
  const [bolehKontrol, bolehCatat] = await Promise.all([
    bolehKontrolKandang(user, coopId),
    bolehCatatProduksi(user, coopId),
  ])

  let devices: Device[] = []
  let bacaanTerakhir: SensorReading | null = null
  let actuators: ActuatorState[] = []
  let thresholds: ThresholdRule[] = []
  let alertsTerbaru: AlertRecord[] = []
  let commandsTerbaru: ControlCommand[] = []
  let logsProduksi: ProductionLog[] = []

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) return null
    const [devRes, readRes, actRes, thrRes, alRes, cmdRes, prodRes] =
      await Promise.all([
        admin
          .from('devices')
          .select(
            'id, coop_id, nama, jenis, token_aktif, token_dibuat_pada, status_online, terakhir_kirim_pada, versi_firmware, dibuat_pada'
          )
          .eq('coop_id', coopId)
          .order('dibuat_pada', { ascending: true }),
        admin
          .from('sensor_readings')
          .select('*')
          .eq('coop_id', coopId)
          .order('dibaca_pada', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from('actuator_states')
          .select('*')
          .eq('coop_id', coopId)
          .eq('aktif', true)
          .order('jenis_aktuator')
          .order('nomor_unit'),
        admin.from('thresholds').select('*').eq('coop_id', coopId),
        admin
          .from('alerts')
          .select('*')
          .eq('coop_id', coopId)
          .order('dibuat_pada', { ascending: false })
          .limit(25),
        admin
          .from('control_commands')
          .select('*')
          .eq('coop_id', coopId)
          .order('dibuat_pada', { ascending: false })
          .limit(20),
        admin
          .from('production_logs')
          .select('*')
          .eq('coop_id', coopId)
          .order('tanggal', { ascending: false })
          .limit(90),
      ])
    devices = (devRes.data ?? []) as Device[]
    bacaanTerakhir = (readRes.data as SensorReading) ?? null
    actuators = (actRes.data ?? []) as ActuatorState[]
    thresholds = (thrRes.data ?? []) as ThresholdRule[]
    alertsTerbaru = (alRes.data ?? []) as AlertRecord[]
    commandsTerbaru = (cmdRes.data ?? []) as ControlCommand[]
    logsProduksi = (prodRes.data ?? []) as ProductionLog[]
  } else {
    const db = readLocalDb()
    devices = db.devices
      .filter((d) => d.coop_id === coopId)
      .map(({ token_hash: _th, ...rest }) => {
        void _th
        return rest
      })
    const semuaBacaan = db.sensor_readings
      .filter((r) => r.coop_id === coopId)
      .sort((a, b) => b.dibaca_pada.localeCompare(a.dibaca_pada))
    bacaanTerakhir = semuaBacaan[0] ?? null
    actuators = db.actuator_states
      .filter((a) => a.coop_id === coopId && a.aktif)
      .sort((a, b) =>
        a.jenis_aktuator === b.jenis_aktuator
          ? a.nomor_unit - b.nomor_unit
          : a.jenis_aktuator.localeCompare(b.jenis_aktuator)
      )
    thresholds = db.thresholds.filter((t) => t.coop_id === coopId)
    alertsTerbaru = db.alerts
      .filter((a) => a.coop_id === coopId)
      .sort((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada))
      .slice(0, 25)
    commandsTerbaru = db.control_commands
      .filter((c) => c.coop_id === coopId)
      .sort((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada))
      .slice(0, 20)
      .map((c) => ({
        ...c,
        oleh_user_nama: c.oleh_user_id
          ? db.users.find((u) => u.id === c.oleh_user_id)?.nama ?? null
          : null,
      }))
    logsProduksi = db.production_logs
      .filter((p) => p.coop_id === coopId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  }

  // Hitung status perangkat online berdasarkan batas offline (default 5 menit — Bab 8.3)
  const aturanOffline = thresholds.find(
    (t) => t.parameter === 'offline_perangkat' && t.aktif
  )
  const batasMenitOffline = Number(aturanOffline?.batas_waspada ?? 5)
  const terakhirKirimPada =
    devices
      .map((d) => d.terakhir_kirim_pada)
      .filter((x): x is string => Boolean(x))
      .sort()
      .reverse()[0] ??
    bacaanTerakhir?.diterima_pada ??
    null

  const selisihMenitKirim = terakhirKirimPada
    ? (Date.now() - new Date(terakhirKirimPada).getTime()) / 60000
    : Infinity
  const perangkatOnline =
    devices.some((d) => d.status_online) && selisihMenitKirim <= batasMenitOffline

  // Q12: Status AMAN/WASPADA/BAHAYA dihitung dari alarm aktif (yang sudah memenuhi durasi minimum)
  const alertsAktif = alertsTerbaru.filter((a) => a.selesai_pada === null)
  let statusKeamanan: StatusKeamanan = 'aman'
  if (alertsAktif.some((a) => a.level === 'bahaya')) {
    statusKeamanan = 'bahaya'
  } else if (alertsAktif.some((a) => a.level === 'waspada')) {
    statusKeamanan = 'waspada'
  }

  // Q21: Label kualitas udara untuk peternak (Baik / Waspada / Buruk)
  const aturanGas = thresholds.find((t) => t.parameter === 'gas')
  const nilaiGas = bacaanTerakhir?.gas_nilai ?? null
  let kualitasUdaraLabel: 'BAIK' | 'WASPADA' | 'BURUK' | 'BELUM ADA DATA' =
    'BELUM ADA DATA'
  if (nilaiGas !== null && nilaiGas !== undefined) {
    const alarmGasAktif = alertsAktif.find((a) => a.parameter === 'gas')
    if (
      alarmGasAktif?.level === 'bahaya' ||
      (aturanGas?.batas_bahaya !== null &&
        aturanGas?.batas_bahaya !== undefined &&
        nilaiGas > Number(aturanGas.batas_bahaya))
    ) {
      kualitasUdaraLabel = 'BURUK'
    } else if (
      alarmGasAktif?.level === 'waspada' ||
      (aturanGas?.batas_waspada !== null &&
        aturanGas?.batas_waspada !== undefined &&
        nilaiGas > Number(aturanGas.batas_waspada))
    ) {
      kualitasUdaraLabel = 'WASPADA'
    } else {
      kualitasUdaraLabel = 'BAIK'
    }
  }

  // Ringkasan produksi harian & tanggal yang belum diisi sejak tanggal_mulai_uji (Modul E, Q20)
  const hariIni = tanggalLokalSekarang(coop.zona_waktu)
  const logHariIni = logsProduksi.find((l) => l.tanggal === hariIni) ?? null
  const tujuhHariLalu = geserTanggalYmd(hariIni, -6)
  const log7Hari = logsProduksi.filter(
    (l) => l.tanggal >= tujuhHariLalu && l.tanggal <= hariIni
  )
  const totalTelur7Hari = log7Hari.reduce((s, l) => s + l.telur_butir, 0)
  const rataTelurPerHari =
    log7Hari.length > 0
      ? Number((totalTelur7Hari / log7Hari.length).toFixed(1))
      : 0

  const mulaiUji = coop.tanggal_mulai_uji ?? geserTanggalYmd(hariIni, -13)
  const logSejakUji = logsProduksi.filter((l) => l.tanggal >= mulaiUji)
  const totalKematianUji = logSejakUji.reduce((s, l) => s + l.ayam_mati_ekor, 0)

  const setTanggalTerisi = new Set(logsProduksi.map((l) => l.tanggal))
  const tanggalBelumDiisi: string[] = []
  const jumlahHariCek = Math.min(30, Math.max(0, selisihHariYmd(mulaiUji, hariIni)))
  for (let i = 0; i <= jumlahHariCek; i++) {
    const tgl = geserTanggalYmd(hariIni, -i)
    if (tgl < mulaiUji) break
    if (!setTanggalTerisi.has(tgl)) {
      tanggalBelumDiisi.push(tgl)
    }
  }

  return {
    coop,
    peranUser,
    bolehKontrol,
    bolehCatat,
    devices,
    perangkatOnline,
    terakhirKirimPada,
    bacaanTerakhir,
    actuators,
    thresholds,
    alertsAktif,
    alertsTerbaru,
    commandsTerbaru,
    statusKeamanan,
    kualitasUdaraLabel,
    logHariIni,
    ringkasanProduksi7Hari: {
      totalTelur7Hari,
      rataTelurPerHari,
      totalKematianUji,
      tanggalBelumDiisi,
    },
  }
}

// =====================================================================
// GRAFIK HISTORIS (MODUL B)
// =====================================================================

export interface TitikGrafikSensor {
  waktu: string
  suhu: number | null
  suhu_tanah: number | null
  kelembaban: number | null
  gas: number | null
  jumlah_bacaan: number
}

export async function getDataGrafikHistoris(
  coopId: string,
  rentang: 'hari_ini' | '7_hari' | '30_hari'
): Promise<{
  titik: TitikGrafikSensor[]
  thresholds: ThresholdRule[]
  alarmsPadaRentang: AlertRecord[]
}> {
  const sekarang = new Date()
  const dariMs =
    rentang === 'hari_ini'
      ? sekarang.getTime() - 24 * 3600 * 1000
      : rentang === '7_hari'
        ? sekarang.getTime() - 7 * 24 * 3600 * 1000
        : sekarang.getTime() - 30 * 24 * 3600 * 1000
  const dariIso = new Date(dariMs).toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) return { titik: [], thresholds: [], alarmsPadaRentang: [] }

    const [thrRes, alRes] = await Promise.all([
      admin.from('thresholds').select('*').eq('coop_id', coopId),
      admin
        .from('alerts')
        .select('*')
        .eq('coop_id', coopId)
        .gte('dibuat_pada', dariIso)
        .order('dibuat_pada', { ascending: true }),
    ])

    // Kriteria penerimaan Modul B: Rentang 30 hari memakai data ringkasan per jam, bukan data mentah.
    if (rentang === '30_hari') {
      const { data: sumData } = await admin
        .from('reading_summaries')
        .select('*')
        .eq('coop_id', coopId)
        .eq('jenis_periode', 'jam')
        .gte('periode_mulai', dariIso)
        .order('periode_mulai', { ascending: true })

      const titik: TitikGrafikSensor[] = (sumData ?? []).map(
        (s: ReadingSummary) => ({
          waktu: s.periode_mulai,
          suhu: s.suhu_rata2 !== null ? Number(s.suhu_rata2) : null,
          suhu_tanah:
            s.suhu_tanah_rata2 !== null ? Number(s.suhu_tanah_rata2) : null,
          kelembaban:
            s.kelembaban_rata2 !== null ? Number(s.kelembaban_rata2) : null,
          gas: s.gas_rata2 !== null ? Number(s.gas_rata2) : null,
          jumlah_bacaan: s.jumlah_bacaan,
        })
      )
      return {
        titik,
        thresholds: (thrRes.data ?? []) as ThresholdRule[],
        alarmsPadaRentang: (alRes.data ?? []) as AlertRecord[],
      }
    }

    const menitEmber = rentang === 'hari_ini' ? 15 : 60
    const { data: emberData } = await admin.rpc('bacaan_per_ember', {
      p_coop: coopId,
      p_dari: dariIso,
      p_sampai: sekarang.toISOString(),
      p_menit: menitEmber,
    })

    const titik: TitikGrafikSensor[] = (emberData ?? []).map(
      (r: {
        waktu: string
        suhu: number | null
        suhu_tanah: number | null
        kelembaban: number | null
        gas: number | null
        jumlah: number
      }) => ({
        waktu: r.waktu,
        suhu: r.suhu !== null ? Number(r.suhu) : null,
        suhu_tanah: r.suhu_tanah !== null ? Number(r.suhu_tanah) : null,
        kelembaban: r.kelembaban !== null ? Number(r.kelembaban) : null,
        gas: r.gas !== null ? Number(r.gas) : null,
        jumlah_bacaan: r.jumlah,
      })
    )

    return {
      titik,
      thresholds: (thrRes.data ?? []) as ThresholdRule[],
      alarmsPadaRentang: (alRes.data ?? []) as AlertRecord[],
    }
  }

  // Penyimpanan lokal
  const db = readLocalDb()
  const thresholds = db.thresholds.filter((t) => t.coop_id === coopId)
  const alarmsPadaRentang = db.alerts
    .filter((a) => a.coop_id === coopId && a.dibuat_pada >= dariIso)
    .sort((a, b) => a.dibuat_pada.localeCompare(b.dibuat_pada))

  if (rentang === '30_hari') {
    const sumJam = db.reading_summaries
      .filter(
        (s) =>
          s.coop_id === coopId &&
          s.jenis_periode === 'jam' &&
          s.periode_mulai >= dariIso
      )
      .sort((a, b) => a.periode_mulai.localeCompare(b.periode_mulai))

    // Kelompokkan per 6 jam agar di layar ponsel tetap ringan dan terbaca
    const kelompok = new Map<string, ReadingSummary[]>()
    for (const s of sumJam) {
      const t = new Date(s.periode_mulai).getTime()
      const k = new Date(
        Math.floor(t / (6 * 3600 * 1000)) * (6 * 3600 * 1000)
      ).toISOString()
      const arr = kelompok.get(k) ?? []
      arr.push(s)
      kelompok.set(k, arr)
    }

    const titik: TitikGrafikSensor[] = Array.from(kelompok.entries()).map(
      ([waktu, arr]) => {
        const avg = (fn: (x: ReadingSummary) => number | null) => {
          const vals = arr
            .map(fn)
            .filter((v): v is number => v !== null && v !== undefined)
          if (vals.length === 0) return null
          return Number(
            (vals.reduce((a, b) => a + Number(b), 0) / vals.length).toFixed(2)
          )
        }
        return {
          waktu,
          suhu: avg((x) => x.suhu_rata2),
          suhu_tanah: avg((x) => x.suhu_tanah_rata2),
          kelembaban: avg((x) => x.kelembaban_rata2),
          gas: avg((x) => x.gas_rata2),
          jumlah_bacaan: arr.reduce((a, b) => a + b.jumlah_bacaan, 0),
        }
      }
    )
    return { titik, thresholds, alarmsPadaRentang }
  }

  const menitEmber = rentang === 'hari_ini' ? 15 : 120
  const msEmber = menitEmber * 60 * 1000
  const bacaan = db.sensor_readings
    .filter((r) => r.coop_id === coopId && r.dibaca_pada >= dariIso)
    .sort((a, b) => a.dibaca_pada.localeCompare(b.dibaca_pada))

  const emberMap = new Map<string, SensorReading[]>()
  for (const r of bacaan) {
    const t = new Date(r.dibaca_pada).getTime()
    const k = new Date(Math.floor(t / msEmber) * msEmber).toISOString()
    const list = emberMap.get(k) ?? []
    list.push(r)
    emberMap.set(k, list)
  }

  const titik: TitikGrafikSensor[] = Array.from(emberMap.entries()).map(
    ([waktu, list]) => {
      const avg = (fn: (x: SensorReading) => number | null) => {
        const vals = list
          .map(fn)
          .filter((v): v is number => v !== null && v !== undefined)
        if (vals.length === 0) return null
        return Number(
          (vals.reduce((a, b) => a + Number(b), 0) / vals.length).toFixed(2)
        )
      }
      return {
        waktu,
        suhu: avg((x) => x.suhu_c),
        suhu_tanah: avg((x) => x.suhu_tanah_c),
        kelembaban: avg((x) => x.kelembaban_pct),
        gas: avg((x) => x.gas_nilai),
        jumlah_bacaan: list.length,
      }
    }
  )

  return { titik, thresholds, alarmsPadaRentang }
}

// =====================================================================
// KONTROL AKTUATOR & PERINTAH (MODUL C, Q7, Q8, Q9)
// =====================================================================

export async function buatPerintahKontrol(opts: {
  coopId: string
  deviceId?: string | null
  jenisAktuator: AktuatorJenis
  nomorUnit: number
  perintah: PerintahJenis
  sumber: PerintahSumber
  olehUserId: string | null
  alasan: string | null
}): Promise<ControlCommand> {
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) throw new Error('Database belum siap')

    let devId = opts.deviceId ?? null
    if (!devId) {
      const { data: dev } = await admin
        .from('devices')
        .select('id')
        .eq('coop_id', opts.coopId)
        .eq('token_aktif', true)
        .order('dibuat_pada', { ascending: true })
        .limit(1)
        .maybeSingle()
      devId = dev?.id ?? null
    }

    const { data, error } = await admin
      .from('control_commands')
      .insert({
        coop_id: opts.coopId,
        device_id: devId,
        jenis_aktuator: opts.jenisAktuator,
        nomor_unit: opts.nomorUnit,
        perintah: opts.perintah,
        sumber: opts.sumber,
        oleh_user_id: opts.olehUserId,
        alasan: opts.alasan,
        status_kirim: 'menunggu',
        dibuat_pada: sekarangIso,
      })
      .select('*')
      .single()

    if (error || !data) {
      throw new Error(error?.message ?? 'Gagal menyimpan perintah kontrol')
    }
    return data as ControlCommand
  }

  const db = readLocalDb()
  const devId =
    opts.deviceId ??
    db.devices.find((d) => d.coop_id === opts.coopId && d.token_aktif)?.id ??
    null

  const cmd: ControlCommand = {
    id: crypto.randomUUID(),
    coop_id: opts.coopId,
    device_id: devId,
    jenis_aktuator: opts.jenisAktuator,
    nomor_unit: opts.nomorUnit,
    perintah: opts.perintah,
    sumber: opts.sumber,
    oleh_user_id: opts.olehUserId,
    oleh_user_nama: opts.olehUserId
      ? db.users.find((u) => u.id === opts.olehUserId)?.nama ?? null
      : null,
    alasan: opts.alasan,
    status_kirim: 'menunggu',
    dibuat_pada: sekarangIso,
    terkirim_pada: null,
    dikonfirmasi_pada: null,
  }
  db.control_commands.unshift(cmd)
  writeLocalDb(db)
  return cmd
}

export async function konfirmasiPerintahPerangkat(
  commandIds: string[],
  deviceId?: string
): Promise<number> {
  if (commandIds.length === 0) return 0
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) return 0
    let query = admin
      .from('control_commands')
      .select('*')
      .in('id', commandIds)
    if (deviceId) {
      query = query.eq('device_id', deviceId)
    }
    const { data: cmds } = await query
    if (!cmds || cmds.length === 0) return 0

    for (const c of cmds as ControlCommand[]) {
      await admin
        .from('control_commands')
        .update({
          status_kirim: 'dikonfirmasi',
          terkirim_pada: c.terkirim_pada ?? sekarangIso,
          dikonfirmasi_pada: sekarangIso,
        })
        .eq('id', c.id)

      const updateAct: Record<string, unknown> = {
        diperbarui_pada: sekarangIso,
      }
      if (c.perintah === 'nyala') {
        updateAct.menyala = true
        updateAct.menyala_sejak = sekarangIso
      } else if (c.perintah === 'mati') {
        updateAct.menyala = false
        updateAct.menyala_sejak = null
      } else if (c.perintah === 'mode_otomatis') {
        updateAct.mode = 'otomatis'
      } else if (c.perintah === 'mode_manual') {
        updateAct.mode = 'manual'
      }

      await admin
        .from('actuator_states')
        .update(updateAct)
        .eq('coop_id', c.coop_id)
        .eq('jenis_aktuator', c.jenis_aktuator)
        .eq('nomor_unit', c.nomor_unit)
    }
    return cmds.length
  }

  const db = readLocalDb()
  let jumlah = 0
  for (const id of commandIds) {
    const cmd = db.control_commands.find(
      (c) => c.id === id && (!deviceId || c.device_id === deviceId)
    )
    if (!cmd) continue
    cmd.status_kirim = 'dikonfirmasi'
    cmd.terkirim_pada = cmd.terkirim_pada ?? sekarangIso
    cmd.dikonfirmasi_pada = sekarangIso
    jumlah += 1

    const act = db.actuator_states.find(
      (a) =>
        a.coop_id === cmd.coop_id &&
        a.jenis_aktuator === cmd.jenis_aktuator &&
        a.nomor_unit === cmd.nomor_unit
    )
    if (act) {
      act.diperbarui_pada = sekarangIso
      if (cmd.perintah === 'nyala') {
        act.menyala = true
        act.menyala_sejak = sekarangIso
      } else if (cmd.perintah === 'mati') {
        act.menyala = false
        act.menyala_sejak = null
      } else if (cmd.perintah === 'mode_otomatis') {
        act.mode = 'otomatis'
      } else if (cmd.perintah === 'mode_manual') {
        act.mode = 'manual'
      }
    }
  }
  writeLocalDb(db)
  return jumlah
}

// =====================================================================
// VALIDASI PERANGKAT ESP32 & PENERIMA ALARM TELEGRAM
// =====================================================================

export async function verifikasiPerangkatDenganToken(
  deviceId: string,
  rawToken: string | null
): Promise<Device | null> {
  if (!rawToken || !deviceId) return null
  const tokenHash = hashTokenSha256(rawToken)

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) return null
    const { data } = await admin
      .from('devices')
      .select('*')
      .eq('id', deviceId)
      .eq('token_hash', tokenHash)
      .eq('token_aktif', true)
      .maybeSingle()
    return (data as Device) ?? null
  }

  const db = readLocalDb()
  const dev = db.devices.find(
    (d) => d.id === deviceId && d.token_aktif && d.token_hash === tokenHash
  )
  return dev ?? null
}

// Q15: Penerima alarm suatu kandang = anggota kandang dengan terima_alarm = true + admin dengan terima_alarm_semua = true
export async function getPenerimaTelegramKandang(
  coopId: string
): Promise<string[]> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) return []
    const [membersRes, adminsRes] = await Promise.all([
      admin
        .from('coop_members')
        .select('user_id, terima_alarm, users!inner(telegram_chat_id, aktif)')
        .eq('coop_id', coopId)
        .eq('terima_alarm', true),
      admin
        .from('users')
        .select('telegram_chat_id')
        .eq('role', 'admin')
        .eq('aktif', true)
        .eq('terima_alarm_semua', true)
        .not('telegram_chat_id', 'is', null),
    ])

    const chatIds: string[] = []
    for (const m of (membersRes.data ?? []) as unknown as Array<{
      users: { telegram_chat_id: string | null; aktif: boolean }
    }>) {
      if (m.users?.aktif && m.users?.telegram_chat_id) {
        chatIds.push(m.users.telegram_chat_id)
      }
    }
    for (const a of (adminsRes.data ?? []) as Array<{
      telegram_chat_id: string | null
    }>) {
      if (a.telegram_chat_id) chatIds.push(a.telegram_chat_id)
    }
    return Array.from(new Set(chatIds))
  }

  const db = readLocalDb()
  const memberUserIds = new Set(
    db.coop_members
      .filter((m) => m.coop_id === coopId && m.terima_alarm)
      .map((m) => m.user_id)
  )
  const chatIds = db.users
    .filter(
      (u) =>
        u.aktif &&
        u.telegram_chat_id &&
        (memberUserIds.has(u.id) || (u.role === 'admin' && u.terima_alarm_semua))
    )
    .map((u) => u.telegram_chat_id!)

  return Array.from(new Set(chatIds))
}

// =====================================================================
// PENCATATAN PRODUKSI HARIAN (MODUL E, Q19, Q20)
// =====================================================================

export async function getProductionLogsForCoop(
  coopId: string,
  dariTanggal?: string,
  sampaiTanggal?: string
): Promise<ProductionLog[]> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) return []
    let q = admin
      .from('production_logs')
      .select('*')
      .eq('coop_id', coopId)
      .order('tanggal', { ascending: false })
    if (dariTanggal) q = q.gte('tanggal', dariTanggal)
    if (sampaiTanggal) q = q.lte('tanggal', sampaiTanggal)
    const { data } = await q
    return (data ?? []) as ProductionLog[]
  }

  const db = readLocalDb()
  return db.production_logs
    .filter(
      (l) =>
        l.coop_id === coopId &&
        (!dariTanggal || l.tanggal >= dariTanggal) &&
        (!sampaiTanggal || l.tanggal <= sampaiTanggal)
    )
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    .map((l) => ({
      ...l,
      diisi_oleh_nama:
        db.users.find((u) => u.id === l.diisi_oleh)?.nama ?? undefined,
    }))
}

export async function simpanProductionLog(
  user: UserProfile,
  input: {
    coopId: string
    tanggal: string
    telurButir: number
    telurRusakButir?: number | null
    pakanGram?: number | null
    ayamSakitEkor: number
    ayamMatiEkor: number
    catatan?: string | null
  }
): Promise<ProductionLog> {
  const boleh = await bolehCatatProduksi(user, input.coopId)
  if (!boleh) {
    throw new Error('Anda tidak memiliki hak untuk mengisi catatan produksi kandang ini.')
  }

  const coop = await getCoopById(input.coopId)
  if (!coop) throw new Error('Kandang tidak ditemukan.')

  const hariIni = tanggalLokalSekarang(coop.zona_waktu)
  const selisih = selisihHariYmd(input.tanggal, hariIni)
  if (selisih < 0) {
    throw new Error('Tidak dapat mengisi catatan produksi untuk tanggal masa depan.')
  }
  // Q19: Non-admin maksimal 7 hari ke belakang; admin tanpa batas
  if (user.role !== 'admin' && selisih > 7) {
    throw new Error(
      'Pengelola/pencatat hanya dapat mengisi atau memperbaiki catatan maksimal 7 hari ke belakang. Hubungi admin untuk tanggal yang lebih lama.'
    )
  }

  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) throw new Error('Database belum siap')

    const { data: existing } = await admin
      .from('production_logs')
      .select('id, diisi_oleh, dibuat_pada')
      .eq('coop_id', input.coopId)
      .eq('tanggal', input.tanggal)
      .maybeSingle()

    if (existing) {
      const { data, error } = await admin
        .from('production_logs')
        .update({
          telur_butir: input.telurButir,
          telur_rusak_butir: input.telurRusakButir ?? null,
          pakan_gram: input.pakanGram ?? null,
          ayam_sakit_ekor: input.ayamSakitEkor,
          ayam_mati_ekor: input.ayamMatiEkor,
          catatan: input.catatan?.trim() || null,
          diperbarui_oleh: user.id,
          diperbarui_pada: sekarangIso,
        })
        .eq('id', existing.id)
        .select('*')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Gagal memperbarui log produksi')
      return data as ProductionLog
    }

    const { data, error } = await admin
      .from('production_logs')
      .insert({
        coop_id: input.coopId,
        tanggal: input.tanggal,
        telur_butir: input.telurButir,
        telur_rusak_butir: input.telurRusakButir ?? null,
        pakan_gram: input.pakanGram ?? null,
        ayam_sakit_ekor: input.ayamSakitEkor,
        ayam_mati_ekor: input.ayamMatiEkor,
        catatan: input.catatan?.trim() || null,
        diisi_oleh: user.id,
        dibuat_pada: sekarangIso,
        diperbarui_oleh: user.id,
        diperbarui_pada: sekarangIso,
      })
      .select('*')
      .single()

    if (error || !data) throw new Error(error?.message ?? 'Gagal menyimpan log produksi')
    return data as ProductionLog
  }

  const db = readLocalDb()
  const existing = db.production_logs.find(
    (l) => l.coop_id === input.coopId && l.tanggal === input.tanggal
  )
  if (existing) {
    existing.telur_butir = input.telurButir
    existing.telur_rusak_butir = input.telurRusakButir ?? null
    existing.pakan_gram = input.pakanGram ?? null
    existing.ayam_sakit_ekor = input.ayamSakitEkor
    existing.ayam_mati_ekor = input.ayamMatiEkor
    existing.catatan = input.catatan?.trim() || null
    existing.diperbarui_oleh = user.id
    existing.diperbarui_pada = sekarangIso
    writeLocalDb(db)
    return existing
  }

  const baru: ProductionLog = {
    id: crypto.randomUUID(),
    coop_id: input.coopId,
    tanggal: input.tanggal,
    telur_butir: input.telurButir,
    telur_rusak_butir: input.telurRusakButir ?? null,
    pakan_gram: input.pakanGram ?? null,
    ayam_sakit_ekor: input.ayamSakitEkor,
    ayam_mati_ekor: input.ayamMatiEkor,
    catatan: input.catatan?.trim() || null,
    diisi_oleh: user.id,
    diisi_oleh_nama: user.nama,
    dibuat_pada: sekarangIso,
    diperbarui_oleh: user.id,
    diperbarui_pada: sekarangIso,
  }
  db.production_logs.push(baru)
  writeLocalDb(db)
  return baru
}

// =====================================================================
// WORKSHOP & HALAMAN PUBLIK (MODUL G, Q23)
// =====================================================================

export async function getPublicWorkshops(): Promise<Workshop[]> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient() ?? (await createSupabaseServerClient())
    if (!admin) return []
    const { data: ws } = await admin
      .from('workshops')
      .select('*')
      .neq('status', 'draf')
      .order('jadwal_mulai', { ascending: true })
    const list = (ws ?? []) as Workshop[]
    for (const w of list) {
      const { count } = await admin
        .from('workshop_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('workshop_id', w.id)
      w.jumlah_terdaftar = count ?? 0
    }
    return list
  }

  const db = readLocalDb()
  return db.workshops
    .filter((w) => w.status !== 'draf')
    .map((w) => ({
      ...w,
      jumlah_terdaftar: db.workshop_registrations.filter(
        (r) => r.workshop_id === w.id
      ).length,
    }))
}

export async function daftarkanPesertaWorkshop(input: {
  workshopId: string
  nama: string
  kontakWa: string
  asal?: string | null
  sudahBeternak?: boolean | null
  jumlahAyamDimiliki?: number | null
}): Promise<WorkshopRegistration> {
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) throw new Error('Layanan pendaftaran sedang belum terhubung.')

    const { data: ws } = await admin
      .from('workshops')
      .select('*')
      .eq('id', input.workshopId)
      .maybeSingle()
    if (!ws || ws.status !== 'buka') {
      throw new Error('Pendaftaran untuk workshop ini sedang ditutup.')
    }
    if (ws.kuota) {
      const { count } = await admin
        .from('workshop_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('workshop_id', ws.id)
      if ((count ?? 0) >= ws.kuota) {
        throw new Error('Mohon maaf, kuota peserta workshop sudah penuh.')
      }
    }

    const { data, error } = await admin
      .from('workshop_registrations')
      .insert({
        workshop_id: input.workshopId,
        nama: input.nama.trim(),
        kontak_wa: input.kontakWa.trim(),
        asal: input.asal?.trim() || null,
        sudah_beternak: input.sudahBeternak ?? null,
        jumlah_ayam_dimiliki: input.jumlahAyamDimiliki ?? null,
        status_hadir: 'terdaftar',
        terdaftar_pada: sekarangIso,
      })
      .select('*')
      .single()

    if (error || !data) {
      throw new Error(error?.message ?? 'Gagal menyimpan pendaftaran workshop.')
    }
    return data as WorkshopRegistration
  }

  const db = readLocalDb()
  const ws = db.workshops.find((w) => w.id === input.workshopId)
  if (!ws || ws.status !== 'buka') {
    throw new Error('Pendaftaran untuk workshop ini sedang ditutup.')
  }
  const terdaftar = db.workshop_registrations.filter(
    (r) => r.workshop_id === ws.id
  ).length
  if (ws.kuota !== null && terdaftar >= ws.kuota) {
    throw new Error('Mohon maaf, kuota peserta workshop sudah penuh.')
  }

  const reg: WorkshopRegistration = {
    id: crypto.randomUUID(),
    workshop_id: ws.id,
    nama: input.nama.trim(),
    kontak_wa: input.kontakWa.trim(),
    asal: input.asal?.trim() || null,
    sudah_beternak: input.sudahBeternak ?? null,
    jumlah_ayam_dimiliki: input.jumlahAyamDimiliki ?? null,
    status_hadir: 'terdaftar',
    terdaftar_pada: sekarangIso,
  }
  db.workshop_registrations.push(reg)
  writeLocalDb(db)
  return reg
}

// =====================================================================
// MANAJEMEN ADMIN (MODUL F)
// =====================================================================

export async function getAllAdminData() {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) throw new Error('SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi')

    const [
      usersRes,
      coopsRes,
      membersRes,
      devRes,
      actRes,
      thrRes,
      wsRes,
      wregRes,
      auditRes,
    ] = await Promise.all([
      admin.from('users').select('*').order('dibuat_pada', { ascending: true }),
      admin.from('coops').select('*').order('dibuat_pada', { ascending: true }),
      admin.from('coop_members').select('*'),
      admin
        .from('devices')
        .select(
          'id, coop_id, nama, jenis, token_aktif, token_dibuat_pada, status_online, terakhir_kirim_pada, versi_firmware, dibuat_pada'
        )
        .order('dibuat_pada', { ascending: true }),
      admin
        .from('actuator_states')
        .select('*')
        .order('coop_id')
        .order('jenis_aktuator')
        .order('nomor_unit'),
      admin.from('thresholds').select('*').order('coop_id').order('parameter'),
      admin
        .from('workshops')
        .select('*')
        .order('dibuat_pada', { ascending: false }),
      admin
        .from('workshop_registrations')
        .select('*')
        .order('terdaftar_pada', { ascending: false }),
      admin
        .from('audit_logs')
        .select('*')
        .order('dibuat_pada', { ascending: false })
        .limit(50),
    ])

    return {
      users: (usersRes.data ?? []) as UserProfile[],
      coops: (coopsRes.data ?? []) as Coop[],
      coopMembers: (membersRes.data ?? []) as CoopMember[],
      devices: (devRes.data ?? []) as Device[],
      actuators: (actRes.data ?? []) as ActuatorState[],
      thresholds: (thrRes.data ?? []) as ThresholdRule[],
      workshops: (wsRes.data ?? []) as Workshop[],
      workshopRegistrations: (wregRes.data ?? []) as WorkshopRegistration[],
      auditLogs: (auditRes.data ?? []) as AuditLog[],
    }
  }

  const db = readLocalDb()
  return {
    users: db.users.map(stripPassword),
    coops: db.coops,
    coopMembers: db.coop_members.map((m) => {
      const u = db.users.find((x) => x.id === m.user_id)
      return {
        ...m,
        user_nama: u?.nama,
        user_email: u?.email,
        user_role: u?.role,
        user_telegram_chat_id: u?.telegram_chat_id,
      }
    }),
    devices: db.devices.map(({ token_hash: _th, ...rest }) => {
      void _th
      return rest
    }),
    actuators: db.actuator_states,
    thresholds: db.thresholds,
    workshops: db.workshops.map((w) => ({
      ...w,
      jumlah_terdaftar: db.workshop_registrations.filter(
        (r) => r.workshop_id === w.id
      ).length,
    })),
    workshopRegistrations: db.workshop_registrations,
    auditLogs: db.audit_logs.slice(0, 50).map((a) => ({
      ...a,
      pelaku_nama: a.pelaku_user_id
        ? db.users.find((u) => u.id === a.pelaku_user_id)?.nama ?? null
        : 'Sistem Otomatis',
    })),
  }
}

export async function adminSimpanKandang(
  adminUser: UserProfile,
  input: {
    id?: string
    nama: string
    lokasi?: string | null
    kapasitas_ekor: number
    jumlah_uji_ekor?: number | null
    ukuran_kandang?: string | null
    status: CoopStatus
    tanggal_mulai_uji?: string | null
    tanggal_selesai_uji?: string | null
  }
): Promise<Coop> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    if (input.id) {
      const { data, error } = await admin
        .from('coops')
        .update({
          nama: input.nama.trim(),
          lokasi: input.lokasi?.trim() || null,
          kapasitas_ekor: input.kapasitas_ekor,
          jumlah_uji_ekor: input.jumlah_uji_ekor ?? null,
          ukuran_kandang: input.ukuran_kandang?.trim() || null,
          status: input.status,
          tanggal_mulai_uji: input.tanggal_mulai_uji || null,
          tanggal_selesai_uji: input.tanggal_selesai_uji || null,
        })
        .eq('id', input.id)
        .select('*')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Gagal ubah kandang')
      await catatAudit({
        pelakuUserId: adminUser.id,
        aksi: 'ubah_kandang',
        targetTabel: 'coops',
        targetId: input.id,
        detail: { nama: input.nama, status: input.status },
      })
      return data as Coop
    }

    const { data, error } = await admin
      .from('coops')
      .insert({
        nama: input.nama.trim(),
        lokasi: input.lokasi?.trim() || null,
        kapasitas_ekor: input.kapasitas_ekor,
        jumlah_uji_ekor: input.jumlah_uji_ekor ?? 6,
        ukuran_kandang: input.ukuran_kandang?.trim() || '2 × 2 × 4 m',
        status: input.status,
        zona_waktu: 'Asia/Makassar',
        tanggal_mulai_uji: input.tanggal_mulai_uji || null,
        tanggal_selesai_uji: input.tanggal_selesai_uji || null,
      })
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal tambah kandang')
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'tambah_kandang',
      targetTabel: 'coops',
      targetId: data.id,
      detail: { nama: input.nama },
    })
    return data as Coop
  }

  const db = readLocalDb()
  if (input.id) {
    const c = db.coops.find((x) => x.id === input.id)
    if (!c) throw new Error('Kandang tidak ditemukan')
    c.nama = input.nama.trim()
    c.lokasi = input.lokasi?.trim() || null
    c.kapasitas_ekor = input.kapasitas_ekor
    c.jumlah_uji_ekor = input.jumlah_uji_ekor ?? null
    c.ukuran_kandang = input.ukuran_kandang?.trim() || null
    c.status = input.status
    c.tanggal_mulai_uji = input.tanggal_mulai_uji || null
    c.tanggal_selesai_uji = input.tanggal_selesai_uji || null
    writeLocalDb(db)
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'ubah_kandang',
      targetTabel: 'coops',
      targetId: c.id,
      detail: { nama: c.nama, status: c.status },
    })
    return c
  }

  const baru: Coop = {
    id: crypto.randomUUID(),
    nama: input.nama.trim(),
    lokasi: input.lokasi?.trim() || null,
    kapasitas_ekor: input.kapasitas_ekor,
    jumlah_uji_ekor: input.jumlah_uji_ekor ?? 6,
    ukuran_kandang: input.ukuran_kandang?.trim() || '2 × 2 × 4 m',
    status: input.status,
    zona_waktu: 'Asia/Makassar',
    tanggal_mulai_uji: input.tanggal_mulai_uji || null,
    tanggal_selesai_uji: input.tanggal_selesai_uji || null,
    dibuat_pada: sekarangIso,
  }
  db.coops.push(baru)
  // Buat ambang default untuk kandang baru
  db.thresholds.push(
    {
      id: crypto.randomUUID(),
      coop_id: baru.id,
      parameter: 'suhu',
      batas_waspada: 30,
      batas_bahaya: 32,
      aksi_aktuator: ['kipas', 'exhaust'],
      durasi_waspada_menit: 10,
      durasi_bahaya_menit: 5,
      histeresis_menit: 5,
      aktif: true,
      diperbarui_oleh: adminUser.id,
      diperbarui_pada: sekarangIso,
    },
    {
      id: crypto.randomUUID(),
      coop_id: baru.id,
      parameter: 'gas',
      batas_waspada: 400,
      batas_bahaya: 550,
      aksi_aktuator: ['exhaust'],
      durasi_waspada_menit: 10,
      durasi_bahaya_menit: 5,
      histeresis_menit: 5,
      aktif: true,
      diperbarui_oleh: adminUser.id,
      diperbarui_pada: sekarangIso,
    },
    {
      id: crypto.randomUUID(),
      coop_id: baru.id,
      parameter: 'kelembaban',
      batas_waspada: 80,
      batas_bahaya: null,
      aksi_aktuator: [],
      durasi_waspada_menit: 30,
      durasi_bahaya_menit: 0,
      histeresis_menit: 5,
      aktif: true,
      diperbarui_oleh: adminUser.id,
      diperbarui_pada: sekarangIso,
    },
    {
      id: crypto.randomUUID(),
      coop_id: baru.id,
      parameter: 'offline_perangkat',
      batas_waspada: 5,
      batas_bahaya: 15,
      aksi_aktuator: [],
      durasi_waspada_menit: 0,
      durasi_bahaya_menit: 0,
      histeresis_menit: 0,
      aktif: true,
      diperbarui_oleh: adminUser.id,
      diperbarui_pada: sekarangIso,
    }
  )
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: adminUser.id,
    aksi: 'tambah_kandang',
    targetTabel: 'coops',
    targetId: baru.id,
    detail: { nama: baru.nama },
  })
  return baru
}

export async function adminTambahAtauPutarTokenPerangkat(
  adminUser: UserProfile,
  input: {
    deviceId?: string
    coopId: string
    nama: string
    versiFirmware?: string | null
    cabutSaja?: boolean
  }
): Promise<{ device: Device; tokenAsli: string | null }> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  const sekarangIso = new Date().toISOString()

  if (input.cabutSaja && input.deviceId) {
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      const { data, error } = await admin
        .from('devices')
        .update({ token_aktif: false, status_online: false })
        .eq('id', input.deviceId)
        .select('*')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Gagal mencabut token')
      await catatAudit({
        pelakuUserId: adminUser.id,
        aksi: 'cabut_token_perangkat',
        targetTabel: 'devices',
        targetId: input.deviceId,
      })
      return { device: data as Device, tokenAsli: null }
    }
    const db = readLocalDb()
    const d = db.devices.find((x) => x.id === input.deviceId)
    if (!d) throw new Error('Perangkat tidak ditemukan')
    d.token_aktif = false
    d.status_online = false
    writeLocalDb(db)
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'cabut_token_perangkat',
      targetTabel: 'devices',
      targetId: d.id,
    })
    return { device: d, tokenAsli: null }
  }

  const { tokenAsli, tokenHash } = buatTokenPerangkatBaru('ksb_esp32')

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    if (input.deviceId) {
      const { data, error } = await admin
        .from('devices')
        .update({
          nama: input.nama.trim(),
          token_hash: tokenHash,
          token_aktif: true,
          token_dibuat_pada: sekarangIso,
          versi_firmware: input.versiFirmware?.trim() || null,
        })
        .eq('id', input.deviceId)
        .select('*')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Gagal memutar token')
      await catatAudit({
        pelakuUserId: adminUser.id,
        aksi: 'putar_token_perangkat',
        targetTabel: 'devices',
        targetId: input.deviceId,
        detail: { nama: input.nama },
      })
      return { device: data as Device, tokenAsli }
    }

    const { data, error } = await admin
      .from('devices')
      .insert({
        coop_id: input.coopId,
        nama: input.nama.trim(),
        jenis: 'esp32',
        token_hash: tokenHash,
        token_aktif: true,
        token_dibuat_pada: sekarangIso,
        status_online: false,
        versi_firmware: input.versiFirmware?.trim() || 'v1.0.0',
      })
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal mendaftarkan perangkat')
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'daftar_perangkat_baru',
      targetTabel: 'devices',
      targetId: data.id,
      detail: { coop_id: input.coopId, nama: input.nama },
    })
    return { device: data as Device, tokenAsli }
  }

  const db = readLocalDb()
  if (input.deviceId) {
    const d = db.devices.find((x) => x.id === input.deviceId)
    if (!d) throw new Error('Perangkat tidak ditemukan')
    d.nama = input.nama.trim()
    d.token_hash = tokenHash
    d.token_aktif = true
    d.token_dibuat_pada = sekarangIso
    if (input.versiFirmware !== undefined) {
      d.versi_firmware = input.versiFirmware?.trim() || null
    }
    writeLocalDb(db)
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'putar_token_perangkat',
      targetTabel: 'devices',
      targetId: d.id,
      detail: { nama: d.nama },
    })
    return { device: d, tokenAsli }
  }

  const baru: Device = {
    id: crypto.randomUUID(),
    coop_id: input.coopId,
    nama: input.nama.trim(),
    jenis: 'esp32',
    token_hash: tokenHash,
    token_aktif: true,
    token_dibuat_pada: sekarangIso,
    status_online: false,
    terakhir_kirim_pada: null,
    versi_firmware: input.versiFirmware?.trim() || 'v1.0.0',
    dibuat_pada: sekarangIso,
  }
  db.devices.push(baru)
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: adminUser.id,
    aksi: 'daftar_perangkat_baru',
    targetTabel: 'devices',
    targetId: baru.id,
    detail: { coop_id: input.coopId, nama: baru.nama },
  })
  return { device: baru, tokenAsli }
}

export async function adminSimpanAktuatorUnit(
  adminUser: UserProfile,
  input: {
    id?: string
    coopId: string
    deviceId?: string | null
    jenisAktuator: AktuatorJenis
    nomorUnit: number
    nama?: string | null
    durasiMaksMenit?: number | null
    aktif?: boolean
  }
): Promise<ActuatorState> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data, error } = await admin
      .from('actuator_states')
      .upsert(
        {
          id: input.id ?? crypto.randomUUID(),
          coop_id: input.coopId,
          device_id: input.deviceId ?? null,
          jenis_aktuator: input.jenisAktuator,
          nomor_unit: input.nomorUnit,
          nama: input.nama?.trim() || null,
          mode: input.jenisAktuator === 'pompa' ? 'manual' : 'otomatis',
          durasi_maks_menit: input.durasiMaksMenit ?? null,
          aktif: input.aktif ?? true,
          diperbarui_pada: sekarangIso,
        },
        { onConflict: 'coop_id,jenis_aktuator,nomor_unit' }
      )
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal menyimpan aktuator')
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'simpan_aktuator_unit',
      targetTabel: 'actuator_states',
      targetId: data.id,
      detail: {
        coop_id: input.coopId,
        jenis: input.jenisAktuator,
        unit: input.nomorUnit,
      },
    })
    return data as ActuatorState
  }

  const db = readLocalDb()
  const existing = db.actuator_states.find(
    (a) =>
      (input.id && a.id === input.id) ||
      (a.coop_id === input.coopId &&
        a.jenis_aktuator === input.jenisAktuator &&
        a.nomor_unit === input.nomorUnit)
  )
  if (existing) {
    existing.nama = input.nama?.trim() || null
    existing.durasi_maks_menit = input.durasiMaksMenit ?? null
    if (input.aktif !== undefined) existing.aktif = input.aktif
    existing.diperbarui_pada = sekarangIso
    writeLocalDb(db)
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'ubah_aktuator_unit',
      targetTabel: 'actuator_states',
      targetId: existing.id,
      detail: { jenis: existing.jenis_aktuator, unit: existing.nomor_unit },
    })
    return existing
  }

  const devId =
    input.deviceId ??
    db.devices.find((d) => d.coop_id === input.coopId)?.id ??
    null
  const baru: ActuatorState = {
    id: crypto.randomUUID(),
    coop_id: input.coopId,
    device_id: devId,
    jenis_aktuator: input.jenisAktuator,
    nomor_unit: input.nomorUnit,
    nama:
      input.nama?.trim() ||
      `${input.jenisAktuator.toUpperCase()} #${input.nomorUnit}`,
    menyala: false,
    mode: input.jenisAktuator === 'pompa' ? 'manual' : 'otomatis',
    menyala_sejak: null,
    durasi_maks_menit:
      input.durasiMaksMenit ?? (input.jenisAktuator === 'pompa' ? 15 : null),
    aktif: input.aktif ?? true,
    diperbarui_pada: sekarangIso,
  }
  db.actuator_states.push(baru)
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: adminUser.id,
    aksi: 'tambah_aktuator_unit',
    targetTabel: 'actuator_states',
    targetId: baru.id,
    detail: { coop_id: input.coopId, jenis: baru.jenis_aktuator, unit: baru.nomor_unit },
  })
  return baru
}

export async function adminSimpanThreshold(
  adminUser: UserProfile,
  input: {
    coopId: string
    parameter: ParameterPantau
    batasWaspada: number | null
    batasBahaya: number | null
    aksiAktuator: AktuatorJenis[]
    durasiWaspadaMenit: number
    durasiBahayaMenit: number
    histeresisMenit: number
    aktif: boolean
  }
): Promise<ThresholdRule> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data, error } = await admin
      .from('thresholds')
      .upsert(
        {
          coop_id: input.coopId,
          parameter: input.parameter,
          batas_waspada: input.batasWaspada,
          batas_bahaya: input.batasBahaya,
          aksi_aktuator: input.aksiAktuator,
          durasi_waspada_menit: input.durasiWaspadaMenit,
          durasi_bahaya_menit: input.durasiBahayaMenit,
          histeresis_menit: input.histeresisMenit,
          aktif: input.aktif,
          diperbarui_oleh: adminUser.id,
          diperbarui_pada: sekarangIso,
        },
        { onConflict: 'coop_id,parameter' }
      )
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal menyimpan ambang')
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'ubah_ambang_batas',
      targetTabel: 'thresholds',
      targetId: data.id,
      detail: {
        coop_id: input.coopId,
        parameter: input.parameter,
        waspada: input.batasWaspada,
        bahaya: input.batasBahaya,
      },
    })
    return data as ThresholdRule
  }

  const db = readLocalDb()
  let rule = db.thresholds.find(
    (t) => t.coop_id === input.coopId && t.parameter === input.parameter
  )
  if (!rule) {
    rule = {
      id: crypto.randomUUID(),
      coop_id: input.coopId,
      parameter: input.parameter,
      batas_waspada: input.batasWaspada,
      batas_bahaya: input.batasBahaya,
      aksi_aktuator: input.aksiAktuator,
      durasi_waspada_menit: input.durasiWaspadaMenit,
      durasi_bahaya_menit: input.durasiBahayaMenit,
      histeresis_menit: input.histeresisMenit,
      aktif: input.aktif,
      diperbarui_oleh: adminUser.id,
      diperbarui_pada: sekarangIso,
    }
    db.thresholds.push(rule)
  } else {
    rule.batas_waspada = input.batasWaspada
    rule.batas_bahaya = input.batasBahaya
    rule.aksi_aktuator = input.aksiAktuator
    rule.durasi_waspada_menit = input.durasiWaspadaMenit
    rule.durasi_bahaya_menit = input.durasiBahayaMenit
    rule.histeresis_menit = input.histeresisMenit
    rule.aktif = input.aktif
    rule.diperbarui_oleh = adminUser.id
    rule.diperbarui_pada = sekarangIso
  }
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: adminUser.id,
    aksi: 'ubah_ambang_batas',
    targetTabel: 'thresholds',
    targetId: rule.id,
    detail: {
      coop_id: input.coopId,
      parameter: input.parameter,
      waspada: input.batasWaspada,
      bahaya: input.batasBahaya,
    },
  })
  return rule
}

// Q17: Admin membuat akun dengan email + kata sandi sementara (wajib_ganti_password = true)
export async function adminBuatAtauUbahPengguna(
  adminUser: UserProfile,
  input: {
    userId?: string
    nama: string
    email: string
    passwordSementara?: string
    role: UserRole
    telegramChatId?: string | null
    terimaAlarmSemua?: boolean
    aktif?: boolean
  }
): Promise<UserProfile> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    if (input.userId) {
      const updateRow: Record<string, unknown> = {
        nama: input.nama.trim(),
        role: input.role,
        telegram_chat_id: input.telegramChatId?.trim() || null,
        terima_alarm_semua: input.terimaAlarmSemua ?? false,
        aktif: input.aktif ?? true,
      }
      if (input.passwordSementara && input.passwordSementara.length >= 6) {
        await admin.auth.admin.updateUserById(input.userId, {
          password: input.passwordSementara,
        })
        updateRow.wajib_ganti_password = true
      }
      const { data, error } = await admin
        .from('users')
        .update(updateRow)
        .eq('id', input.userId)
        .select('*')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Gagal memperbarui pengguna')
      await catatAudit({
        pelakuUserId: adminUser.id,
        aksi: 'ubah_pengguna',
        targetTabel: 'users',
        targetId: input.userId,
        detail: { role: input.role, aktif: input.aktif },
      })
      return data as UserProfile
    }

    if (!input.passwordSementara || input.passwordSementara.length < 6) {
      throw new Error('Kata sandi sementara minimal 6 karakter.')
    }
    const { data: authUser, error: authErr } =
      await admin.auth.admin.createUser({
        email: input.email.trim().toLowerCase(),
        password: input.passwordSementara,
        email_confirm: true,
      })
    if (authErr || !authUser.user) {
      throw new Error(authErr?.message ?? 'Gagal membuat akun Supabase Auth')
    }
    const kodeTautan = buatKodeTautanTelegram()
    const { data, error } = await admin
      .from('users')
      .insert({
        id: authUser.user.id,
        nama: input.nama.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role,
        telegram_chat_id: input.telegramChatId?.trim() || null,
        telegram_kode_tautan: kodeTautan,
        terima_alarm_semua: input.terimaAlarmSemua ?? false,
        wajib_ganti_password: true,
        aktif: true,
        dibuat_pada: sekarangIso,
      })
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal menyimpan profil pengguna')
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'buat_pengguna_baru',
      targetTabel: 'users',
      targetId: data.id,
      detail: { email: data.email, role: data.role },
    })
    return data as UserProfile
  }

  const db = readLocalDb()
  if (input.userId) {
    const u = db.users.find((x) => x.id === input.userId)
    if (!u) throw new Error('Pengguna tidak ditemukan')
    u.nama = input.nama.trim()
    u.role = input.role
    if (input.telegramChatId !== undefined) {
      u.telegram_chat_id = input.telegramChatId?.trim() || null
    }
    if (input.terimaAlarmSemua !== undefined) {
      u.terima_alarm_semua = input.terimaAlarmSemua
    }
    if (input.aktif !== undefined) {
      u.aktif = input.aktif
    }
    if (input.passwordSementara && input.passwordSementara.length >= 6) {
      u.password_hash = hashTokenSha256(input.passwordSementara)
      u.wajib_ganti_password = true
    }
    writeLocalDb(db)
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'ubah_pengguna',
      targetTabel: 'users',
      targetId: u.id,
      detail: { email: u.email, role: u.role, aktif: u.aktif },
    })
    return stripPassword(u)
  }

  const emailBersih = input.email.trim().toLowerCase()
  if (db.users.some((u) => u.email.toLowerCase() === emailBersih)) {
    throw new Error('Email sudah terdaftar.')
  }
  if (!input.passwordSementara || input.passwordSementara.length < 6) {
    throw new Error('Kata sandi sementara minimal 6 karakter.')
  }

  const baru: LocalUserWithPassword = {
    id: crypto.randomUUID(),
    nama: input.nama.trim(),
    email: emailBersih,
    role: input.role,
    telegram_chat_id: input.telegramChatId?.trim() || null,
    telegram_kode_tautan: buatKodeTautanTelegram(),
    terima_alarm_semua: input.terimaAlarmSemua ?? false,
    wajib_ganti_password: true,
    aktif: true,
    dibuat_pada: sekarangIso,
    password_hash: hashTokenSha256(input.passwordSementara),
  }
  db.users.push(baru)
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: adminUser.id,
    aksi: 'buat_pengguna_baru',
    targetTabel: 'users',
    targetId: baru.id,
    detail: { email: baru.email, role: baru.role },
  })
  return stripPassword(baru)
}

export async function adminAturAksesKandang(
  adminUser: UserProfile,
  input: {
    userId: string
    coopId: string
    peranDiKandang: PeranKandang | 'hapus'
    terimaAlarm: boolean
  }
): Promise<void> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    if (input.peranDiKandang === 'hapus') {
      await admin
        .from('coop_members')
        .delete()
        .eq('user_id', input.userId)
        .eq('coop_id', input.coopId)
    } else {
      await admin.from('coop_members').upsert(
        {
          user_id: input.userId,
          coop_id: input.coopId,
          peran_di_kandang: input.peranDiKandang,
          terima_alarm: input.terimaAlarm,
          dibuat_pada: sekarangIso,
        },
        { onConflict: 'user_id,coop_id' }
      )
    }
    await catatAudit({
      pelakuUserId: adminUser.id,
      aksi: 'atur_akses_kandang',
      targetTabel: 'coop_members',
      targetId: `${input.userId}:${input.coopId}`,
      detail: {
        peran: input.peranDiKandang,
        terima_alarm: input.terimaAlarm,
      },
    })
    return
  }

  const db = readLocalDb()
  const idx = db.coop_members.findIndex(
    (m) => m.user_id === input.userId && m.coop_id === input.coopId
  )
  if (input.peranDiKandang === 'hapus') {
    if (idx >= 0) db.coop_members.splice(idx, 1)
  } else if (idx >= 0) {
    db.coop_members[idx].peran_di_kandang = input.peranDiKandang
    db.coop_members[idx].terima_alarm = input.terimaAlarm
  } else {
    db.coop_members.push({
      user_id: input.userId,
      coop_id: input.coopId,
      peran_di_kandang: input.peranDiKandang,
      terima_alarm: input.terimaAlarm,
      dibuat_pada: sekarangIso,
    })
  }
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: adminUser.id,
    aksi: 'atur_akses_kandang',
    targetTabel: 'coop_members',
    targetId: `${input.userId}:${input.coopId}`,
    detail: {
      peran: input.peranDiKandang,
      terima_alarm: input.terimaAlarm,
    },
  })
}

export async function adminSimpanWorkshop(
  adminUser: UserProfile,
  input: {
    id?: string
    judul: string
    deskripsi?: string | null
    jadwalMulai?: string | null
    jadwalSelesai?: string | null
    lokasi?: string | null
    kuota?: number | null
    status: WorkshopStatus
  }
): Promise<Workshop> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    if (input.id) {
      const { data, error } = await admin
        .from('workshops')
        .update({
          judul: input.judul.trim(),
          deskripsi: input.deskripsi?.trim() || null,
          jadwal_mulai: input.jadwalMulai || null,
          jadwal_selesai: input.jadwalSelesai || null,
          lokasi: input.lokasi?.trim() || null,
          kuota: input.kuota ?? null,
          status: input.status,
          diperbarui_pada: sekarangIso,
        })
        .eq('id', input.id)
        .select('*')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Gagal ubah workshop')
      return data as Workshop
    }
    const { data, error } = await admin
      .from('workshops')
      .insert({
        judul: input.judul.trim(),
        deskripsi: input.deskripsi?.trim() || null,
        jadwal_mulai: input.jadwalMulai || null,
        jadwal_selesai: input.jadwalSelesai || null,
        lokasi: input.lokasi?.trim() || null,
        kuota: input.kuota ?? 15,
        status: input.status,
      })
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal buat workshop')
    return data as Workshop
  }

  const db = readLocalDb()
  if (input.id) {
    const w = db.workshops.find((x) => x.id === input.id)
    if (!w) throw new Error('Workshop tidak ditemukan')
    w.judul = input.judul.trim()
    w.deskripsi = input.deskripsi?.trim() || null
    w.jadwal_mulai = input.jadwalMulai || null
    w.jadwal_selesai = input.jadwalSelesai || null
    w.lokasi = input.lokasi?.trim() || null
    w.kuota = input.kuota ?? null
    w.status = input.status
    w.diperbarui_pada = sekarangIso
    writeLocalDb(db)
    return w
  }
  const baru: Workshop = {
    id: crypto.randomUUID(),
    judul: input.judul.trim(),
    deskripsi: input.deskripsi?.trim() || null,
    jadwal_mulai: input.jadwalMulai || null,
    jadwal_selesai: input.jadwalSelesai || null,
    lokasi: input.lokasi?.trim() || null,
    kuota: input.kuota ?? 15,
    status: input.status,
    dibuat_pada: sekarangIso,
    diperbarui_pada: sekarangIso,
  }
  db.workshops.unshift(baru)
  writeLocalDb(db)
  return baru
}

export async function adminUbahKehadiranPeserta(
  adminUser: UserProfile,
  registrationId: string,
  statusHadir: HadirStatus
): Promise<void> {
  if (!isUserAdmin(adminUser)) throw new Error('Khusus admin')
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    await admin
      .from('workshop_registrations')
      .update({ status_hadir: statusHadir })
      .eq('id', registrationId)
    return
  }
  const db = readLocalDb()
  const r = db.workshop_registrations.find((x) => x.id === registrationId)
  if (r) {
    r.status_hadir = statusHadir
    writeLocalDb(db)
  }
}

// Q16: Tautkan Telegram lewat kode /start atau buat kode baru
export async function pastikanKodeTautanTelegramUser(
  userId: string
): Promise<string> {
  const kodeBaru = buatKodeTautanTelegram()
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data: existing } = await admin
      .from('users')
      .select('telegram_kode_tautan')
      .eq('id', userId)
      .maybeSingle()
    if (existing?.telegram_kode_tautan) return existing.telegram_kode_tautan
    await admin
      .from('users')
      .update({ telegram_kode_tautan: kodeBaru })
      .eq('id', userId)
    return kodeBaru
  }
  const db = readLocalDb()
  const u = db.users.find((x) => x.id === userId)
  if (!u) throw new Error('Pengguna tidak ditemukan')
  if (!u.telegram_kode_tautan) {
    u.telegram_kode_tautan = kodeBaru
    writeLocalDb(db)
  }
  return u.telegram_kode_tautan
}

export async function tautkanTelegramDenganKode(
  kode: string,
  chatId: string
): Promise<UserProfile | null> {
  const kodeBersih = kode.trim().toUpperCase()
  if (!kodeBersih) return null

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) return null
    const { data: u } = await admin
      .from('users')
      .select('*')
      .eq('telegram_kode_tautan', kodeBersih)
      .maybeSingle()
    if (!u) return null
    const { data: updated } = await admin
      .from('users')
      .update({
        telegram_chat_id: chatId,
        telegram_kode_tautan: buatKodeTautanTelegram(),
      })
      .eq('id', u.id)
      .select('*')
      .single()
    await catatAudit({
      pelakuUserId: u.id,
      aksi: 'tautkan_telegram_bot',
      targetTabel: 'users',
      targetId: u.id,
      detail: { chat_id: chatId },
    })
    return (updated as UserProfile) ?? null
  }

  const db = readLocalDb()
  const u = db.users.find(
    (x) => x.telegram_kode_tautan?.toUpperCase() === kodeBersih
  )
  if (!u) return null
  u.telegram_chat_id = chatId
  u.telegram_kode_tautan = buatKodeTautanTelegram()
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: u.id,
    aksi: 'tautkan_telegram_bot',
    targetTabel: 'users',
    targetId: u.id,
    detail: { chat_id: chatId },
  })
  return stripPassword(u)
}

export type { ThresholdState, AktuatorMode }

