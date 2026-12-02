'use client'

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Calendar,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Gauge,
  Home,
  LogOut,
  Power,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react'
import {
  aksiKirimPerintahKontrol,
  aksiLogout,
  aksiSimpanProduksiHarian,
  aksiSimpanTelegramMandiri,
  aksiSimulasiKonfirmasiPerintah,
} from '@/app/actions'
import { CoopDashboardSnapshot, TitikGrafikSensor } from '@/lib/db'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import {
  ActuatorState,
  AuditLog,
  Coop,
  CoopMember,
  Device,
  ProductionLog,
  ReadingSummary,
  ThresholdRule,
  UserProfile,
  Workshop,
  WorkshopRegistration,
} from '@/lib/types'
import { formatAngka } from '@/lib/utils'
import {
  formatTanggalIndo,
  formatWaktuWita,
  geserTanggalYmd,
  tanggalLokalSekarang,
  waktuRelatifIndo,
} from '@/lib/waktu'
import { GrafikSensorHistoris } from './grafik-sensor'
import { KasubiMark } from './kasubi-mark'
import { PanelAdminKasubi } from './panel-admin'
import { PwaRegisterAndBanner } from './pwa-banner'

interface RingkasanPerbandinganKandang {
  coop: Coop
  suhuRata2: number | null
  totalTelur7Hari: number
  jumlahAlarm: number
  online: boolean
}

interface Props {
  user: UserProfile
  kodeTautanTelegram: string
  semuaKandang: Coop[]
  initialSnapshot: CoopDashboardSnapshot
  initialGrafik: {
    titik: TitikGrafikSensor[]
    thresholds: ThresholdRule[]
    alarmsPadaRentang: CoopDashboardSnapshot['alertsTerbaru']
  }
  initialLogsProduksi: ProductionLog[]
  initialSummariesHarian: ReadingSummary[]
  perbandinganKandang: RingkasanPerbandinganKandang[]
  adminData: {
    users: UserProfile[]
    coops: Coop[]
    coopMembers: CoopMember[]
    devices: Device[]
    actuators: ActuatorState[]
    thresholds: ThresholdRule[]
    workshops: Workshop[]
    workshopRegistrations: WorkshopRegistration[]
    auditLogs: AuditLog[]
  } | null
  supabaseAktif: boolean
}

function bersihkanNamaPengguna(nama: string): string {
  const bersih = nama
    .replace(/\([^)]*\)/g, '')
    .replace(/\s*[—–-]\s*.*$/, '')
    .trim()
  return bersih || nama.trim()
}

function ambilInisial(nama: string): string {
  const bersih = bersihkanNamaPengguna(nama)
  const kata = bersih
    .split(/\s+/)
    .map((k) => k.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean)
  if (kata.length === 0) return 'KS'
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase()
  return `${kata[0][0]}${kata[1][0]}`.toUpperCase()
}

function formatRingkasWita(iso: string, zonaWaktu: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const bagian = new Intl.DateTimeFormat('id-ID', {
    timeZone: zonaWaktu,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
  return bagian.replace(':', '.')
}

function labelAktuatorSingkat(act: ActuatorState): string {
  if (act.nama) return act.nama
  const base =
    act.jenis_aktuator === 'exhaust'
      ? 'Exhaust Fan'
      : act.jenis_aktuator === 'kipas'
        ? 'Kipas Sirkulasi'
        : act.jenis_aktuator === 'pompa'
          ? 'Pompa Minum'
          : 'Lampu'
  return `${base} #${act.nomor_unit}`
}

function formatStatusKandangLabel(status: string): string {
  if (status === 'prototipe') return 'Prototipe'
  if (status === 'pilot') return 'Pilot'
  if (status === 'aktif') return 'Aktif'
  if (status === 'nonaktif') return 'Nonaktif'
  return status
}

export function DashboardClient({
  user,
  kodeTautanTelegram,
  semuaKandang,
  initialSnapshot,
  initialGrafik,
  initialLogsProduksi,
  initialSummariesHarian,
  perbandinganKandang,
  adminData,
  supabaseAktif,
}: Props) {
  const router = useRouter()
  const [liveOverride, setLiveOverride] = useState<{
    coopId: string
    snapshot: CoopDashboardSnapshot
    grafik: {
      titik: TitikGrafikSensor[]
      thresholds: ThresholdRule[]
      alarmsPadaRentang: CoopDashboardSnapshot['alertsTerbaru']
    }
  } | null>(null)
  const snapshot =
    liveOverride?.coopId === initialSnapshot.coop.id
      ? liveOverride.snapshot
      : initialSnapshot
  const grafik =
    liveOverride?.coopId === initialSnapshot.coop.id
      ? liveOverride.grafik
      : initialGrafik
  const [rentangGrafik, setRentangGrafik] = useState<
    'hari_ini' | '7_hari' | '30_hari'
  >('hari_ini')

  const [tabAktif, setTabAktif] = useState<
    'monitoring' | 'kontrol' | 'produksi' | 'alarm' | 'evaluasi' | 'admin'
  >('monitoring')

  const [isPending, startTransition] = useTransition()
  const [sedangMuatUlang, setSedangMuatUlang] = useState(false)
  const [notifikasi, setNotifikasi] = useState<{
    tipe: 'sukses' | 'error'
    pesan: string
  } | null>(null)

  const [konfirmasiPompa, setKonfirmasiPompa] = useState<{
    actuator: ActuatorState
    perintah: 'nyala' | 'mati'
  } | null>(null)

  const hariIniLokal = tanggalLokalSekarang(snapshot.coop.zona_waktu)
  const [tglProduksi, setTglProduksi] = useState<string>(hariIniLokal)
  const [telurButir, setTelurButir] = useState<string>(
    String(snapshot.logHariIni?.telur_butir ?? 5)
  )
  const [pakanGram, setPakanGram] = useState<string>(
    String(snapshot.logHariIni?.pakan_gram ?? 720)
  )
  const [ayamSakit, setAyamSakit] = useState<string>(
    String(snapshot.logHariIni?.ayam_sakit_ekor ?? 0)
  )
  const [ayamMati, setAyamMati] = useState<string>(
    String(snapshot.logHariIni?.ayam_mati_ekor ?? 0)
  )
  const [telurRusak, setTelurRusak] = useState<string>(
    String(snapshot.logHariIni?.telur_rusak_butir ?? 0)
  )
  const [catatanProd, setCatatanProd] = useState<string>(
    snapshot.logHariIni?.catatan ?? ''
  )
  const [bukaOpsionalProd, setBukaOpsionalProd] = useState(false)

  const [chatIdInput, setChatIdInput] = useState(user.telegram_chat_id ?? '')

  const [evalDari, setEvalDari] = useState(
    snapshot.coop.tanggal_mulai_uji ?? geserTanggalYmd(hariIniLokal, -14)
  )
  const [evalSampai, setEvalSampai] = useState(hariIniLokal)

  function pilihTanggalProduksi(tanggalBaru: string) {
    setTglProduksi(tanggalBaru)
    const existing = initialLogsProduksi.find((l) => l.tanggal === tanggalBaru)
    if (existing) {
      setTelurButir(String(existing.telur_butir))
      setPakanGram(
        existing.pakan_gram !== null ? String(existing.pakan_gram) : ''
      )
      setAyamSakit(String(existing.ayam_sakit_ekor))
      setAyamMati(String(existing.ayam_mati_ekor))
      setTelurRusak(String(existing.telur_rusak_butir ?? 0))
      setCatatanProd(existing.catatan ?? '')
    } else {
      setTelurButir('0')
      setPakanGram('720')
      setAyamSakit('0')
      setAyamMati('0')
      setTelurRusak('0')
      setCatatanProd('')
    }
  }

  const muatUlangSnapshot = useCallback(
    async (rentangBaru?: 'hari_ini' | '7_hari' | '30_hari') => {
      setSedangMuatUlang(true)
      try {
        const r = rentangBaru ?? rentangGrafik
        const res = await fetch(
          `/api/dashboard/snapshot?coop_id=${snapshot.coop.id}&rentang=${r}`,
          { cache: 'no-store' }
        )
        const json = await res.json()
        if (json.ok) {
          setLiveOverride({
            coopId: snapshot.coop.id,
            snapshot: json.snapshot,
            grafik: json.grafik,
          })
        }
        router.refresh()
      } finally {
        setSedangMuatUlang(false)
      }
    },
    [snapshot.coop.id, rentangGrafik, router]
  )

  useEffect(() => {
    const interval = setInterval(() => {
      muatUlangSnapshot()
    }, 15000)

    const supabase = createSupabaseBrowserClient()
    if (!supabase) {
      return () => clearInterval(interval)
    }

    const channel = supabase
      .channel(`coop-live-${snapshot.coop.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sensor_readings',
          filter: `coop_id=eq.${snapshot.coop.id}`,
        },
        () => muatUlangSnapshot()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'actuator_states',
          filter: `coop_id=eq.${snapshot.coop.id}`,
        },
        () => muatUlangSnapshot()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'alerts',
          filter: `coop_id=eq.${snapshot.coop.id}`,
        },
        () => muatUlangSnapshot()
      )
      .subscribe()

    return () => {
      clearInterval(interval)
      supabase.removeChannel(channel)
    }
  }, [snapshot.coop.id, muatUlangSnapshot])

  const tampilkanGasMentah = user.role === 'admin' || user.role === 'viewer'

  const perintahMenunggu = useMemo(
    () =>
      snapshot.commandsTerbaru.filter(
        (c) => c.status_kirim === 'menunggu' || c.status_kirim === 'terkirim'
      ),
    [snapshot.commandsTerbaru]
  )

  const peringatanMenungguDurasi = useMemo(() => {
    const b = snapshot.bacaanTerakhir
    if (!b || snapshot.alertsAktif.length > 0) return null
    const thrSuhu = snapshot.thresholds.find((t) => t.parameter === 'suhu')
    if (
      thrSuhu?.batas_waspada !== null &&
      thrSuhu?.batas_waspada !== undefined &&
      b.suhu_c !== null &&
      Number(b.suhu_c) > Number(thrSuhu.batas_waspada)
    ) {
      return `Suhu saat ini ${formatAngka(b.suhu_c, 1)} °C melewati batas waspada (${formatAngka(thrSuhu.batas_waspada, 1)} °C), memantau durasi ${thrSuhu.durasi_waspada_menit} menit`
    }
    return null
  }, [snapshot.bacaanTerakhir, snapshot.thresholds, snapshot.alertsAktif])

  const batangTelur7Hari = useMemo(() => {
    const hasil: { tanggal: string; hari: string; telur: number }[] = []
    for (let i = 6; i >= 0; i--) {
      const tgl = geserTanggalYmd(hariIniLokal, -i)
      const log = initialLogsProduksi.find((l) => l.tanggal === tgl)
      const d = new Date(`${tgl}T04:00:00Z`)
      const namaHari = new Intl.DateTimeFormat('id-ID', {
        timeZone: snapshot.coop.zona_waktu,
        weekday: 'short',
      })
        .format(d)
        .replace('.', '')
      hasil.push({
        tanggal: tgl,
        hari: namaHari,
        telur: log?.telur_butir ?? 0,
      })
    }
    return hasil
  }, [hariIniLokal, initialLogsProduksi, snapshot.coop.zona_waktu])

  const maksTelur7Hari = useMemo(() => {
    return Math.max(1, ...batangTelur7Hari.map((b) => b.telur))
  }, [batangTelur7Hari])

  const logAktivitasTerpadu = useMemo(() => {
    interface BarisLogAktivitas {
      id: string
      waktu: string
      aktivitas: string
      sumber: string
      statusLabel: string
      statusNada: 'hijau' | 'kuning' | 'merah'
      nilai: string
    }
    const items: BarisLogAktivitas[] = []

    for (const c of snapshot.commandsTerbaru.slice(0, 5)) {
      const actNama =
        c.jenis_aktuator === 'exhaust'
          ? `Exhaust Fan #${c.nomor_unit}`
          : c.jenis_aktuator === 'kipas'
            ? `Kipas Sirkulasi #${c.nomor_unit}`
            : `Pompa Air Minum #${c.nomor_unit}`
      const aksiTxt =
        c.perintah === 'nyala'
          ? 'Nyala'
          : c.perintah === 'mati'
            ? 'Mati'
            : c.perintah === 'mode_otomatis'
              ? 'Mode auto'
              : 'Mode manual'
      const sumberTxt =
        c.sumber === 'otomatis'
          ? 'Otomatis server'
          : c.sumber === 'sinkronisasi'
            ? 'Sinkronisasi boot'
            : c.oleh_user_nama ?? 'Pengguna manual'
      const statusNada =
        c.status_kirim === 'dikonfirmasi'
          ? 'hijau'
          : c.status_kirim === 'gagal'
            ? 'merah'
            : 'kuning'
      items.push({
        id: `cmd-${c.id}`,
        waktu: c.dibuat_pada,
        aktivitas: `${actNama} · ${aksiTxt}${c.alasan ? ` (${c.alasan})` : ''}`,
        sumber: sumberTxt,
        statusLabel:
          c.status_kirim === 'dikonfirmasi'
            ? 'Dieksekusi'
            : c.status_kirim === 'gagal'
              ? 'Gagal'
              : 'Menunggu',
        statusNada,
        nilai: c.sumber === 'otomatis' ? 'Otomatis' : 'Dikonfirmasi',
      })
    }

    for (const al of snapshot.alertsTerbaru.slice(0, 4)) {
      const paramLabel =
        al.parameter === 'suhu'
          ? 'Suhu tinggi'
          : al.parameter === 'kelembaban'
            ? 'Kelembaban tinggi'
            : al.parameter === 'gas'
              ? 'Gas / amonia tinggi'
              : 'Perangkat offline'
      items.push({
        id: `al-${al.id}`,
        waktu: al.selesai_pada ?? al.dibuat_pada,
        aktivitas: al.selesai_pada
          ? `Alarm ${paramLabel.toLowerCase()} kembali aman`
          : `Alarm ${paramLabel.toLowerCase()} (${al.level === 'bahaya' ? 'Bahaya' : 'Waspada'})`,
        sumber: 'Bot Telegram',
        statusLabel: al.selesai_pada
          ? al.telegram_terkirim
            ? 'Terkirim'
            : 'Tercatat'
          : al.level === 'bahaya'
            ? 'Bahaya aktif'
            : 'Waspada aktif',
        statusNada: al.selesai_pada
          ? 'hijau'
          : al.level === 'bahaya'
            ? 'merah'
            : 'kuning',
        nilai:
          al.nilai_saat_kejadian !== null
            ? `${formatAngka(al.nilai_saat_kejadian, al.parameter === 'gas' ? 0 : 1)}${al.parameter === 'suhu' ? ' °C' : al.parameter === 'kelembaban' ? ' %' : ' MQ'}`
            : al.selesai_pada
              ? 'Aman'
              : 'Aktif',
      })
    }

    for (const p of initialLogsProduksi.slice(0, 3)) {
      items.push({
        id: `prod-${p.id}`,
        waktu: p.diperbarui_pada ?? p.dibuat_pada,
        aktivitas: 'Catatan produksi harian (telur & pakan)',
        sumber:
          snapshot.peranUser === 'pengelola'
            ? 'Pengelola kandang'
            : 'Petugas kandang',
        statusLabel: 'Tercatat',
        statusNada: 'hijau',
        nilai: `${p.telur_butir} btr · ${p.pakan_gram ?? 0} g`,
      })
    }

    return items
      .sort((a, b) => b.waktu.localeCompare(a.waktu))
      .slice(0, 5)
  }, [
    snapshot.commandsTerbaru,
    snapshot.alertsTerbaru,
    initialLogsProduksi,
    snapshot.peranUser,
  ])

  const ringkasanEvaluasi = useMemo(() => {
    const logs = initialLogsProduksi.filter(
      (l) => l.tanggal >= evalDari && l.tanggal <= evalSampai
    )
    const totalTelur = logs.reduce((s, l) => s + l.telur_butir, 0)
    const totalTelurRusak = logs.reduce(
      (s, l) => s + (l.telur_rusak_butir ?? 0),
      0
    )
    const totalPakanGram = logs.reduce((s, l) => s + (l.pakan_gram ?? 0), 0)
    const totalMati = logs.reduce((s, l) => s + l.ayam_mati_ekor, 0)
    const totalSakit = logs.reduce((s, l) => s + l.ayam_sakit_ekor, 0)
    const rataTelurHarian =
      logs.length > 0 ? Number((totalTelur / logs.length).toFixed(2)) : 0

    const ekorUji = snapshot.coop.jumlah_uji_ekor ?? 6
    const ekorKapasitas = snapshot.coop.kapasitas_ekor || 12
    const henDayUjiPct =
      ekorUji > 0 ? Number(((rataTelurHarian / ekorUji) * 100).toFixed(1)) : 0
    const henDayKapasitasPct =
      ekorKapasitas > 0
        ? Number(((rataTelurHarian / ekorKapasitas) * 100).toFixed(1))
        : 0
    const mortalitasPct =
      ekorUji > 0 ? Number(((totalMati / ekorUji) * 100).toFixed(1)) : 0

    const dariIso = `${evalDari}T00:00:00Z`
    const sampaiIso = `${evalSampai}T23:59:59Z`
    const sums = initialSummariesHarian.filter(
      (s) => s.periode_mulai >= dariIso && s.periode_mulai <= sampaiIso
    )
    const suhuRataVals = sums
      .map((s) => s.suhu_rata2)
      .filter((v): v is number => v !== null)
    const suhuMaksVals = sums
      .map((s) => s.suhu_maks)
      .filter((v): v is number => v !== null)

    const suhuRataPeriode =
      suhuRataVals.length > 0
        ? Number(
            (
              suhuRataVals.reduce((a, b) => a + Number(b), 0) /
              suhuRataVals.length
            ).toFixed(2)
          )
        : snapshot.bacaanTerakhir?.suhu_c ?? null
    const suhuPuncakPeriode =
      suhuMaksVals.length > 0
        ? Math.max(...suhuMaksVals.map(Number))
        : snapshot.bacaanTerakhir?.suhu_c ?? null

    const jumlahAlarmPeriode = snapshot.alertsTerbaru.filter(
      (a) => a.dibuat_pada >= dariIso && a.dibuat_pada <= sampaiIso
    ).length

    return {
      jumlahHariTercatat: logs.length,
      totalTelur,
      totalTelurRusak,
      rataTelurHarian,
      ekorUji,
      ekorKapasitas,
      henDayUjiPct,
      henDayKapasitasPct,
      totalPakanGram,
      totalSakit,
      totalMati,
      mortalitasPct,
      suhuRataPeriode,
      suhuPuncakPeriode,
      jumlahAlarmPeriode,
    }
  }, [
    initialLogsProduksi,
    initialSummariesHarian,
    evalDari,
    evalSampai,
    snapshot.coop.jumlah_uji_ekor,
    snapshot.coop.kapasitas_ekor,
    snapshot.bacaanTerakhir,
    snapshot.alertsTerbaru,
  ])

  function kirimPerintah(
    actuator: ActuatorState,
    perintah: 'nyala' | 'mati' | 'mode_otomatis' | 'mode_manual'
  ) {
    setNotifikasi(null)
    startTransition(async () => {
      const res = await aksiKirimPerintahKontrol({
        coopId: snapshot.coop.id,
        jenisAktuator: actuator.jenis_aktuator,
        nomorUnit: actuator.nomor_unit,
        perintah,
      })
      if (!res.ok) {
        setNotifikasi({
          tipe: 'error',
          pesan: res.error ?? 'Gagal mengirim perintah',
        })
        return
      }
      setNotifikasi({
        tipe: 'sukses',
        pesan: `Perintah ${perintah.replace('_', ' ')} dikirim ke ${actuator.nama ?? actuator.jenis_aktuator}. Menunggu konfirmasi perangkat.`,
      })
      await muatUlangSnapshot()
    })
  }

  const botUsername =
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'KasubiSmartCoopBot'

  const thrSuhu = snapshot.thresholds.find((t) => t.parameter === 'suhu')
  const thrLembab = snapshot.thresholds.find((t) => t.parameter === 'kelembaban')
  const thrGas = snapshot.thresholds.find((t) => t.parameter === 'gas')
  const suhuVal = snapshot.bacaanTerakhir?.suhu_c ?? null
  const lembabVal = snapshot.bacaanTerakhir?.kelembaban_pct ?? null
  const gasVal = snapshot.bacaanTerakhir?.gas_nilai ?? null
  const ekorUji = snapshot.coop.jumlah_uji_ekor ?? 6
  const telurHariIniVal = snapshot.logHariIni?.telur_butir ?? null
  const hdepHariIniPct =
    telurHariIniVal !== null && ekorUji > 0
      ? Number(((telurHariIniVal / ekorUji) * 100).toFixed(1))
      : null

  const suhuStatus = useMemo(() => {
    if (suhuVal === null)
      return { teks: 'Belum ada data', nada: 'netral' as const }
    const bahaya = Number(thrSuhu?.batas_bahaya ?? 33)
    const waspada = Number(thrSuhu?.batas_waspada ?? 31)
    if (suhuVal > bahaya)
      return {
        teks: `Bahaya > ${formatAngka(bahaya, 1)} °C`,
        nada: 'merah' as const,
      }
    if (suhuVal > waspada)
      return {
        teks: `Waspada > ${formatAngka(waspada, 1)} °C`,
        nada: 'kuning' as const,
      }
    return {
      teks: `Aman ≤ ${formatAngka(waspada, 1)} °C`,
      nada: 'hijau' as const,
    }
  }, [suhuVal, thrSuhu])

  const lembabStatus = useMemo(() => {
    if (lembabVal === null)
      return { teks: 'Belum ada data', nada: 'netral' as const }
    const waspada = Number(thrLembab?.batas_waspada ?? 80)
    if (lembabVal > waspada)
      return {
        teks: `Tinggi > ${formatAngka(waspada, 1)} %`,
        nada: 'kuning' as const,
      }
    return { teks: 'Ideal 60–75%', nada: 'hijau' as const }
  }, [lembabVal, thrLembab])

  const kualitasUdaraTeks =
    snapshot.kualitasUdaraLabel === 'BURUK'
      ? 'Buruk'
      : snapshot.kualitasUdaraLabel === 'WASPADA'
        ? 'Waspada'
        : snapshot.kualitasUdaraLabel === 'BAIK'
          ? 'Baik'
          : 'Belum ada data'

  const navItems = useMemo(() => {
    const items: {
      id: typeof tabAktif
      label: string
      icon: typeof Gauge
      badge?: number
      badgeTone?: 'kuning' | 'merah'
    }[] = [
      {
        id: 'monitoring',
        label: 'Monitoring & grafik',
        icon: BarChart3,
      },
    ]
    if (snapshot.bolehKontrol) {
      items.push({
        id: 'kontrol',
        label: 'Kontrol aktuator',
        icon: Power,
        badge: perintahMenunggu.length || undefined,
        badgeTone: 'kuning',
      })
    }
    items.push(
      {
        id: 'produksi',
        label: 'Produksi harian',
        icon: ClipboardList,
        badge:
          snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.length || undefined,
        badgeTone: 'kuning',
      },
      {
        id: 'alarm',
        label: 'Alarm & Telegram',
        icon: Bell,
        badge: snapshot.alertsAktif.length || undefined,
        badgeTone: 'merah',
      },
      {
        id: 'evaluasi',
        label: 'Laporan & CSV',
        icon: FileSpreadsheet,
      }
    )
    if (user.role === 'admin' && adminData) {
      items.push({
        id: 'admin',
        label: 'Admin & sistem',
        icon: SlidersHorizontal,
      })
    }
    return items
  }, [
    snapshot.bolehKontrol,
    snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.length,
    snapshot.alertsAktif.length,
    perintahMenunggu.length,
    user.role,
    adminData,
  ])

  const statusKata =
    snapshot.statusKeamanan === 'bahaya'
      ? 'Bahaya'
      : snapshot.statusKeamanan === 'waspada'
        ? 'Waspada'
        : 'Aman'

  const namaPenggunaRingkas = bersihkanNamaPengguna(user.nama)
  const peranPenggunaRingkas =
    user.role === 'admin'
      ? 'Admin Tim Kasubi'
      : snapshot.peranUser === 'pengelola'
        ? 'Pengelola kandang'
        : snapshot.peranUser === 'pencatat'
          ? 'Pencatat produksi'
          : 'Pemantau'

  const adaPeringatanUtama =
    !snapshot.perangkatOnline ||
    snapshot.alertsAktif.length > 0 ||
    Boolean(peringatanMenungguDurasi)

  return (
    <div className="min-h-screen bg-[#F6F7F6] text-[#14201C] flex flex-col">
      <PwaRegisterAndBanner />

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* =============================================================== */}
        {/* SIDEBAR DESKTOP (256px penuh dari atas ke bawah)                */}
        {/* =============================================================== */}
        <aside className="hidden lg:block lg:w-64 lg:shrink-0 bg-white border-r border-[#14201C]/[0.08]">
          <div className="sticky top-0 h-screen flex flex-col justify-between p-4">
            <div>
              {/* Brand */}
              <Link
                href="/dashboard"
                className="px-3 h-10 flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6F5C]/40"
              >
                <span className="w-7 h-7 rounded-lg bg-[#E6F2EE] text-[#1F6F5C] flex items-center justify-center shrink-0">
                  <KasubiMark className="w-4 h-4" />
                </span>
                <span className="font-medium text-base text-[#14201C]">
                  Kasubi
                </span>
                <span className="font-mono text-[11px] text-[#6F7C77]">
                  IoT
                </span>
              </Link>

              {/* Navigasi utama */}
              <div className="mt-6">
                <div className="px-3 mb-2 text-xs text-[#6F7C77]">Navigasi</div>
                <nav className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon
                    const aktif = tabAktif === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTabAktif(item.id)}
                        className={`w-full h-9 flex items-center justify-between gap-2 px-3 rounded-lg text-sm transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6F5C]/40 ${
                          aktif
                            ? 'bg-[#E6F2EE] text-[#1F6F5C] font-medium'
                            : 'text-[#515E59] hover:bg-[#F6F7F6] hover:text-[#14201C] font-normal'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="w-4 h-4 flex items-center justify-center shrink-0">
                            <Icon
                              className={`w-4 h-4 ${
                                aktif ? 'text-[#1F6F5C]' : 'text-[#6F7C77]'
                              }`}
                              strokeWidth={1.5}
                            />
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && (
                          <span
                            className={`font-mono text-xs tabular-nums shrink-0 ${
                              item.badgeTone === 'merah'
                                ? 'text-[#B91C1C]'
                                : 'text-[#A16207]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </nav>
              </div>

              {/* Tautan utilitas — ikon sejajar kolom dengan navigasi utama */}
              <div className="mt-6">
                <div className="px-3 mb-2 text-xs text-[#6F7C77]">Tautan</div>
                <div className="space-y-1">
                  <Link
                    href="/"
                    className="w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-sm text-[#515E59] hover:bg-[#F6F7F6] hover:text-[#14201C] transition-colors duration-150"
                  >
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      <ExternalLink
                        className="w-4 h-4 text-[#6F7C77]"
                        strokeWidth={1.5}
                      />
                    </span>
                    <span className="truncate">Halaman publik</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => muatUlangSnapshot()}
                    disabled={sedangMuatUlang}
                    className="w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-sm text-[#515E59] hover:bg-[#F6F7F6] hover:text-[#14201C] transition-colors duration-150 cursor-pointer"
                  >
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      <RefreshCw
                        className={`w-4 h-4 ${
                          sedangMuatUlang
                            ? 'animate-spin text-[#1F6F5C]'
                            : 'text-[#6F7C77]'
                        }`}
                        strokeWidth={1.5}
                      />
                    </span>
                    <span className="truncate">
                      {sedangMuatUlang ? 'Menyegarkan' : 'Segarkan data'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bagian bawah sidebar: indikator mode lokal (admin) + akun */}
            <div className="space-y-3">
              {!supabaseAktif && user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setTabAktif('admin')}
                  className="w-full rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.07] hover:border-[#1F6F5C]/30 p-3 text-left transition-colors duration-150 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#14201C]">
                      Database lokal
                    </span>
                    <span className="text-[#1F6F5C] inline-flex items-center gap-1">
                      Simulator
                      <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#6F7C77] mt-0.5 truncate">
                    .data/kasubi-local.json
                  </div>
                </button>
              )}

              <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#E6F2EE] text-[#1F6F5C] font-mono font-medium text-xs flex items-center justify-center shrink-0">
                    {ambilInisial(user.nama)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#14201C] truncate leading-tight">
                      {namaPenggunaRingkas}
                    </div>
                    <div className="text-xs text-[#6F7C77] truncate">
                      {peranPenggunaRingkas}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    startTransition(async () => {
                      await aksiLogout()
                      router.push('/login')
                    })
                  }
                  title="Keluar"
                  aria-label="Keluar"
                  className="p-1.5 rounded-lg text-[#6F7C77] hover:bg-white hover:text-[#B91C1C] transition-colors duration-150 shrink-0 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* =============================================================== */}
        {/* HEADER MOBILE (< lg)                                            */}
        {/* =============================================================== */}
        <header className="lg:hidden bg-white border-b border-[#14201C]/[0.08] sticky top-0 z-30">
          <div className="px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#E6F2EE] text-[#1F6F5C] flex items-center justify-center shrink-0">
                <KasubiMark className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-medium text-sm text-[#14201C] truncate leading-tight">
                  Kasubi IoT
                </div>
                <div className="text-xs text-[#6F7C77] truncate">
                  {namaPenggunaRingkas} · WITA
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => muatUlangSnapshot()}
                disabled={sedangMuatUlang}
                aria-label="Segarkan data"
                className="w-9 h-9 rounded-lg border border-[#14201C]/[0.10] bg-white text-[#515E59] flex items-center justify-center"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    sedangMuatUlang ? 'animate-spin text-[#1F6F5C]' : ''
                  }`}
                  strokeWidth={1.5}
                />
              </button>
              <Link
                href="/"
                aria-label="Halaman publik"
                className="w-9 h-9 rounded-lg border border-[#14201C]/[0.10] bg-white text-[#515E59] flex items-center justify-center"
              >
                <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <button
                type="button"
                onClick={() =>
                  startTransition(async () => {
                    await aksiLogout()
                    router.push('/login')
                  })
                }
                aria-label="Keluar"
                className="w-9 h-9 rounded-lg bg-[#F6F7F6] text-[#515E59] hover:text-[#B91C1C] flex items-center justify-center"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <div className="px-4 pb-3 flex overflow-x-auto gap-2 no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon
              const aktif = tabAktif === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTabAktif(item.id)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                    aktif
                      ? 'bg-[#1F6F5C] text-white'
                      : 'bg-[#F6F7F6] text-[#515E59]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        aktif ? 'text-white/90' : 'text-[#A16207]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </header>

        {/* =============================================================== */}
        {/* KONTEN UTAMA                                                    */}
        {/* =============================================================== */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5">
          {/* TOP BAR */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <h1 className="text-2xl sm:text-[28px] font-medium text-[#14201C] tracking-[-0.015em] leading-tight">
                {snapshot.coop.nama}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#515E59]">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    snapshot.statusKeamanan === 'bahaya'
                      ? 'text-[#B91C1C]'
                      : snapshot.statusKeamanan === 'waspada'
                        ? 'text-[#A16207]'
                        : 'text-[#1F6F5C]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      snapshot.statusKeamanan === 'bahaya'
                        ? 'bg-[#B91C1C]'
                        : snapshot.statusKeamanan === 'waspada'
                          ? 'bg-[#D97706]'
                          : 'bg-[#1F6F5C]'
                    }`}
                  />
                  {statusKata}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 ${
                    snapshot.perangkatOnline
                      ? 'text-[#515E59]'
                      : 'text-[#B91C1C]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      snapshot.perangkatOnline ? 'bg-[#1F6F5C]' : 'bg-[#B91C1C]'
                    }`}
                  />
                  ESP32 {snapshot.perangkatOnline ? 'online' : 'offline'} (
                  {waktuRelatifIndo(snapshot.terakhirKirimPada)})
                </span>

                <span className="font-mono tabular-nums text-[#6F7C77]">
                  {ekorUji}/{snapshot.coop.kapasitas_ekor} ekor
                </span>

                <span className="font-mono tabular-nums text-[#515E59]">
                  DS18B20 {formatAngka(snapshot.bacaanTerakhir?.suhu_tanah_c, 1)}{' '}
                  °C
                </span>

                <span className="font-mono text-[#6F7C77]">WITA</span>
              </div>
            </div>

            {/* Kontrol top bar */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {semuaKandang.length > 1 ? (
                <div className="relative flex items-center bg-white border border-[#14201C]/[0.10] rounded-lg h-9 px-3 text-sm text-[#14201C]">
                  <Home
                    className="w-4 h-4 text-[#6F7C77] shrink-0 mr-2"
                    strokeWidth={1.5}
                  />
                  <select
                    aria-label="Pilih kandang"
                    value={snapshot.coop.id}
                    onChange={(e) => {
                      router.push(`/dashboard?coop=${e.target.value}`)
                    }}
                    className="bg-transparent outline-none text-xs sm:text-sm font-medium text-[#14201C] cursor-pointer pr-1"
                  >
                    {semuaKandang.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nama}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2 bg-white border border-[#14201C]/[0.08] rounded-lg h-9 px-3 text-xs text-[#515E59]">
                  <Home
                    className="w-4 h-4 text-[#6F7C77]"
                    strokeWidth={1.5}
                  />
                  <span>{snapshot.coop.nama}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setTabAktif('alarm')}
                aria-label="Lihat notifikasi alarm"
                title="Alarm & Telegram"
                className="w-9 h-9 rounded-lg bg-white border border-[#14201C]/[0.10] hover:bg-[#EFF2F0] flex items-center justify-center relative transition-colors duration-150 cursor-pointer"
              >
                <Bell
                  className="w-4 h-4 text-[#14201C]"
                  strokeWidth={1.5}
                />
                {snapshot.alertsAktif.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-[#B91C1C] ring-2 ring-white absolute top-2 right-2" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setTabAktif(snapshot.bolehCatat ? 'produksi' : 'evaluasi')
                }
                className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium text-xs sm:text-sm h-9 px-4 rounded-lg transition-colors duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                {snapshot.bolehCatat ? 'Catat produksi' : 'Laporan & CSV'}
              </button>
            </div>
          </div>

          {/* Notifikasi hasil aksi */}
          {notifikasi && (
            <div
              className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 border ${
                notifikasi.tipe === 'sukses'
                  ? 'bg-[#E6F2EE] border-[#1F6F5C]/25 text-[#14201C]'
                  : 'bg-[#FCECE8] border-[#B91C1C]/25 text-[#B91C1C]'
              }`}
            >
              <span>{notifikasi.pesan}</span>
              <button
                type="button"
                onClick={() => setNotifikasi(null)}
                className="text-xs underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Strip status terpadu — ringkas agar kartu sensor langsung terlihat */}
          {adaPeringatanUtama && (
            <div
              role="alert"
              className={`rounded-xl border px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                !snapshot.perangkatOnline ||
                snapshot.statusKeamanan === 'bahaya'
                  ? 'bg-[#FCECE8] border-[#B91C1C]/25 text-[#14201C]'
                  : 'bg-[#FEF7E6] border-[#D97706]/30 text-[#14201C]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {!snapshot.perangkatOnline ? (
                  <WifiOff
                    className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5"
                    strokeWidth={1.5}
                  />
                ) : snapshot.statusKeamanan === 'bahaya' ? (
                  <ShieldAlert
                    className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5"
                    strokeWidth={1.5}
                  />
                ) : (
                  <AlertTriangle
                    className="w-4 h-4 text-[#A16207] shrink-0 mt-0.5"
                    strokeWidth={1.5}
                  />
                )}
                <div className="text-xs leading-relaxed space-y-0.5 min-w-0">
                  <div className="font-medium text-[#14201C]">
                    {!snapshot.perangkatOnline &&
                      `Perangkat offline sejak ${waktuRelatifIndo(snapshot.terakhirKirimPada)} (${formatWaktuWita(snapshot.terakhirKirimPada, snapshot.coop.zona_waktu)})`}
                    {!snapshot.perangkatOnline &&
                      snapshot.alertsAktif.length > 0 &&
                      ' · '}
                    {snapshot.alertsAktif.length > 0 &&
                      `${snapshot.alertsAktif.length} alarm ${statusKata.toLowerCase()} aktif`}
                    {snapshot.perangkatOnline &&
                      snapshot.alertsAktif.length === 0 &&
                      peringatanMenungguDurasi &&
                      'Pemantauan ambang batas berjalan'}
                  </div>
                  <div className="text-[#515E59]">
                    {!snapshot.perangkatOnline
                      ? 'Angka sensor di bawah adalah data terakhir sebelum terputus. Otomasi kipas darurat tetap berjalan lokal di ESP32.'
                      : peringatanMenungguDurasi ??
                        snapshot.alertsAktif[0]?.pesan.split('\n')[0]}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!snapshot.perangkatOnline && user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => setTabAktif('admin')}
                    className="h-8 px-3 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white font-medium text-xs transition-colors duration-150 cursor-pointer"
                  >
                    Kirim data simulator
                  </button>
                )}
                {snapshot.alertsAktif.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTabAktif('alarm')}
                    className="h-8 px-3 rounded-lg bg-white border border-[#14201C]/[0.10] hover:bg-[#F6F7F6] text-[#14201C] font-medium text-xs transition-colors duration-150 cursor-pointer"
                  >
                    Detail alarm
                  </button>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 1: MONITORING REAL-TIME & GRAFIK                            */}
          {/* =============================================================== */}
          {tabAktif === 'monitoring' && (
            <div className="space-y-5">
              {/* Ringkasan cepat khusus mobile — warna baris konektivitas mengikuti status online/offline */}
              <div
                className={`md:hidden rounded-xl px-4 py-3 border flex items-center justify-between gap-3 ${
                  snapshot.statusKeamanan === 'bahaya'
                    ? 'bg-white border-[#B91C1C]/30'
                    : snapshot.statusKeamanan === 'waspada'
                      ? 'bg-white border-[#D97706]/35'
                      : 'bg-white border-[#1F6F5C]/25'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#14201C]">
                    Kondisi kandang: {statusKata}
                  </div>
                  <div
                    className={`text-xs font-medium mt-0.5 truncate ${
                      snapshot.perangkatOnline
                        ? 'text-[#1F6F5C]'
                        : 'text-[#B91C1C]'
                    }`}
                  >
                    {snapshot.coop.nama} ·{' '}
                    {snapshot.perangkatOnline ? 'Online' : 'Offline'} (
                    {waktuRelatifIndo(snapshot.bacaanTerakhir?.dibaca_pada)})
                  </div>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#6F7C77] shrink-0">
                  DS {formatAngka(snapshot.bacaanTerakhir?.suhu_tanah_c, 1)}°
                </span>
              </div>

              {/* BARIS 1: 4 KARTU KPI SENSOR & PRODUKSI */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                {/* KPI 1: Suhu Udara */}
                <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[#515E59] leading-snug">
                      Suhu udara (DHT22)
                    </span>
                    {!snapshot.perangkatOnline && (
                      <span className="font-mono text-[11px] text-[#B91C1C] shrink-0 whitespace-nowrap">
                        Lama
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-2xl sm:text-[28px] font-medium tabular-nums text-[#14201C] leading-none">
                    {formatAngka(suhuVal, 1)} °C
                  </div>
                  <div
                    className={`flex items-center gap-1.5 text-xs font-mono tabular-nums ${
                      suhuStatus.nada === 'merah'
                        ? 'text-[#B91C1C]'
                        : suhuStatus.nada === 'kuning'
                          ? 'text-[#A16207]'
                          : suhuStatus.nada === 'hijau'
                            ? 'text-[#1F6F5C]'
                            : 'text-[#6F7C77]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        suhuStatus.nada === 'merah'
                          ? 'bg-[#B91C1C]'
                          : suhuStatus.nada === 'kuning'
                            ? 'bg-[#D97706]'
                            : suhuStatus.nada === 'hijau'
                              ? 'bg-[#1F6F5C]'
                              : 'bg-[#A3ADA9]'
                      }`}
                    />
                    <span>{suhuStatus.teks}</span>
                  </div>
                </div>

                {/* KPI 2: Kelembaban Udara */}
                <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[#515E59] leading-snug">
                      Kelembaban (DHT22)
                    </span>
                    {!snapshot.perangkatOnline && (
                      <span className="font-mono text-[11px] text-[#B91C1C] shrink-0 whitespace-nowrap">
                        Lama
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-2xl sm:text-[28px] font-medium tabular-nums text-[#14201C] leading-none">
                    {formatAngka(lembabVal, 1)} %
                  </div>
                  <div
                    className={`flex items-center gap-1.5 text-xs font-mono tabular-nums ${
                      lembabStatus.nada === 'kuning'
                        ? 'text-[#A16207]'
                        : lembabStatus.nada === 'hijau'
                          ? 'text-[#1F6F5C]'
                          : 'text-[#6F7C77]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        lembabStatus.nada === 'kuning'
                          ? 'bg-[#D97706]'
                          : lembabStatus.nada === 'hijau'
                            ? 'bg-[#1F6F5C]'
                            : 'bg-[#A3ADA9]'
                      }`}
                    />
                    <span>{lembabStatus.teks}</span>
                  </div>
                </div>

                {/* KPI 3: Kualitas Udara (hormati tampilkanGasMentah untuk peternak) */}
                <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[#515E59] leading-snug">
                      Kualitas udara
                      {tampilkanGasMentah ? ' / gas (MQ)' : ''}
                    </span>
                    {!snapshot.perangkatOnline && (
                      <span className="font-mono text-[11px] text-[#B91C1C] shrink-0 whitespace-nowrap">
                        Lama
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-2xl sm:text-[28px] font-medium leading-none ${
                      snapshot.kualitasUdaraLabel === 'BURUK'
                        ? 'text-[#B91C1C]'
                        : snapshot.kualitasUdaraLabel === 'WASPADA'
                          ? 'text-[#A16207]'
                          : 'text-[#14201C]'
                    }`}
                  >
                    {kualitasUdaraTeks}
                  </div>
                  <div
                    className={`flex items-center gap-1.5 text-xs ${
                      tampilkanGasMentah ? 'font-mono tabular-nums' : ''
                    } ${
                      snapshot.kualitasUdaraLabel === 'BURUK'
                        ? 'text-[#B91C1C]'
                        : snapshot.kualitasUdaraLabel === 'WASPADA'
                          ? 'text-[#A16207]'
                          : 'text-[#1F6F5C]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        snapshot.kualitasUdaraLabel === 'BURUK'
                          ? 'bg-[#B91C1C]'
                          : snapshot.kualitasUdaraLabel === 'WASPADA'
                            ? 'bg-[#D97706]'
                            : 'bg-[#1F6F5C]'
                      }`}
                    />
                    <span>
                      {tampilkanGasMentah && gasVal !== null
                        ? `Skor ${formatAngka(gasVal, 0)} (batas < ${formatAngka(thrGas?.batas_waspada ?? 350, 0)})`
                        : snapshot.kualitasUdaraLabel === 'BAIK'
                          ? 'Udara segar'
                          : 'Perlu ventilasi'}
                    </span>
                  </div>
                </div>

                {/* KPI 4: Telur Hari Ini */}
                <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[#515E59] leading-snug">
                      Telur hari ini ({ekorUji} ekor uji)
                    </span>
                  </div>
                  {telurHariIniVal !== null ? (
                    <div className="font-mono text-2xl sm:text-[28px] font-medium tabular-nums text-[#14201C] leading-none">
                      {telurHariIniVal} butir
                    </div>
                  ) : (
                    <div className="text-xl sm:text-2xl font-medium text-[#515E59] leading-none">
                      Belum diisi
                    </div>
                  )}
                  <div>
                    {hdepHariIniPct !== null ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#1F6F5C]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1F6F5C]" />
                        HDEP {formatAngka(hdepHariIniPct, 1)}%
                      </span>
                    ) : snapshot.bolehCatat ? (
                      <button
                        type="button"
                        onClick={() => setTabAktif('produksi')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6F5C] hover:text-[#18594A] transition-colors duration-150 cursor-pointer"
                      >
                        Isi catatan harian
                        <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    ) : (
                      <span className="text-xs text-[#6F7C77]">
                        Menunggu catatan petugas
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* BARIS 2: GRAFIK RIWAYAT SENSOR (3/4) + STATUS AKTUATOR (1/4) */}
              <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-stretch">
                <div className="xl:col-span-3">
                  <GrafikSensorHistoris
                    titik={grafik.titik}
                    thresholds={grafik.thresholds}
                    alarms={grafik.alarmsPadaRentang}
                    rentang={rentangGrafik}
                    onUbahRentang={(r) => {
                      setRentangGrafik(r)
                      muatUlangSnapshot(r)
                    }}
                    tampilkanGasMentah={tampilkanGasMentah}
                    zonaWaktu={snapshot.coop.zona_waktu}
                  />
                </div>

                {/* Kartu Status Aktuator (pengganti donut yang menyesatkan) */}
                <RingkasanStatusAktuator
                  actuators={snapshot.actuators}
                  perintahMenunggu={perintahMenunggu}
                  perangkatOnline={snapshot.perangkatOnline}
                  bolehKontrol={snapshot.bolehKontrol}
                  onBukaKontrol={() => setTabAktif('kontrol')}
                />
              </div>

              {/* BARIS 3: TELUR 7 HARI (1/4) + LOG AKTIVITAS TERPADU (3/4) */}
              <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-stretch">
                {/* Kartu Telur 7 Hari */}
                <div className="xl:col-span-1 bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-medium text-[#14201C]">
                      Telur 7 hari
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-[#6F7C77]">
                      Rata-rata{' '}
                      {formatAngka(
                        snapshot.ringkasanProduksi7Hari.rataTelurPerHari,
                        1
                      )}{' '}
                      btr
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-end pt-3">
                    <div className="h-44 border-b border-[#14201C]/[0.10] flex items-end justify-between gap-2 px-1 pb-0.5">
                      {batangTelur7Hari.map((b) => {
                        const tinggiPct =
                          b.telur === 0
                            ? 6
                            : Math.max(
                                14,
                                Math.round((b.telur / maksTelur7Hari) * 100)
                              )
                        const adalahPuncak =
                          b.telur > 0 && b.telur === maksTelur7Hari
                        return (
                          <div
                            key={b.tanggal}
                            title={`${formatTanggalIndo(b.tanggal, snapshot.coop.zona_waktu)}: ${b.telur} butir`}
                            className="flex-1 h-full flex flex-col justify-end items-center group"
                          >
                            <span className="font-mono text-[11px] tabular-nums text-[#515E59] mb-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                              {b.telur}
                            </span>
                            <div
                              style={{ height: `${tinggiPct}%` }}
                              className={`w-full max-w-[20px] rounded-t-md transition-colors duration-150 ${
                                adalahPuncak
                                  ? 'bg-[#1F6F5C]'
                                  : b.telur === 0
                                    ? 'bg-[#E5E9E7]'
                                    : 'bg-[#9CC4B5]'
                              }`}
                            />
                          </div>
                        )
                      })}
                    </div>
                    <div className="flex items-center justify-between gap-2 px-1 pt-2">
                      {batangTelur7Hari.map((b) => (
                        <span
                          key={b.tanggal}
                          className="flex-1 text-center font-mono text-[11px] text-[#6F7C77]"
                        >
                          {b.hari}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Kartu Log Aktivitas Kandang 5-Kolom */}
                <div className="xl:col-span-3 bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-medium text-[#14201C]">
                      Log aktivitas kandang
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTabAktif('evaluasi')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6F5C] hover:text-[#18594A] transition-colors duration-150 cursor-pointer"
                    >
                      Unduh CSV
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#14201C]/[0.08] text-[#6F7C77] text-xs">
                          <th className="py-2 pr-4 font-normal">Aktivitas</th>
                          <th className="py-2 pr-4 font-normal">Sumber</th>
                          <th className="py-2 pr-4 font-normal">Waktu (WITA)</th>
                          <th className="py-2 pr-4 font-normal">Status</th>
                          <th className="py-2 font-normal text-right">Nilai</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#14201C]/[0.06] text-xs sm:text-[13px]">
                        {logAktivitasTerpadu.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-8 text-center text-xs text-[#6F7C77]"
                            >
                              Belum ada aktivitas kandang tercatat
                            </td>
                          </tr>
                        ) : (
                          logAktivitasTerpadu.map((row) => (
                            <tr
                              key={row.id}
                              className="hover:bg-[#F6F7F6] transition-colors duration-150"
                            >
                              <td className="py-3 pr-4 font-medium text-[#14201C]">
                                {row.aktivitas}
                              </td>
                              <td className="py-3 pr-4 text-[#515E59] whitespace-nowrap">
                                {row.sumber}
                              </td>
                              <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[#6F7C77] whitespace-nowrap">
                                {formatRingkasWita(
                                  row.waktu,
                                  snapshot.coop.zona_waktu
                                )}
                              </td>
                              <td className="py-3 pr-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs ${
                                    row.statusNada === 'hijau'
                                      ? 'text-[#1F6F5C]'
                                      : row.statusNada === 'kuning'
                                        ? 'text-[#A16207]'
                                        : 'text-[#B91C1C]'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      row.statusNada === 'hijau'
                                        ? 'bg-[#1F6F5C]'
                                        : row.statusNada === 'kuning'
                                          ? 'bg-[#D97706]'
                                          : 'bg-[#B91C1C]'
                                    }`}
                                  />
                                  {row.statusLabel}
                                </span>
                              </td>
                              <td className="py-3 text-right font-mono text-xs tabular-nums text-[#14201C] whitespace-nowrap">
                                {row.nilai}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* BARIS 4: PERBANDINGAN ANTAR-KANDANG */}
              {perbandinganKandang.length > 1 && (
                <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
                  <div className="space-y-0.5">
                    <h3 className="text-base font-medium text-[#14201C]">
                      Perbandingan antar-kandang
                    </h3>
                    <p className="text-xs text-[#6F7C77]">
                      Produksi telur 7 hari terakhir, suhu terakhir, dan jumlah
                      alarm di kandang yang Anda kelola
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-[13px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#14201C]/[0.08] text-[#6F7C77] text-xs">
                          <th className="py-2 pr-4 font-normal">Kandang</th>
                          <th className="py-2 pr-4 font-normal">Tahap</th>
                          <th className="py-2 pr-4 font-normal">Koneksi</th>
                          <th className="py-2 pr-4 font-normal text-right">
                            Suhu terakhir
                          </th>
                          <th className="py-2 pr-4 font-normal text-right">
                            Telur 7 hari
                          </th>
                          <th className="py-2 font-normal text-right">
                            Alarm
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#14201C]/[0.06]">
                        {perbandinganKandang.map((item) => {
                          const sedangDipilih =
                            item.coop.id === snapshot.coop.id
                          return (
                            <tr
                              key={item.coop.id}
                              className={`transition-colors duration-150 ${
                                sedangDipilih
                                  ? 'bg-[#E6F2EE]/40'
                                  : 'hover:bg-[#F6F7F6]'
                              }`}
                            >
                              <td className="py-3 pr-4 font-medium text-[#14201C]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(
                                      `/dashboard?coop=${item.coop.id}`
                                    )
                                  }
                                  className="hover:underline text-left text-[#1F6F5C] cursor-pointer"
                                >
                                  {item.coop.nama}
                                </button>
                              </td>
                              <td className="py-3 pr-4 text-xs text-[#515E59]">
                                {formatStatusKandangLabel(item.coop.status)}
                              </td>
                              <td className="py-3 pr-4">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs ${
                                    item.online
                                      ? 'text-[#1F6F5C]'
                                      : 'text-[#B91C1C]'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      item.online
                                        ? 'bg-[#1F6F5C]'
                                        : 'bg-[#B91C1C]'
                                    }`}
                                  />
                                  {item.online ? 'Online' : 'Offline'}
                                </span>
                              </td>
                              <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#14201C]">
                                {formatAngka(item.suhuRata2, 1)} °C
                              </td>
                              <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#14201C]">
                                {item.totalTelur7Hari} butir
                              </td>
                              <td className="py-3 text-right font-mono tabular-nums text-[#14201C]">
                                {item.jumlahAlarm} kejadian
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: KONTROL MANUAL & MODE OTOMATIS                           */}
          {/* =============================================================== */}
          {tabAktif === 'kontrol' && snapshot.bolehKontrol && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h2 className="text-lg font-medium text-[#14201C]">
                      Kontrol aktuator — {snapshot.coop.nama}
                    </h2>
                    <p className="text-xs text-[#515E59] leading-relaxed">
                      Mode otomatis menyalakan kipas dan exhaust saat melewati
                      ambang bahaya. Mode manual menahan otomasi, sementara
                      alarm Telegram tetap aktif.
                    </p>
                  </div>

                  {perintahMenunggu.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        startTransition(async () => {
                          await aksiSimulasiKonfirmasiPerintah(
                            snapshot.coop.id,
                            perintahMenunggu.map((c) => c.id)
                          )
                          setNotifikasi({
                            tipe: 'sukses',
                            pesan:
                              'Konfirmasi perangkat berhasil disimulasikan dan status saklar diperbarui',
                          })
                          await muatUlangSnapshot()
                        })
                      }
                      disabled={isPending}
                      className="h-9 px-3 bg-[#FEF7E6] hover:bg-[#FDECC8] text-[#A16207] border border-[#D97706]/30 font-medium text-xs rounded-lg shrink-0 transition-colors duration-150 cursor-pointer"
                    >
                      Konfirmasi ESP32 ({perintahMenunggu.length} menunggu)
                    </button>
                  )}
                </div>

                {!snapshot.perangkatOnline && (
                  <div className="rounded-xl bg-[#FCECE8] border border-[#B91C1C]/25 px-4 py-3 text-xs font-medium text-[#B91C1C]">
                    Perangkat sedang offline. Seluruh tombol kontrol
                    dinonaktifkan sampai ESP32 kembali terhubung.
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {snapshot.actuators.map((act) => {
                    const pending = perintahMenunggu.find(
                      (c) =>
                        c.jenis_aktuator === act.jenis_aktuator &&
                        c.nomor_unit === act.nomor_unit
                    )
                    const adalahPompa = act.jenis_aktuator === 'pompa'

                    return (
                      <div
                        key={act.id}
                        className="rounded-xl border border-[#14201C]/[0.08] p-4 space-y-4 bg-[#F6F7F6]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="font-mono text-[11px] text-[#6F7C77]">
                              {act.jenis_aktuator} · Unit #{act.nomor_unit}
                            </div>
                            <h3 className="text-base font-medium text-[#14201C]">
                              {labelAktuatorSingkat(act)}
                            </h3>
                            {adalahPompa && (
                              <p className="text-xs text-[#515E59]">
                                Otomatis mati setelah{' '}
                                <span className="font-mono font-medium text-[#14201C]">
                                  {act.durasi_maks_menit ?? 15} menit
                                </span>{' '}
                                menyala
                              </p>
                            )}
                          </div>
                          <div className="text-right space-y-1 shrink-0">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md ${
                                act.menyala
                                  ? 'bg-[#E6F2EE] text-[#1F6F5C]'
                                  : 'bg-white border border-[#14201C]/[0.08] text-[#515E59]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  act.menyala ? 'bg-[#1F6F5C]' : 'bg-[#A3ADA9]'
                                }`}
                              />
                              {act.menyala ? 'Nyala' : 'Mati'}
                            </span>
                            <div className="font-mono text-[11px] text-[#6F7C77]">
                              Mode:{' '}
                              <span className="text-[#14201C]">
                                {act.mode === 'otomatis'
                                  ? 'Otomatis'
                                  : 'Manual'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {pending && (
                          <div className="rounded-lg bg-[#FEF7E6] border border-[#D97706]/30 px-3 py-2 text-xs text-[#A16207] flex items-center justify-between gap-2">
                            <span>
                              Mengirim perintah {pending.perintah.replace('_', ' ')}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                startTransition(async () => {
                                  await aksiSimulasiKonfirmasiPerintah(
                                    snapshot.coop.id,
                                    [pending.id]
                                  )
                                  await muatUlangSnapshot()
                                })
                              }
                              className="bg-[#A16207] text-white h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer"
                            >
                              Konfirmasi
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#14201C]/[0.08]">
                          <button
                            type="button"
                            disabled={!snapshot.perangkatOnline || isPending}
                            onClick={() => {
                              const targetPerintah = act.menyala
                                ? 'mati'
                                : 'nyala'
                              if (adalahPompa) {
                                setKonfirmasiPompa({
                                  actuator: act,
                                  perintah: targetPerintah,
                                })
                              } else {
                                kirimPerintah(act, targetPerintah)
                              }
                            }}
                            className={`h-9 px-4 rounded-lg text-xs font-medium transition-colors duration-150 disabled:opacity-40 cursor-pointer ${
                              act.menyala
                                ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                                : 'bg-[#1F6F5C] hover:bg-[#18594A] text-white'
                            }`}
                          >
                            {act.menyala ? 'Matikan' : 'Nyalakan'}
                          </button>

                          {!adalahPompa && (
                            <div className="inline-flex rounded-lg bg-white border border-[#14201C]/[0.10] p-1 text-xs">
                              <button
                                type="button"
                                disabled={!snapshot.perangkatOnline || isPending}
                                onClick={() =>
                                  kirimPerintah(act, 'mode_otomatis')
                                }
                                className={`h-7 px-3 rounded-md font-medium transition-colors duration-150 cursor-pointer ${
                                  act.mode === 'otomatis'
                                    ? 'bg-[#E6F2EE] text-[#1F6F5C]'
                                    : 'text-[#515E59]'
                                }`}
                              >
                                Otomatis
                              </button>
                              <button
                                type="button"
                                disabled={!snapshot.perangkatOnline || isPending}
                                onClick={() =>
                                  kirimPerintah(act, 'mode_manual')
                                }
                                className={`h-7 px-3 rounded-md font-medium transition-colors duration-150 cursor-pointer ${
                                  act.mode === 'manual'
                                    ? 'bg-[#FEF7E6] text-[#A16207]'
                                    : 'text-[#515E59]'
                                }`}
                              >
                                Manual
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Riwayat Perintah Kontrol */}
              <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
                <h3 className="text-base font-medium text-[#14201C]">
                  Riwayat perintah kontrol
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#14201C]/[0.08] text-[#6F7C77]">
                        <th className="py-2 pr-4 font-normal">Waktu (WITA)</th>
                        <th className="py-2 pr-4 font-normal">Aktuator</th>
                        <th className="py-2 pr-4 font-normal">Perintah</th>
                        <th className="py-2 pr-4 font-normal">Sumber</th>
                        <th className="py-2 pr-4 font-normal">Alasan</th>
                        <th className="py-2 font-normal text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14201C]/[0.06]">
                      {snapshot.commandsTerbaru.map((c) => (
                        <tr
                          key={c.id}
                          className="hover:bg-[#F6F7F6] transition-colors duration-150"
                        >
                          <td className="py-3 pr-4 font-mono tabular-nums text-[#6F7C77] whitespace-nowrap">
                            {formatWaktuWita(
                              c.dibuat_pada,
                              snapshot.coop.zona_waktu
                            )}
                          </td>
                          <td className="py-3 pr-4 font-medium text-[#14201C]">
                            {c.jenis_aktuator} #{c.nomor_unit}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[#1F6F5C]">
                            {c.perintah.replace('_', ' ')}
                          </td>
                          <td className="py-3 pr-4 text-[#14201C]">
                            <span className="capitalize">{c.sumber}</span>
                            {c.oleh_user_nama ? ` (${c.oleh_user_nama})` : ''}
                          </td>
                          <td className="py-3 pr-4 text-[#515E59]">
                            {c.alasan ?? '—'}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 ${
                                c.status_kirim === 'dikonfirmasi'
                                  ? 'text-[#1F6F5C]'
                                  : c.status_kirim === 'gagal'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#A16207]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  c.status_kirim === 'dikonfirmasi'
                                    ? 'bg-[#1F6F5C]'
                                    : c.status_kirim === 'gagal'
                                      ? 'bg-[#B91C1C]'
                                      : 'bg-[#D97706]'
                                }`}
                              />
                              {c.status_kirim === 'dikonfirmasi'
                                ? 'Dikonfirmasi'
                                : c.status_kirim}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Modal Konfirmasi Pompa Air Minum */}
          {konfirmasiPompa && (
            <div className="fixed inset-0 z-50 bg-[#14201C]/50 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-[#14201C]/[0.10] max-w-md w-full p-6 space-y-4 shadow-[0_16px_40px_rgba(20,32,28,0.16)]">
                <h3 className="text-base font-medium text-[#14201C]">
                  Konfirmasi saklar pompa air minum
                </h3>
                <p className="text-sm text-[#515E59] leading-relaxed">
                  Kirim perintah{' '}
                  <strong className="font-medium text-[#14201C]">
                    {konfirmasiPompa.perintah}
                  </strong>{' '}
                  ke{' '}
                  <strong className="font-medium text-[#14201C]">
                    {konfirmasiPompa.actuator.nama ?? 'Pompa Air Minum'}
                  </strong>
                  ?
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setKonfirmasiPompa(null)}
                    className="h-9 px-4 rounded-lg text-xs font-medium bg-[#F6F7F6] hover:bg-[#EFF2F0] text-[#515E59] transition-colors duration-150 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = konfirmasiPompa
                      setKonfirmasiPompa(null)
                      kirimPerintah(target.actuator, target.perintah)
                    }}
                    className="h-9 px-4 rounded-lg text-xs font-medium bg-[#1F6F5C] hover:bg-[#18594A] text-white transition-colors duration-150 cursor-pointer"
                  >
                    Ya, kirim perintah
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: PENCATATAN PRODUKSI HARIAN                               */}
          {/* =============================================================== */}
          {tabAktif === 'produksi' && (
            <div className="space-y-5">
              {snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.length > 0 && (
                <div className="rounded-2xl bg-[#FEF7E6] border border-[#D97706]/30 p-4 space-y-3">
                  <div className="text-xs font-medium text-[#A16207] flex items-center gap-2">
                    <Calendar
                      className="w-4 h-4 text-[#A16207]"
                      strokeWidth={1.5}
                    />
                    <span>
                      {snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.length}{' '}
                      tanggal belum memiliki catatan produksi
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.map(
                      (tgl) => (
                        <button
                          key={tgl}
                          type="button"
                          onClick={() => pilihTanggalProduksi(tgl)}
                          className={`h-8 px-3 rounded-lg text-xs font-mono tabular-nums border transition-colors duration-150 cursor-pointer ${
                            tglProduksi === tgl
                              ? 'bg-[#A16207] text-white border-[#A16207]'
                              : 'bg-white text-[#A16207] border-[#D97706]/30 hover:bg-[#FFFBF0]'
                          }`}
                        >
                          {formatTanggalIndo(tgl, snapshot.coop.zona_waktu)}
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {snapshot.bolehCatat ? (
                  <div className="lg:col-span-2 bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-5">
                    <div className="space-y-0.5">
                      <h2 className="text-lg font-medium text-[#14201C]">
                        Catat produksi harian — {snapshot.coop.nama}
                      </h2>
                      <p className="text-xs text-[#515E59] leading-relaxed">
                        Satu baris per tanggal. Membuka tanggal yang sudah
                        terisi akan memperbarui catatan sebelumnya (hingga 7
                        hari ke belakang untuk pengelola dan pencatat).
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#14201C] mb-1.5">
                        Tanggal catatan (WITA)
                      </label>
                      <input
                        type="date"
                        max={hariIniLokal}
                        min={
                          user.role === 'admin'
                            ? undefined
                            : geserTanggalYmd(hariIniLokal, -7)
                        }
                        value={tglProduksi}
                        onChange={(e) => pilihTanggalProduksi(e.target.value)}
                        className="h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-2">
                        <label className="block text-xs font-medium text-[#14201C]">
                          Telur terkumpul (butir)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={telurButir}
                            onChange={(e) => setTelurButir(e.target.value)}
                            className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-white px-3 font-mono text-lg font-medium tabular-nums text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setTelurButir('0')}
                            className="h-10 px-3 rounded-lg bg-white border border-[#14201C]/[0.10] font-mono text-xs text-[#515E59] hover:text-[#14201C] cursor-pointer"
                          >
                            0
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTelurButir(
                                String((Number(telurButir) || 0) + 1)
                              )
                            }
                            className="h-10 px-3 rounded-lg bg-[#E6F2EE] text-[#1F6F5C] font-mono text-xs font-medium cursor-pointer"
                          >
                            +1
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-2">
                        <label className="block text-xs font-medium text-[#14201C]">
                          Pakan diberikan (gram)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={50}
                            value={pakanGram}
                            onChange={(e) => setPakanGram(e.target.value)}
                            className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-white px-3 font-mono text-lg font-medium tabular-nums text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setPakanGram('0')}
                            className="h-10 px-3 rounded-lg bg-white border border-[#14201C]/[0.10] font-mono text-xs text-[#515E59] hover:text-[#14201C] cursor-pointer"
                          >
                            0
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-2">
                        <label className="block text-xs font-medium text-[#14201C]">
                          Ayam terlihat sakit (ekor)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={ayamSakit}
                            onChange={(e) => setAyamSakit(e.target.value)}
                            className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-white px-3 font-mono text-lg font-medium tabular-nums text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setAyamSakit('0')}
                            className="h-10 px-3 rounded-lg bg-white border border-[#14201C]/[0.10] text-xs text-[#515E59] whitespace-nowrap cursor-pointer"
                          >
                            0 sehat
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-2">
                        <label className="block text-xs font-medium text-[#14201C]">
                          Ayam mati (ekor)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={ayamMati}
                            onChange={(e) => setAyamMati(e.target.value)}
                            className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-white px-3 font-mono text-lg font-medium tabular-nums text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setAyamMati('0')}
                            className="h-10 px-3 rounded-lg bg-white border border-[#14201C]/[0.10] text-xs text-[#515E59] whitespace-nowrap cursor-pointer"
                          >
                            0 aman
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#14201C] mb-1.5">
                        Catatan tambahan
                      </label>
                      <input
                        type="text"
                        placeholder="Ganti sekam, pemberian vitamin, atau kendala listrik"
                        value={catatanProd}
                        onChange={(e) => setCatatanProd(e.target.value)}
                        className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] placeholder:text-[#6F7C77]"
                      />
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setBukaOpsionalProd(!bukaOpsionalProd)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F6F5C] hover:text-[#18594A] cursor-pointer"
                      >
                        {bukaOpsionalProd ? (
                          <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.5} />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.5} />
                        )}
                        {bukaOpsionalProd
                          ? 'Sembunyikan kolom telur retak / rusak'
                          : 'Tambah catatan telur retak / rusak'}
                      </button>
                      {bukaOpsionalProd && (
                        <div className="mt-3 w-48">
                          <label className="block text-xs text-[#515E59] mb-1">
                            Telur retak / rusak (butir)
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={telurRusak}
                            onChange={(e) => setTelurRusak(e.target.value)}
                            className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                          />
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          setNotifikasi(null)
                          const res = await aksiSimpanProduksiHarian({
                            coopId: snapshot.coop.id,
                            tanggal: tglProduksi,
                            telurButir: Math.max(0, Number(telurButir) || 0),
                            telurRusakButir: Math.max(
                              0,
                              Number(telurRusak) || 0
                            ),
                            pakanGram:
                              pakanGram.trim() === ''
                                ? null
                                : Math.max(0, Number(pakanGram) || 0),
                            ayamSakitEkor: Math.max(0, Number(ayamSakit) || 0),
                            ayamMatiEkor: Math.max(0, Number(ayamMati) || 0),
                            catatan: catatanProd,
                          })
                          if (!res.ok) {
                            setNotifikasi({
                              tipe: 'error',
                              pesan: res.error ?? 'Gagal menyimpan catatan',
                            })
                            return
                          }
                          setNotifikasi({
                            tipe: 'sukses',
                            pesan: `Catatan produksi tanggal ${tglProduksi} tersimpan`,
                          })
                          await muatUlangSnapshot()
                        })
                      }
                      className="w-full sm:w-auto h-10 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-5 rounded-lg text-sm transition-colors duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      Simpan catatan produksi
                    </button>
                  </div>
                ) : (
                  <div className="lg:col-span-2 bg-white rounded-2xl border border-[#14201C]/[0.08] p-6 text-sm text-[#515E59]">
                    Anda masuk sebagai{' '}
                    <strong className="font-medium text-[#14201C]">
                      Pemantau
                    </strong>
                    , sehingga hanya dapat melihat riwayat produksi tanpa
                    mengubah catatan.
                  </div>
                )}

                <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-4">
                  <h3 className="text-base font-medium text-[#14201C]">
                    Ringkasan minggu berjalan
                  </h3>
                  <div className="space-y-3">
                    <div className="rounded-xl bg-[#E6F2EE]/70 border border-[#1F6F5C]/[0.14] p-4">
                      <div className="text-xs text-[#1F6F5C]">
                        Total telur 7 hari terakhir
                      </div>
                      <div className="font-mono text-2xl font-medium tabular-nums text-[#14201C] mt-1">
                        {snapshot.ringkasanProduksi7Hari.totalTelur7Hari}{' '}
                        <span className="font-sans text-xs font-normal text-[#515E59]">
                          butir
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4">
                      <div className="text-xs text-[#515E59]">
                        Rata-rata per hari (7 hari)
                      </div>
                      <div className="font-mono text-2xl font-medium tabular-nums text-[#14201C] mt-1">
                        {formatAngka(
                          snapshot.ringkasanProduksi7Hari.rataTelurPerHari,
                          1
                        )}{' '}
                        <span className="font-sans text-xs font-normal text-[#515E59]">
                          butir/hari
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6F7C77] mt-1">
                        Acuan uji: {ekorUji} ekor ayam petelur
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4">
                      <div className="text-xs text-[#515E59]">
                        Kematian sejak{' '}
                        {snapshot.coop.tanggal_mulai_uji ?? 'awal uji'}
                      </div>
                      <div className="font-mono text-2xl font-medium tabular-nums text-[#14201C] mt-1">
                        {snapshot.ringkasanProduksi7Hari.totalKematianUji}{' '}
                        <span className="font-sans text-xs font-normal text-[#515E59]">
                          ekor
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
                <h3 className="text-base font-medium text-[#14201C]">
                  Riwayat catatan produksi
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-[13px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#14201C]/[0.08] text-[#6F7C77] text-xs">
                        <th className="py-2 pr-4 font-normal">Tanggal</th>
                        <th className="py-2 pr-4 font-normal text-right">
                          Telur
                        </th>
                        <th className="py-2 pr-4 font-normal text-right">
                          Rusak
                        </th>
                        <th className="py-2 pr-4 font-normal text-right">
                          Pakan (g)
                        </th>
                        <th className="py-2 pr-4 font-normal text-right">
                          Sakit
                        </th>
                        <th className="py-2 pr-4 font-normal text-right">
                          Mati
                        </th>
                        <th className="py-2 pr-4 font-normal">Catatan</th>
                        <th className="py-2 font-normal text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14201C]/[0.06]">
                      {initialLogsProduksi.map((l) => (
                        <tr
                          key={l.id}
                          className="hover:bg-[#F6F7F6] transition-colors duration-150"
                        >
                          <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[#14201C] whitespace-nowrap">
                            {formatTanggalIndo(
                              l.tanggal,
                              snapshot.coop.zona_waktu
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums font-medium text-[#1F6F5C]">
                            {l.telur_butir}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#6F7C77]">
                            {l.telur_rusak_butir ?? 0}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#14201C]">
                            {l.pakan_gram ?? '—'}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#14201C]">
                            {l.ayam_sakit_ekor}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#14201C]">
                            {l.ayam_mati_ekor}
                          </td>
                          <td className="py-3 pr-4 text-[#515E59]">
                            {l.catatan ?? '—'}
                          </td>
                          <td className="py-3 text-right">
                            {snapshot.bolehCatat && (
                              <button
                                type="button"
                                onClick={() => {
                                  pilihTanggalProduksi(l.tanggal)
                                  window.scrollTo({
                                    top: 0,
                                    behavior: 'smooth',
                                  })
                                }}
                                className="text-xs font-medium text-[#1F6F5C] hover:underline cursor-pointer"
                              >
                                Ubah
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: ALARM & PENAUTAN TELEGRAM                                */}
          {/* =============================================================== */}
          {tabAktif === 'alarm' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-5">
                <div className="space-y-1">
                  <h2 className="text-lg font-medium text-[#14201C]">
                    Notifikasi alarm Telegram
                  </h2>
                  <p className="text-xs text-[#515E59] leading-relaxed">
                    Alarm kondisi waspada, bahaya, perangkat offline lebih dari
                    15 menit, dan kabar kembali aman dikirim melalui Bot
                    Telegram dengan jeda anti-spam 30 menit.
                  </p>
                </div>

                {chatIdInput && (
                  <div className="rounded-xl bg-[#E6F2EE]/70 border border-[#1F6F5C]/[0.14] px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#1F6F5C]" />
                      <span className="font-medium text-[#14201C]">
                        Telegram terhubung
                      </span>
                      <span className="font-mono text-[#1F6F5C]">
                        Chat ID {chatIdInput}
                      </span>
                    </div>
                    <span className="font-mono text-[#515E59]">
                      /start {kodeTautanTelegram}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-3 text-xs">
                    <div className="font-medium text-[#14201C] text-sm">
                      Tautkan otomatis lewat Bot
                    </div>
                    <p className="text-[#515E59] leading-relaxed">
                      Buka tautan berikut dari ponsel yang terpasang Telegram,
                      lalu tekan Start di ruang chat bot.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={`https://t.me/${botUsername}?start=${kodeTautanTelegram}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium h-9 px-3 rounded-lg text-xs transition-colors duration-150"
                      >
                        <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Buka @{botUsername}
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch('/api/telegram/webhook', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              message: {
                                text: `/start ${kodeTautanTelegram}`,
                                chat: { id: 88990011 },
                              },
                            }),
                          })
                          const json = await res.json()
                          if (json.ok) {
                            setChatIdInput(String(json.chat_id))
                            setNotifikasi({
                              tipe: 'sukses',
                              pesan: `Simulasi webhook /start berhasil. Chat ID ${json.chat_id} tersimpan untuk ${namaPenggunaRingkas}.`,
                            })
                            router.refresh()
                          }
                        }}
                        className="h-9 px-3 rounded-lg border border-[#14201C]/[0.10] bg-white hover:bg-[#EFF2F0] font-medium text-[#14201C] transition-colors duration-150 cursor-pointer"
                      >
                        Simulasikan /start
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-3 text-xs">
                    <div className="font-medium text-[#14201C] text-sm">
                      Atur Chat ID secara manual
                    </div>
                    <p className="text-[#515E59] leading-relaxed">
                      Masukkan angka Chat ID Telegram secara langsung jika
                      didampingi admin saat pendaftaran.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="100200301"
                        value={chatIdInput}
                        onChange={(e) => setChatIdInput(e.target.value)}
                        className="flex-1 h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-3 font-mono text-sm tabular-nums text-[#14201C]"
                      />
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res =
                              await aksiSimpanTelegramMandiri(chatIdInput)
                            if (res.ok) {
                              setNotifikasi({
                                tipe: 'sukses',
                                pesan: 'Chat ID Telegram tersimpan',
                              })
                              router.refresh()
                            }
                          })
                        }
                        className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium h-9 px-4 rounded-lg transition-colors duration-150 cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
                <h3 className="text-base font-medium text-[#14201C]">
                  Riwayat kejadian alarm — {snapshot.coop.nama}
                </h3>
                {snapshot.alertsTerbaru.length === 0 ? (
                  <p className="text-sm text-[#6F7C77]">
                    Belum ada kejadian alarm tercatat untuk kandang ini
                  </p>
                ) : (
                  <div className="space-y-3">
                    {snapshot.alertsTerbaru.map((al) => (
                      <div
                        key={al.id}
                        className={`rounded-xl border p-4 space-y-2.5 ${
                          al.selesai_pada === null
                            ? al.level === 'bahaya'
                              ? 'bg-[#FCECE8]/60 border-[#B91C1C]/25'
                              : 'bg-[#FEF7E6]/70 border-[#D97706]/30'
                            : 'bg-[#F6F7F6] border-[#14201C]/[0.07]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${
                                al.level === 'bahaya'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#A16207]'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  al.level === 'bahaya'
                                    ? 'bg-[#B91C1C]'
                                    : 'bg-[#D97706]'
                                }`}
                              />
                              {al.level === 'bahaya' ? 'Bahaya' : 'Waspada'}
                            </span>
                            <span className="text-[#6F7C77]">·</span>
                            <span className="font-medium text-[#14201C] capitalize">
                              {al.parameter.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-[#6F7C77]">
                            Mulai{' '}
                            <span className="text-[#14201C]">
                              {formatWaktuWita(
                                al.dibuat_pada,
                                snapshot.coop.zona_waktu
                              )}
                            </span>{' '}
                            ·{' '}
                            {al.selesai_pada ? (
                              <span className="text-[#1F6F5C]">
                                Selesai{' '}
                                {formatWaktuWita(
                                  al.selesai_pada,
                                  snapshot.coop.zona_waktu
                                )}
                              </span>
                            ) : (
                              <span className="text-[#B91C1C] font-medium">
                                Masih berlangsung
                              </span>
                            )}
                          </div>
                        </div>
                        <pre className="whitespace-pre-wrap font-mono text-xs bg-white p-3 rounded-lg border border-[#14201C]/[0.08] text-[#14201C]">
                          {al.pesan}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 5: EKSPOR DATA & LAPORAN EVALUASI                           */}
          {/* =============================================================== */}
          {tabAktif === 'evaluasi' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h2 className="text-lg font-medium text-[#14201C]">
                      Ekspor CSV &amp; laporan evaluasi — {snapshot.coop.nama}
                    </h2>
                    <p className="text-xs text-[#515E59] leading-relaxed">
                      Unduh berkas CSV UTF-8 berheader Bahasa Indonesia dan
                      satuan, siap dibuka di Excel atau Google Sheets.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div>
                      <label className="block text-[11px] text-[#6F7C77] mb-1">
                        Dari tanggal
                      </label>
                      <input
                        type="date"
                        value={evalDari}
                        onChange={(e) => setEvalDari(e.target.value)}
                        className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono tabular-nums text-[#14201C]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6F7C77] mb-1">
                        Sampai tanggal
                      </label>
                      <input
                        type="date"
                        value={evalSampai}
                        onChange={(e) => setEvalSampai(e.target.value)}
                        className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono tabular-nums text-[#14201C]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        jenis: 'ringkasan-harian',
                        judul: 'Ringkasan bacaan harian',
                        ket: 'suhu_rata2_c, suhu_maks_c, kelembaban_rata2_pct, gas_mq_rata2',
                      },
                      {
                        jenis: 'produksi',
                        judul: 'Catatan produksi harian',
                        ket: 'telur_butir, pakan_gram, ayam_sakit_ekor, ayam_mati_ekor',
                      },
                      {
                        jenis: 'alarm',
                        judul: 'Daftar kejadian alarm',
                        ket: 'parameter, level, nilai_saat_kejadian, durasi_menit',
                      },
                      {
                        jenis: 'perintah-kontrol',
                        judul: 'Riwayat perintah kontrol',
                        ket: 'jenis_aktuator, perintah, sumber, pelaku, alasan',
                      },
                      {
                        jenis: 'bacaan-mentah',
                        judul: 'Cadangan penuh bacaan mentah',
                        ket: 'Seluruh baris bacaan sensor untuk arsip evaluasi',
                      },
                    ] as const
                  ).map((item) => (
                    <a
                      key={item.jenis}
                      href={`/api/export/${item.jenis}?coop_id=${snapshot.coop.id}&dari=${evalDari}&sampai=${evalSampai}`}
                      className="rounded-xl border border-[#14201C]/[0.08] hover:border-[#1F6F5C]/40 bg-[#F6F7F6] hover:bg-[#E6F2EE]/40 p-4 flex items-start justify-between gap-3 transition-colors duration-150 group"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="font-medium text-sm text-[#14201C] group-hover:text-[#1F6F5C]">
                          {item.judul}
                        </div>
                        <div className="text-[11px] text-[#6F7C77] font-mono break-words">
                          {item.ket}
                        </div>
                      </div>
                      <Download
                        className="w-4 h-4 text-[#6F7C77] group-hover:text-[#1F6F5C] shrink-0 mt-0.5"
                        strokeWidth={1.5}
                      />
                    </a>
                  ))}
                </div>
              </div>

              <div
                id="laporan-ringkas"
                className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h3 className="text-base font-medium text-[#14201C]">
                      Laporan ringkas evaluasi (
                      <span className="font-mono text-sm">
                        {evalDari} s/d {evalSampai}
                      </span>
                      )
                    </h3>
                    <p className="text-xs text-[#515E59] leading-relaxed">
                      Memisahkan jumlah ayam uji resmi (
                      <span className="font-mono text-[#14201C]">
                        {ringkasanEvaluasi.ekorUji} ekor
                      </span>
                      ) dan kapasitas fisik kandang (
                      <span className="font-mono text-[#14201C]">
                        {ringkasanEvaluasi.ekorKapasitas} ekor
                      </span>
                      ) agar rasio Hen-Day akurat.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 h-9 px-3 border border-[#14201C]/[0.12] bg-white hover:bg-[#F6F7F6] text-[#14201C] font-medium text-xs rounded-lg shrink-0 transition-colors duration-150 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" strokeWidth={1.5} />
                      Cetak
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const teks = [
                          `LAPORAN RINGKAS EVALUASI SMART COOP KASUBI`,
                          `Kandang: ${snapshot.coop.nama} (${snapshot.coop.lokasi ?? '-'})`,
                          `Periode: ${evalDari} s/d ${evalSampai} (${ringkasanEvaluasi.jumlahHariTercatat} hari catatan produksi)`,
                          `Populasi Uji Resmi: ${ringkasanEvaluasi.ekorUji} ekor (Kapasitas fisik kandang: ${ringkasanEvaluasi.ekorKapasitas} ekor)`,
                          `---`,
                          `1. Suhu Rata-Rata Kandang: ${formatAngka(ringkasanEvaluasi.suhuRataPeriode, 2)} °C (Suhu Puncak: ${formatAngka(ringkasanEvaluasi.suhuPuncakPeriode, 1)} °C)`,
                          `2. Jumlah Kejadian Alarm: ${ringkasanEvaluasi.jumlahAlarmPeriode} kejadian`,
                          `3. Total Produksi Telur: ${ringkasanEvaluasi.totalTelur} butir (Rusak/retak: ${ringkasanEvaluasi.totalTelurRusak} butir)`,
                          `4. Rata-Rata Telur Harian: ${ringkasanEvaluasi.rataTelurHarian} butir/hari`,
                          `5. Produktivitas Hen-Day terhadap ${ringkasanEvaluasi.ekorUji} ekor ayam uji: ${ringkasanEvaluasi.henDayUjiPct}%`,
                          `6. Total Konsumsi Pakan: ${ringkasanEvaluasi.totalPakanGram.toLocaleString('id-ID')} gram (${(ringkasanEvaluasi.totalPakanGram / 1000).toFixed(2)} kg)`,
                          `7. Mortalitas Kumulatif: ${ringkasanEvaluasi.totalMati} ekor (${ringkasanEvaluasi.mortalitasPct}% dari ${ringkasanEvaluasi.ekorUji} ekor uji)`,
                        ].join('\n')
                        navigator.clipboard.writeText(teks)
                        setNotifikasi({
                          tipe: 'sukses',
                          pesan: 'Ringkasan evaluasi disalin ke papan klip',
                        })
                      }}
                      className="inline-flex items-center gap-1.5 h-9 px-3 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium text-xs rounded-lg shrink-0 transition-colors duration-150 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" strokeWidth={1.5} />
                      Salin ringkasan
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-1">
                    <div className="text-xs text-[#515E59]">
                      Suhu rata-rata / puncak
                    </div>
                    <div className="font-mono text-xl font-medium tabular-nums text-[#14201C]">
                      {formatAngka(ringkasanEvaluasi.suhuRataPeriode, 1)} °C
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#6F7C77]">
                      Maks {formatAngka(ringkasanEvaluasi.suhuPuncakPeriode, 1)}{' '}
                      °C
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#E6F2EE]/70 border border-[#1F6F5C]/[0.14] p-4 space-y-1">
                    <div className="text-xs text-[#1F6F5C]">Total telur</div>
                    <div className="font-mono text-xl font-medium tabular-nums text-[#14201C]">
                      {ringkasanEvaluasi.totalTelur} butir
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#515E59]">
                      Rata-rata {formatAngka(ringkasanEvaluasi.rataTelurHarian, 1)}{' '}
                      btr/hari
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-1">
                    <div className="text-xs text-[#515E59]">
                      Hen-Day ({ringkasanEvaluasi.ekorUji} ekor uji)
                    </div>
                    <div className="font-mono text-xl font-medium tabular-nums text-[#14201C]">
                      {formatAngka(ringkasanEvaluasi.henDayUjiPct, 1)}%
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#6F7C77]">
                      {formatAngka(ringkasanEvaluasi.henDayKapasitasPct, 1)}% thd{' '}
                      {ringkasanEvaluasi.ekorKapasitas} ekor
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-1">
                    <div className="text-xs text-[#515E59]">
                      Pakan &amp; mortalitas
                    </div>
                    <div className="font-mono text-xl font-medium tabular-nums text-[#14201C]">
                      {formatAngka(ringkasanEvaluasi.totalPakanGram / 1000, 2)} kg
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#6F7C77]">
                      Mati {ringkasanEvaluasi.totalMati} ekor (
                      {formatAngka(ringkasanEvaluasi.mortalitasPct, 1)}%)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 6: PENGATURAN ADMIN & SIMULATOR                             */}
          {/* =============================================================== */}
          {tabAktif === 'admin' && user.role === 'admin' && adminData && (
            <PanelAdminKasubi
              coopAktif={snapshot.coop}
              adminData={adminData}
              onRefreshData={() => muatUlangSnapshot()}
            />
          )}
        </main>
      </div>
    </div>
  )
}

function RingkasanStatusAktuator({
  actuators,
  perintahMenunggu,
  perangkatOnline,
  bolehKontrol,
  onBukaKontrol,
}: {
  actuators: ActuatorState[]
  perintahMenunggu: {
    jenis_aktuator: string
    nomor_unit: number
  }[]
  perangkatOnline: boolean
  bolehKontrol: boolean
  onBukaKontrol: () => void
}) {
  const jumlahAktif = actuators.filter((a) => a.menyala).length

  return (
    <div className="xl:col-span-1 bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 flex flex-col justify-between gap-5">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-medium text-[#14201C]">
            Status aktuator
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 text-xs ${
              perangkatOnline ? 'text-[#1F6F5C]' : 'text-[#B91C1C]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                perangkatOnline ? 'bg-[#1F6F5C]' : 'bg-[#B91C1C]'
              }`}
            />
            {perangkatOnline ? 'Sinkron' : 'Offline'}
          </span>
        </div>

        {/* Ringkasan angka jujur + bilah segmen per unit fisik */}
        <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-medium tabular-nums text-[#14201C]">
              {jumlahAktif}
              <span className="text-[#6F7C77]">/{actuators.length}</span>
            </span>
            <span className="text-xs text-[#515E59]">unit menyala</span>
          </div>
          <div
            className="flex items-center gap-1.5 h-2"
            role="img"
            aria-label={`${jumlahAktif} dari ${actuators.length} aktuator menyala`}
          >
            {actuators.length === 0 ? (
              <div className="flex-1 h-full rounded-sm bg-[#E5E9E7]" />
            ) : (
              actuators.map((act) => {
                const pending = perintahMenunggu.some(
                  (c) =>
                    c.jenis_aktuator === act.jenis_aktuator &&
                    c.nomor_unit === act.nomor_unit
                )
                return (
                  <div
                    key={act.id}
                    title={`${labelAktuatorSingkat(act)}: ${
                      pending ? 'Mengirim' : act.menyala ? 'Nyala' : 'Mati'
                    }`}
                    className={`flex-1 h-full rounded-sm transition-colors duration-150 ${
                      pending
                        ? 'bg-[#D97706]'
                        : act.menyala
                          ? 'bg-[#1F6F5C]'
                          : 'bg-[#DFE4E2]'
                    }`}
                  />
                )
              })
            )}
          </div>
        </div>

        {/* Daftar unit per baris */}
        <div className="divide-y divide-[#14201C]/[0.06]">
          {actuators.map((act) => {
            const pendingCmd = perintahMenunggu.find(
              (c) =>
                c.jenis_aktuator === act.jenis_aktuator &&
                c.nomor_unit === act.nomor_unit
            )
            return (
              <div
                key={act.id}
                className="py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2 text-[#14201C] min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      pendingCmd
                        ? 'bg-[#D97706]'
                        : act.menyala
                          ? 'bg-[#1F6F5C]'
                          : 'bg-[#BCC5C1]'
                    }`}
                  />
                  <span className="truncate font-medium">
                    {labelAktuatorSingkat(act)}
                  </span>
                </span>
                <span
                  className={`font-mono text-[11px] shrink-0 ${
                    pendingCmd
                      ? 'text-[#A16207]'
                      : act.menyala
                        ? 'text-[#1F6F5C]'
                        : 'text-[#6F7C77]'
                  }`}
                >
                  {pendingCmd
                    ? 'Mengirim'
                    : `${act.mode === 'otomatis' ? 'Auto' : 'Manual'} · ${
                        act.menyala ? 'Nyala' : 'Mati'
                      }`}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {bolehKontrol && (
        <button
          type="button"
          onClick={onBukaKontrol}
          className="w-full h-9 rounded-lg bg-[#F6F7F6] hover:bg-[#E6F2EE] text-[#1F6F5C] font-medium text-xs inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
        >
          <span>Panel kontrol aktuator</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      )}
    </div>
  )
}
