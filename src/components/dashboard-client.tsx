'use client'

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Gauge,
  LogOut,
  Power,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Wifi,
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

function ambilInisial(nama: string): string {
  const kata = nama.trim().split(/\s+/).filter(Boolean)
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

  // Pembaruan otomatis tanpa menekan refresh (Modul A): Supabase Realtime + interval 15 detik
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
      return `Suhu saat ini (${formatAngka(b.suhu_c, 1)}°C) di atas batas waspada (${formatAngka(thrSuhu.batas_waspada, 1)}°C) — memantau durasi minimum (${thrSuhu.durasi_waspada_menit} menit) sebelum alarm berbunyi.`
    }
    return null
  }, [snapshot.bacaanTerakhir, snapshot.thresholds, snapshot.alertsAktif])

  // Data grafik batang produksi telur 7 hari terakhir (Modul E — sesuai kartu "Telur 7 Hari" FigCraft)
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

  // Data gabungan Log Aktivitas Kandang (Kontrol + Alarm + Produksi) — sesuai Tabel FigCraft #144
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
          ? 'NYALA'
          : c.perintah === 'mati'
            ? 'MATI'
            : c.perintah === 'mode_otomatis'
              ? 'MODE AUTO'
              : 'MODE MANUAL'
      const sumberTxt =
        c.sumber === 'otomatis'
          ? 'Otomatis Server'
          : c.sumber === 'sinkronisasi'
            ? 'Sinkronisasi Boot'
            : c.oleh_user_nama ?? 'Pengguna Manual'
      const statusNada =
        c.status_kirim === 'dikonfirmasi'
          ? 'hijau'
          : c.status_kirim === 'gagal'
            ? 'merah'
            : 'kuning'
      items.push({
        id: `cmd-${c.id}`,
        waktu: c.dibuat_pada,
        aktivitas: `${actNama} → ${aksiTxt}${c.alasan ? ` (${c.alasan})` : ''}`,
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
          ? 'Suhu Tinggi'
          : al.parameter === 'kelembaban'
            ? 'Kelembaban Tinggi'
            : al.parameter === 'gas'
              ? 'Gas / Amonia Tinggi'
              : 'Perangkat Offline'
      items.push({
        id: `al-${al.id}`,
        waktu: al.selesai_pada ?? al.dibuat_pada,
        aktivitas: al.selesai_pada
          ? `Alarm ${paramLabel} → Kembali Aman`
          : `Alarm ${paramLabel} (${al.level.toUpperCase()})`,
        sumber: 'Bot Telegram',
        statusLabel: al.selesai_pada
          ? al.telegram_terkirim
            ? 'Terkirim'
            : 'Tercatat'
          : al.level === 'bahaya'
            ? 'Bahaya Aktif'
            : 'Waspada Aktif',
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
        aktivitas: 'Catatan Produksi Harian (Telur & Pakan)',
        sumber: snapshot.peranUser === 'pengelola' ? 'Pengelola Kandang' : 'Petugas Kandang',
        statusLabel: 'Tercatat',
        statusNada: 'hijau',
        nilai: `${p.telur_butir} Btr • ${p.pakan_gram ?? 0} g`,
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
        pesan: `Perintah "${perintah.replace('_', ' ')}" dikirim ke ${actuator.nama ?? actuator.jenis_aktuator}. Menunggu konfirmasi perangkat...`,
      })
      await muatUlangSnapshot()
    })
  }

  const botUsername =
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'KasubiSmartCoopBot'

  // Nilai ambang & KPI terhitung untuk Row 1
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

  const suhuBadge = useMemo(() => {
    if (suhuVal === null) return { teks: 'Belum ada data', nada: 'netral' as const }
    const bahaya = Number(thrSuhu?.batas_bahaya ?? 33)
    const waspada = Number(thrSuhu?.batas_waspada ?? 31)
    if (suhuVal > bahaya) return { teks: `BAHAYA >${bahaya}°C`, nada: 'merah' as const }
    if (suhuVal > waspada) return { teks: `WASPADA >${waspada}°C`, nada: 'kuning' as const }
    return { teks: `AMAN ≤${waspada}°C`, nada: 'hijau' as const }
  }, [suhuVal, thrSuhu])

  const lembabBadge = useMemo(() => {
    if (lembabVal === null) return { teks: 'Belum ada data', nada: 'netral' as const }
    const waspada = Number(thrLembab?.batas_waspada ?? 80)
    if (lembabVal > waspada) return { teks: `TINGGI >${waspada}%`, nada: 'kuning' as const }
    return { teks: 'IDEAL 60–75%', nada: 'hijau' as const }
  }, [lembabVal, thrLembab])

  const navItems = useMemo(() => {
    const items: {
      id: typeof tabAktif
      label: string
      icon: typeof Gauge
      badge?: number
      badgeColor?: string
    }[] = [
      {
        id: 'monitoring',
        label: 'Monitoring & Grafik',
        icon: BarChart3,
      },
    ]
    if (snapshot.bolehKontrol) {
      items.push({
        id: 'kontrol',
        label: 'Kontrol Aktuator',
        icon: Power,
        badge: perintahMenunggu.length || undefined,
        badgeColor: 'bg-[#FEF3C7] text-[#92400E]',
      })
    }
    items.push(
      {
        id: 'produksi',
        label: 'Produksi Harian',
        icon: ClipboardList,
        badge:
          snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.length || undefined,
        badgeColor: 'bg-[#FEF3C7] text-[#92400E]',
      },
      {
        id: 'alarm',
        label: 'Alarm & Telegram',
        icon: Bell,
        badge: snapshot.alertsAktif.length || undefined,
        badgeColor: 'bg-[#FBE9E4] text-[#B91C1C]',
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
        label: 'Admin & Sistem',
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
      ? 'BAHAYA'
      : snapshot.statusKeamanan === 'waspada'
        ? 'WASPADA'
        : 'AMAN'

  return (
    <div className="min-h-screen bg-[#F5F7F6] text-[#14201C] flex flex-col">
      <PwaRegisterAndBanner />

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* =============================================================== */}
        {/* SIDEBAR DESKTOP (248px tetap sesuai Frame 2 FigCraft)           */}
        {/* =============================================================== */}
        <aside className="hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col lg:justify-between bg-white border-r border-[#D8DFDC] px-4 py-7 sticky top-0 h-screen">
          <div className="space-y-7">
            {/* Logo Web Kasubi IoT */}
            <div className="px-3 flex items-center gap-2.5">
              <div className="w-7 h-7 flex items-center justify-center text-[#1F6F5C] shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-6 h-6"
                  aria-hidden="true"
                >
                  <path d="M3 17l6-7 4 5 3-3 5 5" />
                </svg>
              </div>
              <span className="font-semibold text-[17px] text-[#14201C] tracking-tight">
                Web Kasubi IoT
              </span>
            </div>

            {/* Menu Navigasi Utama */}
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon
                const aktif = tabAktif === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTabAktif(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px] text-[14px] transition cursor-pointer ${
                      aktif
                        ? 'bg-[#DDEFE8] text-[#1F6F5C] font-medium'
                        : 'text-[#5C6B66] hover:bg-[#F5F7F6] hover:text-[#14201C] font-normal'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          aktif ? 'text-[#1F6F5C]' : 'text-[#5C6B66]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          item.badgeColor ?? 'bg-[#DDEFE8] text-[#1F6F5C]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>

            <div className="px-3 pt-2 border-t border-[#D8DFDC]/60 space-y-1.5">
              <Link
                href="/"
                className="flex items-center gap-2 text-xs text-[#5C6B66] hover:text-[#1F6F5C] py-1 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Halaman Publik &amp; Workshop
              </Link>
              <button
                type="button"
                onClick={() => muatUlangSnapshot()}
                disabled={sedangMuatUlang}
                className="flex items-center gap-2 text-xs text-[#5C6B66] hover:text-[#1F6F5C] py-1 transition cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    sedangMuatUlang ? 'animate-spin text-[#1F6F5C]' : ''
                  }`}
                />
                {sedangMuatUlang ? 'Menyegarkan...' : 'Segarkan Data'}
              </button>
            </div>
          </div>

          {/* Kartu Akun Bawah (#34 FigCraft) */}
          <div className="rounded-2xl bg-[#F5F7F6] p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#DDEFE8] text-[#1F6F5C] font-semibold text-xs flex items-center justify-center shrink-0">
                {ambilInisial(user.nama)}
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#14201C] truncate">
                  {user.nama}
                </div>
                <div className="text-[11px] text-[#5C6B66] truncate">
                  {user.role === 'admin'
                    ? 'Admin Tim Kasubi'
                    : snapshot.peranUser === 'pengelola'
                      ? 'Pengelola Kandang'
                      : snapshot.peranUser === 'pencatat'
                        ? 'Pencatat Produksi'
                        : 'Pemantau'}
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
              className="p-1.5 rounded-lg text-[#5C6B66] hover:bg-white hover:text-[#B91C1C] transition shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* =============================================================== */}
        {/* HEADER MOBILE (< lg)                                            */}
        {/* =============================================================== */}
        <header className="lg:hidden bg-white border-b border-[#D8DFDC] sticky top-0 z-30">
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#DDEFE8] text-[#1F6F5C] flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4"
                  aria-hidden="true"
                >
                  <path d="M3 17l6-7 4 5 3-3 5 5" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm text-[#14201C] truncate">
                  Web Kasubi IoT
                </div>
                <div className="text-[11px] text-[#5C6B66] truncate">
                  {user.nama} • WITA
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => muatUlangSnapshot()}
                disabled={sedangMuatUlang}
                aria-label="Segarkan data"
                className="p-2 rounded-xl border border-[#D8DFDC] bg-white text-[#5C6B66]"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    sedangMuatUlang ? 'animate-spin text-[#1F6F5C]' : ''
                  }`}
                />
              </button>
              <Link
                href="/"
                aria-label="Halaman Publik"
                className="p-2 rounded-xl border border-[#D8DFDC] bg-white text-[#5C6B66]"
              >
                <ExternalLink className="w-4 h-4" />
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
                className="p-2 rounded-xl bg-[#F5F7F6] text-[#5C6B66] hover:text-[#B91C1C]"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Navigasi Tab Horizontal Mobile */}
          <div className="px-4 pb-2.5 flex overflow-x-auto gap-1.5 no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon
              const aktif = tabAktif === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTabAktif(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                    aktif
                      ? 'bg-[#1F6F5C] text-white'
                      : 'bg-[#F5F7F6] text-[#5C6B66]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                  {item.badge !== undefined && (
                    <span className="ml-0.5 px-1.5 rounded-full text-[10px] bg-white/90 text-[#14201C] font-semibold">
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </header>

        {/* =============================================================== */}
        {/* KONTEN UTAMA (GRID BENTO FIGCRAFT)                              */}
        {/* =============================================================== */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1260px] w-full mx-auto space-y-5">
          {/* TOP BAR (#41 FigCraft) */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <h1 className="text-2xl sm:text-[26px] font-bold text-[#14201C] tracking-tight leading-snug">
                {snapshot.coop.nama}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#5C6B66]">
                <span
                  className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full text-[11px] ${
                    snapshot.statusKeamanan === 'bahaya'
                      ? 'bg-[#FBE9E4] text-[#B91C1C]'
                      : snapshot.statusKeamanan === 'waspada'
                        ? 'bg-[#FEF3C7] text-[#92400E]'
                        : 'bg-[#DDEFE8] text-[#1F6F5C]'
                  }`}
                >
                  {snapshot.statusKeamanan === 'bahaya' ? (
                    <ShieldAlert className="w-3 h-3" />
                  ) : snapshot.statusKeamanan === 'waspada' ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  Status: {statusKata}
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  {snapshot.perangkatOnline ? (
                    <Wifi className="w-3.5 h-3.5 text-[#1F6F5C]" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5 text-[#B91C1C]" />
                  )}
                  ESP32 {snapshot.perangkatOnline ? 'Online' : 'Offline'} (
                  {waktuRelatifIndo(snapshot.terakhirKirimPada)})
                </span>
                <span>•</span>
                <span>
                  {ekorUji} Ekor Uji (Kapasitas {snapshot.coop.kapasitas_ekor})
                </span>
                <span>•</span>
                <span>
                  DS18B20:{' '}
                  <strong className="text-[#14201C] font-medium">
                    {formatAngka(snapshot.bacaanTerakhir?.suhu_tanah_c, 1)} °C
                  </strong>
                </span>
                <span>•</span>
                <span>WITA</span>
              </div>
            </div>

            {/* Tools Block (#45 FigCraft) */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {semuaKandang.length > 1 ? (
                <div className="flex items-center gap-2 bg-white border border-[#D8DFDC] rounded-[14px] px-3.5 py-2 text-sm text-[#14201C]">
                  <Search className="w-4 h-4 text-[#5C6B66] shrink-0" />
                  <select
                    aria-label="Pilih Kandang"
                    value={snapshot.coop.id}
                    onChange={(e) => {
                      router.push(`/dashboard?coop=${e.target.value}`)
                    }}
                    className="bg-transparent outline-none text-xs sm:text-sm font-medium text-[#14201C] cursor-pointer pr-1"
                  >
                    {semuaKandang.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kandang: {c.nama}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2 bg-white border border-[#D8DFDC] rounded-[14px] px-3.5 py-2.5 text-xs sm:text-sm text-[#5C6B66]">
                  <Search className="w-4 h-4 text-[#5C6B66]" />
                  <span>Kandang: {snapshot.coop.nama}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setTabAktif('alarm')}
                aria-label="Lihat Notifikasi Alarm"
                title="Alarm & Notifikasi Telegram"
                className="w-11 h-11 rounded-[14px] bg-white border border-[#D8DFDC] hover:bg-[#DDEFE8]/40 flex items-center justify-center relative transition cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px] text-[#14201C]" />
                {snapshot.alertsAktif.length > 0 && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C] ring-2 ring-white absolute top-2.5 right-2.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setTabAktif(snapshot.bolehCatat ? 'produksi' : 'evaluasi')
                }
                className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium text-xs sm:text-sm px-4 py-2.5 rounded-[14px] transition whitespace-nowrap cursor-pointer"
              >
                {snapshot.bolehCatat
                  ? '+ Catat Produksi / CSV'
                  : 'Evaluasi & Ekspor CSV'}
              </button>
            </div>
          </div>

          {/* Info Mode Lokal untuk Admin */}
          {!supabaseAktif && user.role === 'admin' && (
            <div className="rounded-2xl bg-[#DDEFE8]/70 border border-[#6FB09B]/50 px-4 py-2.5 text-xs text-[#14201C] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-[#1F6F5C]">
                  Mode Database Lokal Aktif:
                </strong>{' '}
                Data tersimpan di file lokal (<code>.data/kasubi-local.json</code>
                ). Isi <code>.env.local</code> saat siap beralih ke Supabase
                Cloud.
              </span>
              <button
                type="button"
                onClick={() => setTabAktif('admin')}
                className="font-semibold text-[#1F6F5C] underline cursor-pointer"
              >
                Buka Simulator ESP32 →
              </button>
            </div>
          )}

          {/* Notifikasi Aksi */}
          {notifikasi && (
            <div
              className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 border ${
                notifikasi.tipe === 'sukses'
                  ? 'bg-[#DDEFE8] border-[#6FB09B] text-[#14201C]'
                  : 'bg-[#FBE9E4] border-[#B91C1C]/40 text-[#B91C1C]'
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

          {/* Banner Perangkat Offline (Modul A) */}
          {!snapshot.perangkatOnline && (
            <div
              role="alert"
              className="rounded-[20px] bg-[#991B1B] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <WifiOff className="w-6 h-6 text-[#FBE9E4] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-sm sm:text-base">
                    Perangkat tidak terhubung sejak{' '}
                    {waktuRelatifIndo(snapshot.terakhirKirimPada)} (
                    {formatWaktuWita(
                      snapshot.terakhirKirimPada,
                      snapshot.coop.zona_waktu
                    )}
                    )
                  </h2>
                  <p className="text-xs text-[#FBE9E4] mt-0.5">
                    Angka sensor di bawah adalah <strong>DATA LAMA</strong> saat
                    kiriman terakhir. Otomasi darurat kipas tetap berjalan
                    secara lokal di ESP32 kandang.
                  </p>
                </div>
              </div>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setTabAktif('admin')}
                  className="bg-white text-[#991B1B] font-semibold text-xs px-3.5 py-2 rounded-xl shrink-0 self-start sm:self-center cursor-pointer"
                >
                  Kirim Data Simulator
                </button>
              )}
            </div>
          )}

          {/* Banner Peringatan Menunggu Durasi Minimum atau Alarm Aktif */}
          {(peringatanMenungguDurasi || snapshot.alertsAktif.length > 0) && (
            <div
              className={`rounded-[18px] p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                snapshot.statusKeamanan === 'bahaya'
                  ? 'bg-[#FBE9E4] border-[#B91C1C]/50 text-[#14201C]'
                  : 'bg-[#FEF3C7] border-[#E59824]/50 text-[#14201C]'
              }`}
            >
              <div className="flex items-start gap-3">
                {snapshot.statusKeamanan === 'bahaya' ? (
                  <ShieldAlert className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
                )}
                <div className="text-xs sm:text-sm">
                  <div className="font-bold">
                    {snapshot.alertsAktif.length > 0
                      ? `STATUS KANDANG ${statusKata} — ${snapshot.alertsAktif.length} alarm aktif sedang berlangsung`
                      : 'Pemantauan Ambang Batas Berjalan'}
                  </div>
                  <p className="text-xs opacity-85 mt-0.5">
                    {peringatanMenungguDurasi ??
                      snapshot.alertsAktif[0]?.pesan.split('\n')[0]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTabAktif('alarm')}
                className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/80 text-[#14201C] shrink-0 self-start sm:self-center cursor-pointer"
              >
                Lihat Detail Alarm →
              </button>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 1: MONITORING REAL-TIME & BENTO GRID (FRAME 2 & FRAME 187)  */}
          {/* =============================================================== */}
          {tabAktif === 'monitoring' && (
            <div className="space-y-5">
              {/* Kartu Status 5 Detik Khusus Mobile PWA (Frame 187 FigCraft) */}
              <div
                className={`md:hidden rounded-[18px] p-4 border space-y-1 ${
                  snapshot.statusKeamanan === 'bahaya'
                    ? 'bg-[#FBE9E4] border-[#B91C1C]/40'
                    : snapshot.statusKeamanan === 'waspada'
                      ? 'bg-[#FEF3C7] border-[#E59824]/50'
                      : 'bg-[#DDEFE8] border-[#6FB09B]'
                }`}
              >
                <div className="text-lg font-bold text-[#14201C]">
                  STATUS KANDANG: {statusKata}
                </div>
                <div
                  className={`text-xs font-medium ${
                    snapshot.perangkatOnline
                      ? 'text-[#1F6F5C]'
                      : 'text-[#B91C1C]'
                  }`}
                >
                  {snapshot.coop.nama} •{' '}
                  {snapshot.perangkatOnline ? 'ONLINE' : 'OFFLINE'} (
                  {waktuRelatifIndo(snapshot.bacaanTerakhir?.dibaca_pada)})
                </div>
                <div className="text-[11px] text-[#5C6B66]">
                  Suhu DS18B20:{' '}
                  {formatAngka(snapshot.bacaanTerakhir?.suhu_tanah_c, 1)} °C •{' '}
                  {ekorUji} Ekor Uji (Kapasitas {snapshot.coop.kapasitas_ekor}) •
                  WITA
                </div>
              </div>

              {/* BARIS 1: 4 KARTU KPI SENSOR & PRODUKSI (GRID 4 KOLOM FIGCRAFT) */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
                {/* KPI 1: Suhu Udara Kandang (DHT22) */}
                <div className="bg-white rounded-[20px] p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#5C6B66]">
                      Suhu Udara Kandang (DHT22)
                    </span>
                    {!snapshot.perangkatOnline && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FBE9E4] text-[#B91C1C]">
                        LAMA
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-2xl sm:text-[30px] font-bold text-[#14201C] tracking-tight leading-none">
                      {formatAngka(suhuVal, 1)} °C
                    </span>
                    <span
                      className={`text-[11px] sm:text-xs font-medium px-2.5 py-1 rounded-full ${
                        suhuBadge.nada === 'merah'
                          ? 'bg-[#FBE9E4] text-[#B91C1C]'
                          : suhuBadge.nada === 'kuning'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : suhuBadge.nada === 'hijau'
                              ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                              : 'bg-[#F5F7F6] text-[#5C6B66]'
                      }`}
                    >
                      {suhuBadge.teks}
                    </span>
                  </div>
                </div>

                {/* KPI 2: Kelembaban Udara (DHT22) */}
                <div className="bg-white rounded-[20px] p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#5C6B66]">
                      Kelembaban Udara (DHT22)
                    </span>
                    {!snapshot.perangkatOnline && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FBE9E4] text-[#B91C1C]">
                        LAMA
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-2xl sm:text-[30px] font-bold text-[#14201C] tracking-tight leading-none">
                      {formatAngka(lembabVal, 1)} %
                    </span>
                    <span
                      className={`text-[11px] sm:text-xs font-medium px-2.5 py-1 rounded-full ${
                        lembabBadge.nada === 'kuning'
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : lembabBadge.nada === 'hijau'
                            ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                            : 'bg-[#F5F7F6] text-[#5C6B66]'
                      }`}
                    >
                      {lembabBadge.teks}
                    </span>
                  </div>
                </div>

                {/* KPI 3: Kualitas Udara / Gas (MQ) — Hormati Q21 (Peternak tidak melihat skor mentah) */}
                <div className="bg-white rounded-[20px] p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#5C6B66]">
                      Kualitas Udara
                      {tampilkanGasMentah ? ' / Gas (MQ)' : ''}
                    </span>
                    {!snapshot.perangkatOnline && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FBE9E4] text-[#B91C1C]">
                        LAMA
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className={`text-2xl sm:text-[30px] font-bold tracking-tight leading-none ${
                        snapshot.kualitasUdaraLabel === 'BURUK'
                          ? 'text-[#B91C1C]'
                          : snapshot.kualitasUdaraLabel === 'WASPADA'
                            ? 'text-[#92400E]'
                            : 'text-[#14201C]'
                      }`}
                    >
                      {snapshot.kualitasUdaraLabel}
                    </span>
                    <span
                      className={`text-[11px] sm:text-xs font-medium px-2.5 py-1 rounded-full ${
                        snapshot.kualitasUdaraLabel === 'BURUK'
                          ? 'bg-[#FBE9E4] text-[#B91C1C]'
                          : snapshot.kualitasUdaraLabel === 'WASPADA'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#DDEFE8] text-[#1F6F5C]'
                      }`}
                    >
                      {tampilkanGasMentah && gasVal !== null
                        ? `Skor ${formatAngka(gasVal, 0)} (<${formatAngka(thrGas?.batas_waspada ?? 350, 0)})`
                        : snapshot.kualitasUdaraLabel === 'BAIK'
                          ? 'Udara Segar'
                          : 'Perlu Ventilasi'}
                    </span>
                  </div>
                </div>

                {/* KPI 4: Telur Hari Ini */}
                <div className="bg-white rounded-[20px] p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#5C6B66]">
                      Telur Hari Ini ({ekorUji} Ekor Uji)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-2xl sm:text-[30px] font-bold text-[#14201C] tracking-tight leading-none">
                      {telurHariIniVal !== null
                        ? `${telurHariIniVal} Butir`
                        : 'Belum diisi'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        snapshot.bolehCatat && setTabAktif('produksi')
                      }
                      className={`text-[11px] sm:text-xs font-medium px-2.5 py-1 rounded-full ${
                        hdepHariIniPct !== null
                          ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      } ${snapshot.bolehCatat ? 'cursor-pointer' : ''}`}
                    >
                      {hdepHariIniPct !== null
                        ? `HDEP ${formatAngka(hdepHariIniPct, 1)}%`
                        : 'Isi Catatan →'}
                    </button>
                  </div>
                </div>
              </div>

              {/* BARIS 2: GRAFIK RIWAYAT SENSOR (3/4) + STATUS AKTUATOR DONUT (1/4) */}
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

                {/* Kartu Status Aktuator + Ring Chart (#101 FigCraft) */}
                <div className="xl:col-span-1 bg-white rounded-[20px] p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-[#14201C]">
                      Status Aktuator
                    </h3>
                    <span className="text-[13px] text-[#5C6B66]">
                      {snapshot.perangkatOnline ? 'Sinkron' : 'Offline'}
                    </span>
                  </div>

                  {/* Donut SVG Ring Chart sesuai #105 FigCraft */}
                  <div className="flex items-center justify-center py-2">
                    <DonutStatusAktuator
                      actuators={snapshot.actuators}
                      perintahMenunggu={perintahMenunggu}
                    />
                  </div>

                  {/* Legenda & Status Per Unit */}
                  <div className="space-y-2.5">
                    {snapshot.actuators.map((act, idx) => {
                      const pendingCmd = perintahMenunggu.find(
                        (c) =>
                          c.jenis_aktuator === act.jenis_aktuator &&
                          c.nomor_unit === act.nomor_unit
                      )
                      const warnaTitik = pendingCmd
                        ? 'bg-[#E59824]'
                        : act.menyala
                          ? 'bg-[#1F6F5C]'
                          : idx % 3 === 1
                            ? 'bg-[#E59824]'
                            : idx % 3 === 2
                              ? 'bg-[#6FB09B]'
                              : 'bg-[#1F6F5C]'
                      return (
                        <div
                          key={act.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex items-center gap-2 text-[#14201C] min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${warnaTitik}`}
                            />
                            <span className="truncate font-medium">
                              {labelAktuatorSingkat(act)}
                            </span>
                          </span>
                          <span
                            className={`text-[11px] font-medium shrink-0 ${
                              pendingCmd
                                ? 'text-[#92400E]'
                                : act.menyala
                                  ? 'text-[#1F6F5C] font-semibold'
                                  : 'text-[#5C6B66]'
                            }`}
                          >
                            {pendingCmd
                              ? 'Mengirim...'
                              : `${act.mode === 'otomatis' ? 'AUTO' : 'MANUAL'} • ${
                                  act.menyala ? 'ON' : 'OFF'
                                }`}
                          </span>
                        </div>
                      )
                    })}

                    {snapshot.bolehKontrol && (
                      <button
                        type="button"
                        onClick={() => setTabAktif('kontrol')}
                        className="w-full mt-1 rounded-xl bg-[#F5F7F6] hover:bg-[#DDEFE8] text-[#1F6F5C] font-semibold text-xs py-2 transition cursor-pointer"
                      >
                        Buka Panel Kontrol Aktuator →
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* BARIS 3: TELUR 7 HARI (1/4) + LOG AKTIVITAS TERPADU (3/4) */}
              <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-stretch">
                {/* Kartu Telur 7 Hari (#123 FigCraft) */}
                <div className="xl:col-span-1 bg-white rounded-[20px] p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-[#14201C]">
                      Telur 7 Hari
                    </h3>
                    <span className="text-[13px] text-[#5C6B66]">
                      Rata2{' '}
                      {formatAngka(
                        snapshot.ringkasanProduksi7Hari.rataTelurPerHari,
                        1
                      )}{' '}
                      btr
                    </span>
                  </div>

                  {/* Bar Chart 7 Hari sesuai #127 FigCraft */}
                  <div className="flex-1 flex flex-col justify-end pt-3">
                    <div className="h-44 border-b border-[#5C6B66]/40 flex items-end justify-between gap-2 px-1 pb-0.5">
                      {batangTelur7Hari.map((b) => {
                        const tinggiPct = Math.max(
                          8,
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
                            <span className="text-[10px] font-semibold text-[#5C6B66] mb-1 opacity-0 group-hover:opacity-100 transition">
                              {b.telur}
                            </span>
                            <div
                              style={{ height: `${tinggiPct}%` }}
                              className={`w-full max-w-[20px] rounded-t-[6px] transition-all ${
                                adalahPuncak
                                  ? 'bg-[#E59824]'
                                  : b.telur === 0
                                    ? 'bg-[#D8DFDC]'
                                    : 'bg-[#1F6F5C]'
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
                          className="flex-1 text-center text-[11px] font-medium text-[#5C6B66]"
                        >
                          {b.hari}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Kartu Log Aktivitas Kandang 5-Kolom (#144 FigCraft) */}
                <div className="xl:col-span-3 bg-white rounded-[20px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-[#14201C]">
                      Log Aktivitas Kandang: Alarm Telegram, Kontrol Aktuator &amp;
                      Produksi
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTabAktif('evaluasi')}
                      className="text-xs font-semibold text-[#1F6F5C] hover:underline cursor-pointer"
                    >
                      Unduh CSV →
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-[#D8DFDC] text-[#5C6B66] text-xs font-normal">
                          <th className="py-2.5 pr-4 font-medium">
                            Aktivitas / Kejadian
                          </th>
                          <th className="py-2.5 pr-4 font-medium">
                            Sumber / Petugas
                          </th>
                          <th className="py-2.5 pr-4 font-medium">
                            Waktu (WITA)
                          </th>
                          <th className="py-2.5 pr-4 font-medium">
                            Status Sistem
                          </th>
                          <th className="py-2.5 font-medium text-right">
                            Nilai / Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D8DFDC]/60">
                        {logAktivitasTerpadu.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-6 text-center text-xs text-[#5C6B66]"
                            >
                              Belum ada aktivitas kandang tercatat.
                            </td>
                          </tr>
                        ) : (
                          logAktivitasTerpadu.map((row) => (
                            <tr key={row.id}>
                              <td className="py-3 pr-4 font-medium text-[#14201C]">
                                {row.aktivitas}
                              </td>
                              <td className="py-3 pr-4 text-[#5C6B66] whitespace-nowrap">
                                {row.sumber}
                              </td>
                              <td className="py-3 pr-4 text-[#5C6B66] whitespace-nowrap">
                                {formatRingkasWita(
                                  row.waktu,
                                  snapshot.coop.zona_waktu
                                )}
                              </td>
                              <td className="py-3 pr-4 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                    row.statusNada === 'hijau'
                                      ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                                      : row.statusNada === 'kuning'
                                        ? 'bg-[#FEF3C7] text-[#92400E]'
                                        : 'bg-[#FBE9E4] text-[#B91C1C]'
                                  }`}
                                >
                                  {row.statusLabel}
                                </span>
                              </td>
                              <td className="py-3 text-right font-medium text-[#14201C] whitespace-nowrap">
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

              {/* BARIS 4: RINGKASAN PERBANDINGAN ANTAR-KANDANG (FASE PILOT — BAB 5.2) */}
              {perbandinganKandang.length > 1 && (
                <div className="bg-white rounded-[20px] p-5 space-y-3">
                  <div>
                    <h3 className="text-[17px] font-semibold text-[#14201C]">
                      Ringkasan Perbandingan Antar-Kandang (Fase Pilot — Bab
                      5.2)
                    </h3>
                    <p className="text-xs text-[#5C6B66]">
                      Membandingkan produksi telur 7 hari terakhir, suhu
                      terakhir, dan kejadian alarm di seluruh kandang yang Anda
                      kelola.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-[13px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#D8DFDC] text-[#5C6B66]">
                          <th className="py-2 pr-3 font-medium">Kandang</th>
                          <th className="py-2 pr-3 font-medium">Status</th>
                          <th className="py-2 pr-3 font-medium">Koneksi</th>
                          <th className="py-2 pr-3 font-medium">
                            Suhu Terakhir
                          </th>
                          <th className="py-2 pr-3 font-medium">
                            Telur 7 Hari
                          </th>
                          <th className="py-2 font-medium">Jumlah Alarm</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D8DFDC]/60">
                        {perbandinganKandang.map((item) => (
                          <tr key={item.coop.id}>
                            <td className="py-2.5 pr-3 font-semibold text-[#14201C]">
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(`/dashboard?coop=${item.coop.id}`)
                                }
                                className="hover:underline text-left text-[#1F6F5C] cursor-pointer"
                              >
                                {item.coop.nama}
                              </button>
                            </td>
                            <td className="py-2.5 pr-3 uppercase text-xs font-medium text-[#5C6B66]">
                              {item.coop.status}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  item.online
                                    ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                                    : 'bg-[#FBE9E4] text-[#B91C1C]'
                                }`}
                              >
                                {item.online ? 'Online' : 'Offline'}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-[#14201C]">
                              {formatAngka(item.suhuRata2, 1)} °C
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-[#14201C]">
                              {item.totalTelur7Hari} butir
                            </td>
                            <td className="py-2.5 font-semibold text-[#14201C]">
                              {item.jumlahAlarm} kejadian
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: KONTROL MANUAL & MODE OTOMATIS (MODUL C)                 */}
          {/* =============================================================== */}
          {tabAktif === 'kontrol' && snapshot.bolehKontrol && (
            <div className="space-y-5">
              <div className="bg-white rounded-[20px] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#14201C]">
                      Kontrol Aktuator Kandang — {snapshot.coop.nama}
                    </h2>
                    <p className="text-xs text-[#5C6B66] mt-0.5">
                      Dalam mode <strong>Otomatis</strong>, kipas/exhaust
                      menyala mengikuti ambang bahaya. Dalam mode{' '}
                      <strong>Manual</strong>, aturan ambang tidak mengubah alat
                      itu, tetapi alarm Telegram tetap dikirim.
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
                              'Konfirmasi perangkat (ack) berhasil disimulasikan; status saklar kini diperbarui.',
                          })
                          await muatUlangSnapshot()
                        })
                      }
                      disabled={isPending}
                      className="bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#E59824]/40 font-semibold text-xs px-3.5 py-2 rounded-xl shrink-0 cursor-pointer"
                    >
                      Simulasikan Konfirmasi ESP32 ({perintahMenunggu.length}{' '}
                      perintah)
                    </button>
                  )}
                </div>

                {!snapshot.perangkatOnline && (
                  <div className="rounded-xl bg-[#FBE9E4] border border-[#B91C1C]/30 p-3.5 text-xs text-[#B91C1C] font-semibold">
                    Perangkat sedang tidak terhubung. Seluruh tombol kontrol
                    dinonaktifkan sampai ESP32 kembali online.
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
                        className="rounded-2xl border border-[#D8DFDC]/80 p-4 space-y-3 bg-[#F5F7F6]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-semibold uppercase text-[#1F6F5C] bg-[#DDEFE8] px-2.5 py-0.5 rounded-full">
                              {act.jenis_aktuator} • Unit #{act.nomor_unit}
                            </span>
                            <h3 className="text-base font-bold text-[#14201C] mt-1.5">
                              {labelAktuatorSingkat(act)}
                            </h3>
                            {adalahPompa && (
                              <p className="text-xs text-[#5C6B66]">
                                Otomatis mati setelah{' '}
                                <strong className="text-[#14201C]">
                                  {act.durasi_maks_menit ?? 15} menit
                                </strong>{' '}
                                menyala (Q9)
                              </p>
                            )}
                          </div>
                          <div className="text-right">
                            <span
                              className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                                act.menyala
                                  ? 'bg-[#1F6F5C] text-white'
                                  : 'bg-white border border-[#D8DFDC] text-[#5C6B66]'
                              }`}
                            >
                              {act.menyala ? 'MENYALA' : 'MATI'}
                            </span>
                            <div className="text-[11px] text-[#5C6B66] mt-1">
                              Mode:{' '}
                              <strong className="uppercase text-[#14201C]">
                                {act.mode}
                              </strong>
                            </div>
                          </div>
                        </div>

                        {pending && (
                          <div className="rounded-xl bg-[#FEF3C7] border border-[#E59824]/40 px-3 py-2 text-xs text-[#92400E] font-semibold flex items-center justify-between gap-2">
                            <span>
                              Mengirim perintah{' '}
                              <span className="uppercase">
                                ({pending.perintah.replace('_', ' ')})
                              </span>
                              ...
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
                              className="bg-[#92400E] text-white px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                            >
                              Konfirmasi (Uji)
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D8DFDC]">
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
                            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition disabled:opacity-40 cursor-pointer ${
                              act.menyala
                                ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                                : 'bg-[#1F6F5C] hover:bg-[#18594A] text-white'
                            }`}
                          >
                            {act.menyala
                              ? 'Matikan Sekarang'
                              : 'Nyalakan Sekarang'}
                          </button>

                          {!adalahPompa && (
                            <div className="inline-flex rounded-xl bg-white border border-[#D8DFDC] p-0.5 text-xs">
                              <button
                                type="button"
                                disabled={!snapshot.perangkatOnline || isPending}
                                onClick={() =>
                                  kirimPerintah(act, 'mode_otomatis')
                                }
                                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                                  act.mode === 'otomatis'
                                    ? 'bg-[#DDEFE8] text-[#1F6F5C] font-semibold'
                                    : 'text-[#5C6B66]'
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
                                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                                  act.mode === 'manual'
                                    ? 'bg-[#FEF3C7] text-[#92400E] font-semibold'
                                    : 'text-[#5C6B66]'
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
              <div className="bg-white rounded-[20px] p-5 space-y-3">
                <h3 className="text-[17px] font-semibold text-[#14201C]">
                  Riwayat Perintah Kontrol (<code>control_commands</code>)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#D8DFDC] text-[#5C6B66]">
                        <th className="py-2 pr-3 font-medium">Waktu (WITA)</th>
                        <th className="py-2 pr-3 font-medium">Aktuator</th>
                        <th className="py-2 pr-3 font-medium">Perintah</th>
                        <th className="py-2 pr-3 font-medium">
                          Sumber &amp; Pelaku
                        </th>
                        <th className="py-2 pr-3 font-medium">Alasan</th>
                        <th className="py-2 font-medium">Status Konfirmasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D8DFDC]/60">
                      {snapshot.commandsTerbaru.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2.5 pr-3 text-[#5C6B66] whitespace-nowrap">
                            {formatWaktuWita(
                              c.dibuat_pada,
                              snapshot.coop.zona_waktu
                            )}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#14201C]">
                            {c.jenis_aktuator.toUpperCase()} #{c.nomor_unit}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="uppercase font-semibold text-[#1F6F5C] bg-[#DDEFE8] px-2.5 py-0.5 rounded-full">
                              {c.perintah.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[#14201C]">
                            <strong className="capitalize">{c.sumber}</strong>
                            {c.oleh_user_nama ? ` (${c.oleh_user_nama})` : ''}
                          </td>
                          <td className="py-2.5 pr-3 text-[#5C6B66]">
                            {c.alasan ?? '—'}
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-medium ${
                                c.status_kirim === 'dikonfirmasi'
                                  ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                                  : c.status_kirim === 'gagal'
                                    ? 'bg-[#FBE9E4] text-[#B91C1C]'
                                    : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {c.status_kirim === 'dikonfirmasi'
                                ? 'Dikonfirmasi perangkat'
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
            <div className="fixed inset-0 z-50 bg-[#14201C]/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-[20px] max-w-md w-full p-6 space-y-4 shadow-xl">
                <h3 className="text-base font-bold text-[#14201C]">
                  Konfirmasi Saklar Pompa Air Minum
                </h3>
                <p className="text-xs sm:text-sm text-[#5C6B66]">
                  Apakah Anda yakin ingin mengirim perintah{' '}
                  <strong className="uppercase text-[#14201C]">
                    {konfirmasiPompa.perintah}
                  </strong>{' '}
                  ke{' '}
                  <strong className="text-[#14201C]">
                    {konfirmasiPompa.actuator.nama ?? 'Pompa Air Minum'}
                  </strong>
                  ?
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setKonfirmasiPompa(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F5F7F6] text-[#5C6B66] cursor-pointer"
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
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#1F6F5C] hover:bg-[#18594A] text-white cursor-pointer"
                  >
                    Ya, Kirim Perintah
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: PENCATATAN PRODUKSI HARIAN (MODUL E, Q19, Q20)           */}
          {/* =============================================================== */}
          {tabAktif === 'produksi' && (
            <div className="space-y-5">
              {snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.length > 0 && (
                <div className="rounded-[20px] bg-[#FEF3C7] border border-[#E59824]/40 p-4 space-y-2">
                  <div className="text-sm font-semibold text-[#92400E] flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#92400E]" />
                    Terdapat{' '}
                    {snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.length}{' '}
                    tanggal yang belum diisi catatannya sejak uji dimulai:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {snapshot.ringkasanProduksi7Hari.tanggalBelumDiisi.map(
                      (tgl) => (
                        <button
                          key={tgl}
                          type="button"
                          onClick={() => pilihTanggalProduksi(tgl)}
                          className={`px-3 py-1 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            tglProduksi === tgl
                              ? 'bg-[#92400E] text-white border-[#92400E]'
                              : 'bg-white text-[#92400E] border-[#E59824]/40 hover:bg-white/90'
                          }`}
                        >
                          {formatTanggalIndo(tgl, snapshot.coop.zona_waktu)}{' '}
                          (Klik untuk isi)
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {snapshot.bolehCatat ? (
                  <div className="lg:col-span-2 bg-white rounded-[20px] p-5 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-lg font-bold text-[#14201C]">
                        Catat Produksi Harian (&lt; 1 Menit) —{' '}
                        {snapshot.coop.nama}
                      </h2>
                      <p className="text-xs text-[#5C6B66] mt-0.5">
                        Satu kandang satu baris per tanggal. Membuka tanggal
                        yang sudah terisi akan memperbarui isian sebelumnya
                        (Q19: pengelola/pencatat maks. 7 hari ke belakang).
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#14201C] mb-1">
                        Tanggal Catatan (WITA)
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
                        className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3.5 py-2 text-sm font-medium text-[#14201C]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-2xl bg-[#F5F7F6] p-3.5 space-y-2">
                        <label className="block text-xs font-semibold text-[#14201C]">
                          Telur Terkumpul Hari Ini (butir) *
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={telurButir}
                            onChange={(e) => setTelurButir(e.target.value)}
                            className="w-full rounded-xl border border-[#D8DFDC] bg-white px-3 py-2 text-xl font-bold text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setTelurButir('0')}
                            className="px-3 py-2 rounded-xl bg-white border border-[#D8DFDC] text-xs font-semibold text-[#5C6B66] cursor-pointer"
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
                            className="px-3 py-2 rounded-xl bg-[#DDEFE8] text-[#1F6F5C] text-xs font-semibold cursor-pointer"
                          >
                            +1
                          </button>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#F5F7F6] p-3.5 space-y-2">
                        <label className="block text-xs font-semibold text-[#14201C]">
                          Pakan Diberikan / Habis (gram)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={50}
                            value={pakanGram}
                            onChange={(e) => setPakanGram(e.target.value)}
                            className="w-full rounded-xl border border-[#D8DFDC] bg-white px-3 py-2 text-xl font-bold text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setPakanGram('0')}
                            className="px-3 py-2 rounded-xl bg-white border border-[#D8DFDC] text-xs font-semibold text-[#5C6B66] cursor-pointer"
                          >
                            0
                          </button>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#F5F7F6] p-3.5 space-y-2">
                        <label className="block text-xs font-semibold text-[#14201C]">
                          Ayam Terlihat Sakit (ekor) *
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={ayamSakit}
                            onChange={(e) => setAyamSakit(e.target.value)}
                            className="w-full rounded-xl border border-[#D8DFDC] bg-white px-3 py-2 text-xl font-bold text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setAyamSakit('0')}
                            className="px-3 py-2 rounded-xl bg-white border border-[#D8DFDC] text-xs font-semibold text-[#5C6B66] cursor-pointer"
                          >
                            0 (Sehat)
                          </button>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#F5F7F6] p-3.5 space-y-2">
                        <label className="block text-xs font-semibold text-[#14201C]">
                          Ayam Mati (ekor) *
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={ayamMati}
                            onChange={(e) => setAyamMati(e.target.value)}
                            className="w-full rounded-xl border border-[#D8DFDC] bg-white px-3 py-2 text-xl font-bold text-[#14201C]"
                          />
                          <button
                            type="button"
                            onClick={() => setAyamMati('0')}
                            className="px-3 py-2 rounded-xl bg-white border border-[#D8DFDC] text-xs font-semibold text-[#5C6B66] cursor-pointer"
                          >
                            0 (Aman)
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#14201C] mb-1">
                        Catatan Bebas (ganti sekam, vitamin, listrik padam,
                        dsb.)
                      </label>
                      <input
                        type="text"
                        placeholder="Opsional..."
                        value={catatanProd}
                        onChange={(e) => setCatatanProd(e.target.value)}
                        className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C]"
                      />
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setBukaOpsionalProd(!bukaOpsionalProd)}
                        className="text-xs font-semibold text-[#1F6F5C] hover:underline cursor-pointer"
                      >
                        {bukaOpsionalProd
                          ? '▲ Sembunyikan field tambahan (telur retak/rusak)'
                          : '▼ Tampilkan field tambahan opsional (telur retak/rusak)'}
                      </button>
                      {bukaOpsionalProd && (
                        <div className="mt-2 w-48">
                          <label className="block text-xs text-[#5C6B66] mb-1">
                            Telur Retak / Rusak (butir)
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={telurRusak}
                            onChange={(e) => setTelurRusak(e.target.value)}
                            className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-sm text-[#14201C]"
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
                            pesan: `Catatan produksi tanggal ${tglProduksi} berhasil disimpan!`,
                          })
                          await muatUlangSnapshot()
                        })
                      }
                      className="w-full sm:w-auto bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-6 py-3 rounded-xl text-sm transition cursor-pointer"
                    >
                      Simpan Catatan Produksi Harian
                    </button>
                  </div>
                ) : (
                  <div className="lg:col-span-2 bg-white rounded-[20px] p-6 text-sm text-[#5C6B66]">
                    Anda masuk dengan peran{' '}
                    <strong className="text-[#14201C]">Pemantau / Viewer</strong>{' '}
                    sehingga hanya dapat melihat riwayat produksi tanpa mengubah
                    catatan (Modul E &amp; Q14).
                  </div>
                )}

                <div className="bg-white rounded-[20px] p-5 sm:p-6 space-y-4">
                  <h3 className="text-[17px] font-semibold text-[#14201C]">
                    Ringkasan Minggu Berjalan
                  </h3>
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-[#DDEFE8] p-4">
                      <div className="text-xs text-[#1F6F5C] font-medium">
                        Total Telur 7 Hari Terakhir
                      </div>
                      <div className="text-3xl font-bold text-[#14201C] mt-0.5">
                        {snapshot.ringkasanProduksi7Hari.totalTelur7Hari}{' '}
                        <span className="text-sm font-medium text-[#5C6B66]">
                          butir
                        </span>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#F5F7F6] p-4">
                      <div className="text-xs text-[#5C6B66]">
                        Rata-Rata Telur per Hari (7 Hari)
                      </div>
                      <div className="text-2xl font-bold text-[#14201C] mt-0.5">
                        {snapshot.ringkasanProduksi7Hari.rataTelurPerHari}{' '}
                        <span className="text-sm font-medium text-[#5C6B66]">
                          butir/hari
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5C6B66] mt-0.5">
                        Acuan uji: {ekorUji} ekor ayam petelur
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#F5F7F6] p-4">
                      <div className="text-xs text-[#5C6B66]">
                        Total Kematian Selama Masa Uji (sejak{' '}
                        {snapshot.coop.tanggal_mulai_uji ?? 'awal'})
                      </div>
                      <div className="text-2xl font-bold text-[#14201C] mt-0.5">
                        {snapshot.ringkasanProduksi7Hari.totalKematianUji}{' '}
                        <span className="text-sm font-medium text-[#5C6B66]">
                          ekor
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-[20px] p-5 space-y-3">
                <h3 className="text-[17px] font-semibold text-[#14201C]">
                  Riwayat Catatan Produksi Harian (<code>production_logs</code>)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-[13px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#D8DFDC] text-[#5C6B66]">
                        <th className="py-2 pr-3 font-medium">Tanggal</th>
                        <th className="py-2 pr-3 font-medium">Telur (butir)</th>
                        <th className="py-2 pr-3 font-medium">Rusak</th>
                        <th className="py-2 pr-3 font-medium">Pakan (g)</th>
                        <th className="py-2 pr-3 font-medium">Sakit</th>
                        <th className="py-2 pr-3 font-medium">Mati</th>
                        <th className="py-2 pr-3 font-medium">Catatan</th>
                        <th className="py-2 font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D8DFDC]/60">
                      {initialLogsProduksi.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-3 font-medium text-[#14201C] whitespace-nowrap">
                            {formatTanggalIndo(
                              l.tanggal,
                              snapshot.coop.zona_waktu
                            )}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#1F6F5C]">
                            {l.telur_butir}
                          </td>
                          <td className="py-2.5 pr-3 text-[#5C6B66]">
                            {l.telur_rusak_butir ?? 0}
                          </td>
                          <td className="py-2.5 pr-3 text-[#14201C]">
                            {l.pakan_gram ?? '—'}
                          </td>
                          <td className="py-2.5 pr-3 text-[#14201C]">
                            {l.ayam_sakit_ekor}
                          </td>
                          <td className="py-2.5 pr-3 text-[#14201C]">
                            {l.ayam_mati_ekor}
                          </td>
                          <td className="py-2.5 pr-3 text-[#5C6B66]">
                            {l.catatan ?? '—'}
                          </td>
                          <td className="py-2.5">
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
                                className="text-xs font-semibold text-[#1F6F5C] hover:underline cursor-pointer"
                              >
                                Perbaiki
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
          {/* TAB 4: ALARM & PENAUTAN TELEGRAM (MODUL D, Q15, Q16)            */}
          {/* =============================================================== */}
          {tabAktif === 'alarm' && (
            <div className="space-y-5">
              <div className="bg-white rounded-[20px] p-5 sm:p-6 space-y-4">
                <div>
                  <span className="inline-block text-[11px] font-semibold uppercase text-[#1F6F5C] bg-[#DDEFE8] px-2.5 py-0.5 rounded-full mb-1.5">
                    Keputusan 4 &amp; Q16 — Kanal Notifikasi Resmi
                  </span>
                  <h2 className="text-lg font-bold text-[#14201C]">
                    Penerima Alarm Telegram Anda
                  </h2>
                  <p className="text-xs text-[#5C6B66] mt-0.5">
                    Seluruh alarm kondisi waspada, bahaya, perangkat offline
                    &gt; 15 menit, dan pesan &ldquo;Kembali Aman&rdquo; dikirim
                    melalui Bot Telegram secara gratis (anti-spam 30 menit).
                  </p>
                </div>

                {chatIdInput && (
                  <div className="rounded-2xl bg-[#DDEFE8] p-3.5 text-xs space-y-0.5">
                    <div className="font-semibold text-[#14201C]">
                      Telegram Terhubung (Chat ID: {chatIdInput})
                    </div>
                    <div className="text-[#1F6F5C]">
                      Kode Tautan Mandiri: /start {kodeTautanTelegram} • Format
                      Lampiran B PRD aktif
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-[#F5F7F6] p-4 space-y-2.5 text-xs">
                    <div className="font-semibold text-[#14201C] text-sm">
                      Cara 1 — Tautkan Otomatis Lewat Bot <code>/start</code>
                    </div>
                    <p className="text-[#5C6B66]">
                      Klik tombol di bawah dari ponsel yang sudah terpasang
                      Telegram, lalu tekan <strong>Start</strong> di ruang chat
                      bot:
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={`https://t.me/${botUsername}?start=${kodeTautanTelegram}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-3.5 py-2 rounded-xl text-xs"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Buka @{botUsername} (/start {kodeTautanTelegram})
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
                              pesan: `Simulasi webhook /start berhasil! Chat ID ${json.chat_id} otomatis tersimpan untuk ${user.nama}.`,
                            })
                            router.refresh()
                          }
                        }}
                        className="px-3 py-2 rounded-xl border border-[#D8DFDC] bg-white hover:bg-[#DDEFE8]/40 font-medium text-[#14201C] cursor-pointer"
                      >
                        Simulasikan Webhook /start
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F5F7F6] p-4 space-y-2.5 text-xs">
                    <div className="font-semibold text-[#14201C] text-sm">
                      Cara 2 — Isi / Perbarui Chat ID Telegram Secara Manual
                    </div>
                    <p className="text-[#5C6B66]">
                      Bila saat onboarding admin membantu mencatat{' '}
                      <code>chat_id</code> peternak, masukkan angkanya di sini:
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Contoh: 100200301"
                        value={chatIdInput}
                        onChange={(e) => setChatIdInput(e.target.value)}
                        className="flex-1 rounded-xl border border-[#D8DFDC] bg-white px-3 py-2 text-sm text-[#14201C]"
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
                                pesan: 'Chat ID Telegram berhasil disimpan.',
                              })
                              router.refresh()
                            }
                          })
                        }
                        className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-4 py-2 rounded-xl cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-[20px] p-5 space-y-4">
                <h3 className="text-[17px] font-semibold text-[#14201C]">
                  Riwayat Kejadian Alarm — {snapshot.coop.nama}
                </h3>
                {snapshot.alertsTerbaru.length === 0 ? (
                  <p className="text-sm text-[#5C6B66]">
                    Belum ada kejadian alarm tercatat untuk kandang ini.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {snapshot.alertsTerbaru.map((al) => (
                      <div
                        key={al.id}
                        className={`rounded-2xl border p-4 space-y-2 ${
                          al.selesai_pada === null
                            ? al.level === 'bahaya'
                              ? 'bg-[#FBE9E4] border-[#B91C1C]/40'
                              : 'bg-[#FEF3C7] border-[#E59824]/40'
                            : 'bg-[#F5F7F6] border-[#D8DFDC]/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-semibold uppercase ${
                                al.level === 'bahaya'
                                  ? 'bg-[#B91C1C] text-white'
                                  : 'bg-[#E59824] text-[#14201C]'
                              }`}
                            >
                              {al.level}
                            </span>
                            <span className="font-semibold text-[#14201C] text-sm capitalize">
                              Parameter: {al.parameter.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-[#5C6B66]">
                            Mulai:{' '}
                            <strong className="text-[#14201C]">
                              {formatWaktuWita(
                                al.dibuat_pada,
                                snapshot.coop.zona_waktu
                              )}
                            </strong>{' '}
                            •{' '}
                            {al.selesai_pada ? (
                              <span className="text-[#1F6F5C] font-semibold">
                                Selesai:{' '}
                                {formatWaktuWita(
                                  al.selesai_pada,
                                  snapshot.coop.zona_waktu
                                )}
                              </span>
                            ) : (
                              <span className="text-[#B91C1C] font-bold">
                                MASIH BERLANGSUNG
                              </span>
                            )}
                          </div>
                        </div>
                        <pre className="whitespace-pre-wrap font-mono text-xs bg-white p-3 rounded-xl border border-[#D8DFDC]/80 text-[#14201C]">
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
          {/* TAB 5: EKSPOR DATA & LAPORAN EVALUASI (MODUL H)                 */}
          {/* =============================================================== */}
          {tabAktif === 'evaluasi' && (
            <div className="space-y-5">
              <div className="bg-white rounded-[20px] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#14201C]">
                      Ekspor CSV &amp; Laporan Ringkas Evaluasi —{' '}
                      {snapshot.coop.nama}
                    </h2>
                    <p className="text-xs text-[#5C6B66] mt-0.5">
                      Menghasilkan file CSV berheader Bahasa Indonesia jelas
                      beserta satuan (UTF-8 BOM), siap dibuka di Excel /
                      Spreadsheet untuk lampiran Dokumen Evaluasi SMART Goal.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div>
                      <label className="block text-[11px] text-[#5C6B66]">
                        Dari Tanggal
                      </label>
                      <input
                        type="date"
                        value={evalDari}
                        onChange={(e) => setEvalDari(e.target.value)}
                        className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-1.5 font-medium text-[#14201C]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#5C6B66]">
                        Sampai Tanggal
                      </label>
                      <input
                        type="date"
                        value={evalSampai}
                        onChange={(e) => setEvalSampai(e.target.value)}
                        className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-1.5 font-medium text-[#14201C]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                  {(
                    [
                      {
                        jenis: 'ringkasan-harian',
                        judul: '1. CSV Ringkasan Bacaan Harian',
                        ket: 'suhu_rata2_c, suhu_maks_c, kelembaban_rata2_pct, gas_mq_rata2',
                      },
                      {
                        jenis: 'produksi',
                        judul: '2. CSV Catatan Produksi Harian',
                        ket: 'telur_butir, pakan_gram, ayam_sakit_ekor, ayam_mati_ekor',
                      },
                      {
                        jenis: 'alarm',
                        judul: '3. CSV Daftar Kejadian Alarm',
                        ket: 'parameter, level, nilai_saat_kejadian, durasi_menit',
                      },
                      {
                        jenis: 'perintah-kontrol',
                        judul: '4. CSV Riwayat Perintah Kontrol',
                        ket: 'jenis_aktuator, perintah, sumber, pelaku, alasan',
                      },
                      {
                        jenis: 'bacaan-mentah',
                        judul: '5. Cadangan Penuh Bacaan Mentah',
                        ket: 'Seluruh baris sensor_readings (cadangan wajib Bab 7.3 & 11)',
                      },
                    ] as const
                  ).map((item) => (
                    <a
                      key={item.jenis}
                      href={`/api/export/${item.jenis}?coop_id=${snapshot.coop.id}&dari=${evalDari}&sampai=${evalSampai}`}
                      className="rounded-2xl border border-[#D8DFDC]/80 hover:border-[#1F6F5C] bg-[#F5F7F6] hover:bg-[#DDEFE8]/50 p-4 flex items-start justify-between gap-2 transition group"
                    >
                      <div>
                        <div className="font-semibold text-xs sm:text-sm text-[#14201C] group-hover:text-[#1F6F5C]">
                          {item.judul}
                        </div>
                        <div className="text-[11px] text-[#5C6B66] mt-0.5 font-mono">
                          {item.ket}
                        </div>
                      </div>
                      <Download className="w-4 h-4 text-[#1F6F5C] shrink-0 mt-0.5" />
                    </a>
                  ))}
                </div>
              </div>

              <div
                id="laporan-ringkas"
                className="bg-white rounded-[20px] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[17px] font-semibold text-[#14201C]">
                      Laporan Ringkas Evaluasi ({evalDari} s/d {evalSampai})
                    </h3>
                    <p className="text-xs text-[#5C6B66] mt-0.5">
                      Memisahkan dengan tegas{' '}
                      <strong className="text-[#14201C]">
                        Jumlah Ayam Uji Resmi ({ringkasanEvaluasi.ekorUji} ekor)
                      </strong>{' '}
                      dan{' '}
                      <strong className="text-[#14201C]">
                        Kapasitas Fisik Kandang (
                        {ringkasanEvaluasi.ekorKapasitas} ekor)
                      </strong>{' '}
                      agar kesimpulan produksi per ekor tidak tertukar.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 border border-[#D8DFDC] bg-white hover:bg-[#F5F7F6] text-[#14201C] font-semibold text-xs px-3.5 py-2.5 rounded-xl shrink-0 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Cetak
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const teks = [
                        `LAPORAN RINGKAS EVALUASI SMART COOP KASUBI`,
                        `Kandang: ${snapshot.coop.nama} (${snapshot.coop.lokasi ?? '-'})`,
                        `Periode: ${evalDari} s/d ${evalSampai} (${ringkasanEvaluasi.jumlahHariTercatat} hari catatan produksi)`,
                        `Populasi Uji Resmi (SMART Goal): ${ringkasanEvaluasi.ekorUji} ekor (Kapasitas fisik kandang: ${ringkasanEvaluasi.ekorKapasitas} ekor)`,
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
                        pesan:
                          'Ringkasan evaluasi berhasil disalin ke clipboard! Siap ditempel ke dokumen evaluasi.',
                      })
                    }}
                    className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold text-xs px-3.5 py-2.5 rounded-xl shrink-0 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Ringkasan ke Dokumen Evaluasi
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-[#F5F7F6] p-4">
                    <div className="text-xs text-[#5C6B66]">
                      Suhu Rata-Rata / Puncak
                    </div>
                    <div className="text-xl font-bold text-[#14201C] mt-1">
                      {formatAngka(ringkasanEvaluasi.suhuRataPeriode, 1)}°C{' '}
                      <span className="text-xs font-medium text-[#5C6B66]">
                        (Maks{' '}
                        {formatAngka(ringkasanEvaluasi.suhuPuncakPeriode, 1)}°C)
                      </span>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#DDEFE8] p-4">
                    <div className="text-xs text-[#1F6F5C] font-medium">
                      Total Telur
                    </div>
                    <div className="text-xl font-bold text-[#14201C] mt-1">
                      {ringkasanEvaluasi.totalTelur} butir
                    </div>
                    <div className="text-[11px] text-[#5C6B66]">
                      Rata-rata {ringkasanEvaluasi.rataTelurHarian} butir/hari
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F5F7F6] p-4">
                    <div className="text-xs text-[#5C6B66]">
                      Hen-Day ({ringkasanEvaluasi.ekorUji} Ekor Uji)
                    </div>
                    <div className="text-xl font-bold text-[#14201C] mt-1">
                      {ringkasanEvaluasi.henDayUjiPct}%
                    </div>
                    <div className="text-[11px] text-[#5C6B66]">
                      ({ringkasanEvaluasi.henDayKapasitasPct}% thd kapasitas{' '}
                      {ringkasanEvaluasi.ekorKapasitas} ekor)
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F5F7F6] p-4">
                    <div className="text-xs text-[#5C6B66]">
                      Total Pakan &amp; Mortalitas
                    </div>
                    <div className="text-xl font-bold text-[#14201C] mt-1">
                      {(ringkasanEvaluasi.totalPakanGram / 1000).toFixed(2)} kg
                    </div>
                    <div className="text-[11px] text-[#5C6B66]">
                      Mati: {ringkasanEvaluasi.totalMati} ekor (
                      {ringkasanEvaluasi.mortalitasPct}%)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 6: PENGATURAN ADMIN & SIMULATOR (MODUL F)                   */}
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

function DonutStatusAktuator({
  actuators,
  perintahMenunggu,
}: {
  actuators: ActuatorState[]
  perintahMenunggu: {
    jenis_aktuator: string
    nomor_unit: number
  }[]
}) {
  const unitList = actuators.length > 0 ? actuators : []
  const r = 46
  const keliling = 2 * Math.PI * r
  const total = Math.max(1, unitList.length)
  const celah = unitList.length > 1 ? 6 : 0
  const panjangSegmen = Math.max(8, keliling / total - celah)

  return (
    <svg
      viewBox="0 0 128 128"
      className="w-[132px] h-[132px] -rotate-90"
      aria-label="Ring status aktuator"
    >
      {unitList.length === 0 ? (
        <circle
          cx="64"
          cy="64"
          r={r}
          fill="none"
          stroke="#D8DFDC"
          strokeWidth="18"
        />
      ) : (
        unitList.map((act, idx) => {
          const pending = perintahMenunggu.some(
            (c) =>
              c.jenis_aktuator === act.jenis_aktuator &&
              c.nomor_unit === act.nomor_unit
          )
          const strokeColor = pending
            ? '#E59824'
            : act.menyala
              ? '#1F6F5C'
              : idx % 3 === 1
                ? '#E59824'
                : idx % 3 === 2
                  ? '#6FB09B'
                  : '#1F6F5C'
          const offset = -(idx * (keliling / total))
          return (
            <circle
              key={act.id}
              cx="64"
              cy="64"
              r={r}
              fill="none"
              stroke={strokeColor}
              strokeWidth="18"
              strokeDasharray={`${panjangSegmen} ${keliling - panjangSegmen}`}
              strokeDashoffset={offset}
            />
          )
        })
      )}
    </svg>
  )
}
