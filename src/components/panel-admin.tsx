'use client'

import { useState, useTransition } from 'react'
import {
  Activity,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Users,
  WifiOff,
  Wrench,
} from 'lucide-react'
import {
  aksiAdminAturAksesKandang,
  aksiAdminKelolaPerangkat,
  aksiAdminSimpanAktuator,
  aksiAdminSimpanKandang,
  aksiAdminSimpanPengguna,
  aksiAdminSimpanThreshold,
  aksiAdminSimpanWorkshop,
  aksiAdminUbahKehadiran,
  aksiSimulasiStatusOfflinePerangkat,
} from '@/app/actions'
import {
  ActuatorState,
  AktuatorJenis,
  AuditLog,
  Coop,
  CoopMember,
  CoopStatus,
  Device,
  HadirStatus,
  PeranKandang,
  ThresholdRule,
  UserProfile,
  UserRole,
  Workshop,
  WorkshopRegistration,
  WorkshopStatus,
} from '@/lib/types'
import { formatWaktuWita } from '@/lib/waktu'

interface AdminDataProps {
  coopAktif: Coop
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
  }
  onRefreshData: () => Promise<void>
}

export function PanelAdminKasubi({
  coopAktif,
  adminData,
  onRefreshData,
}: AdminDataProps) {
  const [subTab, setSubTab] = useState<
    | 'simulasi'
    | 'ambang'
    | 'kandang_perangkat'
    | 'pengguna'
    | 'workshop'
    | 'audit'
  >('simulasi')
  const [isPending, startTransition] = useTransition()
  const [pesanSukses, setPesanSukses] = useState<string | null>(null)
  const [pesanError, setPesanError] = useState<string | null>(null)
  const [tokenBaruTampil, setTokenBaruTampil] = useState<{
    namaPerangkat: string
    token: string
  } | null>(null)

  const perangkatKandang = adminData.devices.filter(
    (d) => d.coop_id === coopAktif.id
  )
  const [simDeviceId, setSimDeviceId] = useState<string>(
    perangkatKandang[0]?.id ?? adminData.devices[0]?.id ?? ''
  )
  const [simSuhu, setSimSuhu] = useState('29.2')
  const [simSuhuTanah, setSimSuhuTanah] = useState('27.8')
  const [simKelembaban, setSimKelembaban] = useState('69.5')
  const [simGas, setSimGas] = useState('330')
  const [simNullGas, setSimNullGas] = useState(false)
  const [simBufferLama, setSimBufferLama] = useState(false)
  const [simLewatiDurasi, setSimLewatiDurasi] = useState(true)
  const [simAutoAck, setSimAutoAck] = useState(true)
  const [hasilSimulasi, setHasilSimulasi] = useState<string | null>(null)

  const [namaKandangBaru, setNamaKandangBaru] = useState('')
  const [lokasiKandangBaru, setLokasiKandangBaru] = useState('')
  const [kapasitasBaru, setKapasitasBaru] = useState('12')
  const [jumlahUjiBaru, setJumlahUjiBaru] = useState('6')
  const [statusKandangBaru, setStatusKandangBaru] =
    useState<CoopStatus>('pilot')
  const [mulaiUjiBaru, setMulaiUjiBaru] = useState('2026-11-13')

  const [namaDeviceBaru, setNamaDeviceBaru] = useState('')
  const [firmwareBaru, setFirmwareBaru] = useState('v1.1.0-esp32')

  const [jenisAktBaru, setJenisAktBaru] = useState<AktuatorJenis>('exhaust')
  const [unitAktBaru, setUnitAktBaru] = useState('1')
  const [namaAktBaru, setNamaAktBaru] = useState('')
  const [durasiPompaBaru, setDurasiPompaBaru] = useState('15')

  const [namaUserBaru, setNamaUserBaru] = useState('')
  const [emailUserBaru, setEmailUserBaru] = useState('')
  const [passSementaraBaru, setPassSementaraBaru] = useState('kasubi123')
  const [roleUserBaru, setRoleUserBaru] = useState<UserRole>('peternak')
  const [tgUserBaru, setTgUserBaru] = useState('')
  const [coopAksesBaru, setCoopAksesBaru] = useState(coopAktif.id)
  const [peranKandangBaru, setPeranKandangBaru] =
    useState<PeranKandang>('pengelola')
  const [terimaAlarmBaru, setTerimaAlarmBaru] = useState(true)

  const wsUtama = adminData.workshops[0]
  const wsId = wsUtama?.id ?? ''
  const [wsJudul, setWsJudul] = useState(wsUtama?.judul ?? '')
  const [wsDeskripsi, setWsDeskripsi] = useState(wsUtama?.deskripsi ?? '')
  const [wsLokasi, setWsLokasi] = useState(wsUtama?.lokasi ?? '')
  const [wsKuota, setWsKuota] = useState(String(wsUtama?.kuota ?? 15))
  const [wsStatus, setWsStatus] = useState<WorkshopStatus>(
    wsUtama?.status ?? 'buka'
  )

  function resetNotif() {
    setPesanSukses(null)
    setPesanError(null)
  }

  async function kirimSimulasiBacaan(preset?: {
    suhu: number
    kelembaban: number
    gas: number | null
  }) {
    resetNotif()
    setHasilSimulasi(null)
    const targetDevice =
      simDeviceId || perangkatKandang[0]?.id || adminData.devices[0]?.id
    if (!targetDevice) {
      setPesanError('Belum ada perangkat terdaftar di kandang ini')
      return
    }

    const suhu = preset ? preset.suhu : Number(simSuhu)
    const kelembaban = preset ? preset.kelembaban : Number(simKelembaban)
    const gas = preset
      ? preset.gas
      : simNullGas
        ? null
        : Number(simGas)

    const dibacaPada = simBufferLama
      ? new Date(Date.now() - 25 * 60 * 1000).toISOString()
      : new Date().toISOString()

    const res = await fetch('/api/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device_id: targetDevice,
        dibaca_pada: dibacaPada,
        suhu_c: suhu,
        suhu_tanah_c: Number((suhu - 1.5).toFixed(1)),
        kelembaban_pct: kelembaban,
        gas_nilai: gas,
        rssi_wifi: -62,
        lewati_durasi_minimum: simLewatiDurasi,
        langsung_konfirmasi_otomatis: simAutoAck,
      }),
    })
    const json = await res.json()
    if (!res.ok || !json.ok) {
      setPesanError(json.error ?? 'Gagal mengirim simulasi bacaan')
      return
    }
    setHasilSimulasi(JSON.stringify(json, null, 2))
    setPesanSukses(
      `Payload diproses: Reading #${json.reading_id} (${json.alarm_dipicu?.length ?? 0} alarm, ${json.perintah_otomatis?.length ?? 0} perintah otomatis)`
    )
    await onRefreshData()
  }

  const thresholdsKandangIni = adminData.thresholds.filter(
    (t) => t.coop_id === coopAktif.id
  )
  const actuatorsKandangIni = adminData.actuators.filter(
    (a) => a.coop_id === coopAktif.id
  )

  return (
    <div className="space-y-5">
      {/* Sub-navigasi Panel Admin */}
      <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-2 flex flex-wrap gap-1.5">
        {(
          [
            {
              id: 'simulasi',
              label: 'Simulator IoT',
              icon: Activity,
            },
            {
              id: 'ambang',
              label: 'Ambang batas',
              icon: Sliders,
            },
            {
              id: 'kandang_perangkat',
              label: 'Kandang & ESP32',
              icon: Cpu,
            },
            {
              id: 'pengguna',
              label: 'Pengguna & akses',
              icon: Users,
            },
            {
              id: 'workshop',
              label: 'Workshop',
              icon: Wrench,
            },
            {
              id: 'audit',
              label: 'Log audit & cron',
              icon: KeyRound,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon
          const aktif = subTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                resetNotif()
                setSubTab(tab.id)
              }}
              className={`inline-flex items-center gap-2 h-9 px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors duration-150 cursor-pointer ${
                aktif
                  ? 'bg-[#E6F2EE] text-[#1F6F5C]'
                  : 'text-[#515E59] hover:bg-[#F6F7F6] hover:text-[#14201C]'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.5} />
              {tab.label}
            </button>
          )
        })}
      </div>

      {pesanSukses && (
        <div className="rounded-xl bg-[#E6F2EE] border border-[#1F6F5C]/25 px-4 py-3 text-xs sm:text-sm text-[#14201C] flex items-center gap-2">
          <CheckCircle2
            className="w-4 h-4 text-[#1F6F5C] shrink-0"
            strokeWidth={1.5}
          />
          <span>{pesanSukses}</span>
        </div>
      )}

      {pesanError && (
        <div className="rounded-xl bg-[#FCECE8] border border-[#B91C1C]/25 px-4 py-3 text-xs sm:text-sm text-[#B91C1C] flex items-center gap-2">
          <ShieldAlert
            className="w-4 h-4 text-[#B91C1C] shrink-0"
            strokeWidth={1.5}
          />
          <span>{pesanError}</span>
        </div>
      )}

      {/* 1. SUB-TAB SIMULATOR IOT */}
      {subTab === 'simulasi' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <div className="text-xs text-[#6F7C77]">Pengujian perangkat</div>
              <h3 className="text-lg font-medium text-[#14201C]">
                Simulator payload ESP32 — {coopAktif.nama}
              </h3>
              <p className="text-xs text-[#515E59] leading-relaxed">
                Mengirim payload JSON ke{' '}
                <code className="bg-[#F6F7F6] px-1.5 py-0.5 rounded font-mono text-[#14201C]">
                  POST /api/readings
                </code>{' '}
                untuk menguji grafik, otomasi kipas dan exhaust, serta alarm
                Telegram.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#14201C]">
                Skenario cepat
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    kirimSimulasiBacaan({
                      suhu: 28.9,
                      kelembaban: 68.5,
                      gas: 320,
                    })
                  }
                  className="px-3 py-2.5 rounded-xl text-xs font-medium bg-[#E6F2EE]/70 text-[#14201C] border border-[#1F6F5C]/20 hover:bg-[#E6F2EE] text-left transition-colors duration-150 cursor-pointer"
                >
                  Kondisi aman
                  <span className="block font-mono text-[11px] tabular-nums font-normal text-[#1F6F5C] mt-0.5">
                    28,9 °C · 68,5% · MQ 320
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    kirimSimulasiBacaan({
                      suhu: 30.8,
                      kelembaban: 72.0,
                      gas: 430,
                    })
                  }
                  className="px-3 py-2.5 rounded-xl text-xs font-medium bg-[#FEF7E6] text-[#A16207] border border-[#D97706]/25 hover:bg-[#FDECC8] text-left transition-colors duration-150 cursor-pointer"
                >
                  Picu waspada
                  <span className="block font-mono text-[11px] tabular-nums font-normal text-[#A16207] mt-0.5">
                    30,8 °C · MQ 430
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    kirimSimulasiBacaan({
                      suhu: 33.4,
                      kelembaban: 74.0,
                      gas: 590,
                    })
                  }
                  className="px-3 py-2.5 rounded-xl text-xs font-medium bg-[#FCECE8] text-[#B91C1C] border border-[#B91C1C]/25 hover:bg-[#F8DDD6] text-left transition-colors duration-150 cursor-pointer"
                >
                  Picu bahaya + kipas
                  <span className="block font-mono text-[11px] tabular-nums font-normal text-[#B91C1C] mt-0.5">
                    33,4 °C · MQ 590
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#14201C]/[0.08]">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Perangkat ESP32 pengirim
                </label>
                <select
                  value={simDeviceId}
                  onChange={(e) => setSimDeviceId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-xs sm:text-sm text-[#14201C]"
                >
                  {perangkatKandang.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nama} ({d.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Suhu udara DHT22 (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={simSuhu}
                  onChange={(e) => setSimSuhu(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Suhu DS18B20 (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={simSuhuTanah}
                  onChange={(e) => setSimSuhuTanah(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Kelembaban DHT22 (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={simKelembaban}
                  onChange={(e) => setSimKelembaban(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Nilai sensor MQ
                </label>
                <input
                  type="number"
                  disabled={simNullGas}
                  value={simGas}
                  onChange={(e) => setSimGas(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C] disabled:opacity-50"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs text-[#515E59]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simLewatiDurasi}
                  onChange={(e) => setSimLewatiDurasi(e.target.checked)}
                />
                <span>
                  Langsung picu alarm atau histeresis tanpa menunggu durasi
                  minimum
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simAutoAck}
                  onChange={(e) => setSimAutoAck(e.target.checked)}
                />
                <span>
                  Otomatis konfirmasi (<code className="font-mono">ack</code>)
                  perintah kontrol dari ESP32
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simNullGas}
                  onChange={(e) => setSimNullGas(e.target.checked)}
                />
                <span>
                  Simulasikan sensor MQ gagal baca (
                  <code className="font-mono">gas_nilai: null</code>)
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simBufferLama}
                  onChange={(e) => setSimBufferLama(e.target.checked)}
                />
                <span>
                  Simulasikan kirim ulang buffer WiFi putus (25 menit lalu)
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => kirimSimulasiBacaan()}
                className="h-10 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-4 rounded-lg text-sm transition-colors duration-150 cursor-pointer"
              >
                Kirim payload sensor
              </button>
              <button
                type="button"
                onClick={() =>
                  startTransition(async () => {
                    resetNotif()
                    await aksiSimulasiStatusOfflinePerangkat(coopAktif.id, true)
                    await fetch('/api/cron/offline-check', { method: 'POST' })
                    setPesanSukses(
                      'Perangkat disimulasikan offline lebih dari 15 menit dan alarm offline tercatat'
                    )
                    await onRefreshData()
                  })
                }
                disabled={isPending}
                className="inline-flex items-center gap-1.5 h-10 bg-[#FEF7E6] hover:bg-[#FDECC8] text-[#A16207] border border-[#D97706]/25 font-medium px-3.5 rounded-lg text-xs sm:text-sm transition-colors duration-150 cursor-pointer"
              >
                <WifiOff className="w-4 h-4" strokeWidth={1.5} />
                Uji perangkat offline
              </button>
            </div>
          </div>

          {/* Kontrak Protokol & Respons JSON */}
          <div className="bg-[#14201C] text-[#EDEDED] rounded-2xl p-5 sm:p-6 space-y-4 text-xs font-mono">
            <div className="space-y-1 font-sans">
              <div className="text-[#6FB09B] font-medium text-sm">
                Kontrak protokol firmware ESP32
              </div>
              <p className="text-[#A1A1A6] text-xs leading-relaxed">
                Topik MQTT dan endpoint HTTP cadangan memakai skema payload JSON
                yang identik.
              </p>
            </div>

            <div className="bg-black/30 p-4 rounded-xl border border-white/[0.08] space-y-1 overflow-x-auto text-[#EDEDED]">
              <div className="text-[#6FB09B]"># Topik MQTT</div>
              <div>
                kasubi/coop/{coopAktif.id}/device/
                {perangkatKandang[0]?.id ?? '{device_id}'}/readings
              </div>
              <div>
                kasubi/coop/{coopAktif.id}/device/
                {perangkatKandang[0]?.id ?? '{device_id}'}/commands
              </div>
              <div className="text-[#6FB09B] pt-2"># Endpoint HTTP cadangan</div>
              <div>POST /api/readings (Header: x-device-token: ...)</div>
              <div>
                GET /api/commands/pending?device_id=
                {perangkatKandang[0]?.id ?? '{device_id}'}
              </div>
              <div>POST /api/commands/ack</div>
              <div>POST /api/device/status</div>
            </div>

            {hasilSimulasi && (
              <div className="space-y-1.5">
                <div className="text-[#6FB09B] font-medium font-sans text-xs">
                  Respons terakhir server
                </div>
                <pre className="bg-black/30 p-4 rounded-xl border border-white/[0.08] overflow-x-auto text-[11px] text-[#EDEDED]">
                  {hasilSimulasi}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. SUB-TAB AMBANG BATAS */}
      {subTab === 'ambang' && (
        <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 sm:p-6 space-y-5">
          <div className="space-y-0.5">
            <h3 className="text-lg font-medium text-[#14201C]">
              Pengaturan ambang batas &amp; otomasi — {coopAktif.nama}
            </h3>
            <p className="text-xs text-[#515E59] leading-relaxed">
              Durasi waspada dan bahaya diatur terpisah. Aksi otomatis menyala
              pada level bahaya dan mati setelah kembali aman selama durasi
              histeresis.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {thresholdsKandangIni.map((rule) => (
              <ThresholdRuleEditorCard
                key={rule.id}
                rule={rule}
                onSaved={async (msg) => {
                  setPesanSukses(msg)
                  await onRefreshData()
                }}
                onError={(err) => setPesanError(err)}
              />
            ))}
          </div>
        </div>
      )}

      {/* 3. SUB-TAB KANDANG, PERANGKAT ESP32 & UNIT AKTUATOR */}
      {subTab === 'kandang_perangkat' && (
        <div className="space-y-5">
          {tokenBaruTampil && (
            <div className="rounded-2xl bg-[#FEF7E6] border border-[#D97706]/35 p-4 space-y-2.5">
              <div className="text-sm font-medium text-[#A16207] flex items-center justify-between gap-2">
                <span>
                  Token rahasia perangkat {tokenBaruTampil.namaPerangkat} (salin
                  sekarang)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(tokenBaruTampil.token)
                    setPesanSukses('Token perangkat disalin ke papan klip')
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 bg-[#A16207] text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Salin token
                </button>
              </div>
              <p className="text-xs text-[#515E59]">
                Database hanya menyimpan hash SHA-256. Token asli hanya
                ditampilkan satu kali:
              </p>
              <code className="block bg-white border border-[#D97706]/30 rounded-lg px-3 py-2 font-mono text-xs sm:text-sm text-[#14201C] break-all">
                {tokenBaruTampil.token}
              </code>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
              <h3 className="text-base font-medium text-[#14201C]">
                Perangkat ESP32 di {coopAktif.nama}
              </h3>
              <div className="space-y-3">
                {perangkatKandang.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-medium text-[#14201C] text-sm flex items-center gap-2">
                        <span>{d.nama}</span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-normal ${
                            d.token_aktif ? 'text-[#1F6F5C]' : 'text-[#B91C1C]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              d.token_aktif ? 'bg-[#1F6F5C]' : 'bg-[#B91C1C]'
                            }`}
                          />
                          {d.token_aktif ? 'Aktif' : 'Dicabut'}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-[#6F7C77] truncate">
                        UUID: {d.id}
                      </div>
                      <div className="font-mono text-[11px] text-[#515E59]">
                        Firmware {d.versi_firmware ?? '—'} · Kirim terakhir{' '}
                        {formatWaktuWita(d.terakhir_kirim_pada)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          startTransition(async () => {
                            resetNotif()
                            const res = await aksiAdminKelolaPerangkat({
                              deviceId: d.id,
                              coopId: d.coop_id,
                              nama: d.nama,
                              versiFirmware: d.versi_firmware,
                            })
                            if (res.ok && res.tokenAsli) {
                              setTokenBaruTampil({
                                namaPerangkat: d.nama,
                                token: res.tokenAsli,
                              })
                              await onRefreshData()
                            } else {
                              setPesanError(res.error ?? 'Gagal')
                            }
                          })
                        }
                        className="h-8 px-3 rounded-lg bg-white border border-[#14201C]/[0.10] hover:bg-[#EFF2F0] font-medium text-[#14201C] cursor-pointer"
                      >
                        Putar token
                      </button>
                      {d.token_aktif && (
                        <button
                          type="button"
                          onClick={() =>
                            startTransition(async () => {
                              resetNotif()
                              const res = await aksiAdminKelolaPerangkat({
                                deviceId: d.id,
                                coopId: d.coop_id,
                                nama: d.nama,
                                cabutSaja: true,
                              })
                              if (res.ok) {
                                setPesanSukses(`Token ${d.nama} dicabut`)
                                await onRefreshData()
                              }
                            })
                          }
                          className="h-8 px-3 rounded-lg bg-[#FCECE8] hover:bg-[#F8DDD6] font-medium text-[#B91C1C] cursor-pointer"
                        >
                          Cabut
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[#14201C]/[0.08] space-y-3">
                <div className="text-xs font-medium text-[#14201C]">
                  Daftarkan ESP32 baru
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nama perangkat (mis. ESP32 Prototipe 02)"
                    value={namaDeviceBaru}
                    onChange={(e) => setNamaDeviceBaru(e.target.value)}
                    className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-xs sm:text-sm text-[#14201C]"
                  />
                  <input
                    type="text"
                    placeholder="Versi firmware (mis. v1.1.0)"
                    value={firmwareBaru}
                    onChange={(e) => setFirmwareBaru(e.target.value)}
                    className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-xs sm:text-sm text-[#14201C]"
                  />
                </div>
                <button
                  type="button"
                  disabled={!namaDeviceBaru.trim() || isPending}
                  onClick={() =>
                    startTransition(async () => {
                      resetNotif()
                      const res = await aksiAdminKelolaPerangkat({
                        coopId: coopAktif.id,
                        nama: namaDeviceBaru,
                        versiFirmware: firmwareBaru,
                      })
                      if (res.ok && res.tokenAsli) {
                        setTokenBaruTampil({
                          namaPerangkat: namaDeviceBaru,
                          token: res.tokenAsli,
                        })
                        setNamaDeviceBaru('')
                        await onRefreshData()
                      } else {
                        setPesanError(res.error ?? 'Gagal')
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 h-9 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-4 rounded-lg text-xs disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  Daftarkan perangkat &amp; buat token
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
              <div className="space-y-0.5">
                <h3 className="text-base font-medium text-[#14201C]">
                  Unit aktuator — {coopAktif.nama}
                </h3>
                <p className="text-xs text-[#515E59]">
                  Jenis dan jumlah unit aktuator diatur per kandang. Pompa
                  memiliki batas waktu nyala otomatis mati.
                </p>
              </div>

              <div className="space-y-2">
                {actuatorsKandangIni.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-medium text-[#14201C] text-sm">
                        {a.nama ?? `${a.jenis_aktuator} #${a.nomor_unit}`}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-[#6F7C77]">
                        {a.jenis_aktuator} · unit {a.nomor_unit}
                      </span>
                      {a.jenis_aktuator === 'pompa' && (
                        <div className="text-[#1F6F5C] mt-0.5">
                          Batas nyala otomatis mati:{' '}
                          <span className="font-mono">
                            {a.durasi_maks_menit ?? 15} menit
                          </span>
                        </div>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs ${
                        a.aktif ? 'text-[#1F6F5C]' : 'text-[#6F7C77]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          a.aktif ? 'bg-[#1F6F5C]' : 'bg-[#BCC5C1]'
                        }`}
                      />
                      {a.aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[#14201C]/[0.08] space-y-3">
                <div className="text-xs font-medium text-[#14201C]">
                  Tambah atau perbarui unit aktuator
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    value={jenisAktBaru}
                    onChange={(e) =>
                      setJenisAktBaru(e.target.value as AktuatorJenis)
                    }
                    className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-2.5 text-xs sm:text-sm text-[#14201C]"
                  >
                    <option value="kipas">Kipas</option>
                    <option value="exhaust">Exhaust Fan</option>
                    <option value="pompa">Pompa Air</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={unitAktBaru}
                    onChange={(e) => setUnitAktBaru(e.target.value)}
                    placeholder="Unit"
                    className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-2.5 font-mono text-xs sm:text-sm tabular-nums text-[#14201C]"
                  />
                  <input
                    type="text"
                    value={namaAktBaru}
                    onChange={(e) => setNamaAktBaru(e.target.value)}
                    placeholder="Nama tampilan"
                    className="col-span-2 h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-xs sm:text-sm text-[#14201C]"
                  />
                </div>
                {jenisAktBaru === 'pompa' && (
                  <div>
                    <label className="block text-xs text-[#515E59] mb-1">
                      Batas waktu nyala sebelum mati otomatis (menit)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={durasiPompaBaru}
                      onChange={(e) => setDurasiPompaBaru(e.target.value)}
                      className="w-36 h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                    />
                  </div>
                )}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      resetNotif()
                      const res = await aksiAdminSimpanAktuator({
                        coopId: coopAktif.id,
                        jenisAktuator: jenisAktBaru,
                        nomorUnit: Number(unitAktBaru) || 1,
                        nama: namaAktBaru || null,
                        durasiMaksMenit:
                          jenisAktBaru === 'pompa'
                            ? Number(durasiPompaBaru) || 15
                            : null,
                      })
                      if (res.ok) {
                        setPesanSukses('Unit aktuator tersimpan')
                        setNamaAktBaru('')
                        await onRefreshData()
                      } else {
                        setPesanError(res.error ?? 'Gagal')
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 h-9 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-4 rounded-lg text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  Simpan unit aktuator
                </button>
              </div>
            </div>
          </div>

          {/* Daftar & Tambah Kandang */}
          <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
            <h3 className="text-base font-medium text-[#14201C]">
              Daftar kandang rumah tangga
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {adminData.coops.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm text-[#14201C]">
                      {c.nama}
                    </span>
                    <span className="font-mono text-[11px] text-[#1F6F5C] capitalize">
                      {c.status}
                    </span>
                  </div>
                  <div className="text-[#515E59]">{c.lokasi ?? '—'}</div>
                  <div className="font-mono text-[11px] tabular-nums text-[#14201C]">
                    Kapasitas {c.kapasitas_ekor} ekor · Uji{' '}
                    {c.jumlah_uji_ekor ?? 6} ekor ·{' '}
                    {c.ukuran_kandang ?? '2 × 2 × 4 m'}
                  </div>
                  <div className="font-mono text-[11px] text-[#6F7C77]">
                    Mulai uji: {c.tanggal_mulai_uji ?? '—'}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#14201C]/[0.08] space-y-3">
              <div className="text-xs font-medium text-[#14201C]">
                Tambah kandang baru
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Nama kandang (mis. Smart Coop Pilot 02)"
                  value={namaKandangBaru}
                  onChange={(e) => setNamaKandangBaru(e.target.value)}
                  className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-xs sm:text-sm text-[#14201C]"
                />
                <input
                  type="text"
                  placeholder="Lokasi desa / kecamatan"
                  value={lokasiKandangBaru}
                  onChange={(e) => setLokasiKandangBaru(e.target.value)}
                  className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-xs sm:text-sm text-[#14201C]"
                />
                <select
                  value={statusKandangBaru}
                  onChange={(e) =>
                    setStatusKandangBaru(e.target.value as CoopStatus)
                  }
                  className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-xs sm:text-sm text-[#14201C]"
                >
                  <option value="prototipe">Prototipe</option>
                  <option value="pilot">Pilot</option>
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
                <div>
                  <label className="block text-[11px] text-[#6F7C77] mb-1">
                    Kapasitas fisik (ekor)
                  </label>
                  <input
                    type="number"
                    value={kapasitasBaru}
                    onChange={(e) => setKapasitasBaru(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#6F7C77] mb-1">
                    Jumlah ayam uji resmi (ekor)
                  </label>
                  <input
                    type="number"
                    value={jumlahUjiBaru}
                    onChange={(e) => setJumlahUjiBaru(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#6F7C77] mb-1">
                    Tanggal mulai uji
                  </label>
                  <input
                    type="date"
                    value={mulaiUjiBaru}
                    onChange={(e) => setMulaiUjiBaru(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-sm tabular-nums text-[#14201C]"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={!namaKandangBaru.trim() || isPending}
                onClick={() =>
                  startTransition(async () => {
                    resetNotif()
                    const res = await aksiAdminSimpanKandang({
                      nama: namaKandangBaru,
                      lokasi: lokasiKandangBaru,
                      kapasitas_ekor: Number(kapasitasBaru) || 12,
                      jumlah_uji_ekor: Number(jumlahUjiBaru) || 6,
                      status: statusKandangBaru,
                      tanggal_mulai_uji: mulaiUjiBaru || null,
                    })
                    if (res.ok) {
                      setPesanSukses('Kandang baru ditambahkan')
                      setNamaKandangBaru('')
                      setLokasiKandangBaru('')
                      await onRefreshData()
                    } else {
                      setPesanError(res.error ?? 'Gagal')
                    }
                  })
                }
                className="inline-flex items-center gap-1.5 h-9 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-4 rounded-lg text-xs disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                Tambah kandang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. SUB-TAB PENGGUNA & PENERIMA ALARM */}
      {subTab === 'pengguna' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
            <div className="space-y-0.5">
              <h3 className="text-base font-medium text-[#14201C]">
                Buat akun pengguna baru
              </h3>
              <p className="text-xs text-[#515E59]">
                Admin menentukan email dan kata sandi sementara. Pengguna wajib
                mengganti kata sandinya saat login pertama.
              </p>
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              <input
                type="text"
                placeholder="Nama lengkap (mis. Pak Budi)"
                value={namaUserBaru}
                onChange={(e) => setNamaUserBaru(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-[#14201C]"
              />
              <input
                type="email"
                placeholder="Email login (mis. budi@kasubi.id)"
                value={emailUserBaru}
                onChange={(e) => setEmailUserBaru(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-[#14201C]"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#515E59] mb-1">
                    Kata sandi sementara
                  </label>
                  <input
                    type="text"
                    value={passSementaraBaru}
                    onChange={(e) => setPassSementaraBaru(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-[#14201C]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#515E59] mb-1">
                    Peran akun
                  </label>
                  <select
                    value={roleUserBaru}
                    onChange={(e) =>
                      setRoleUserBaru(e.target.value as UserRole)
                    }
                    className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-[#14201C]"
                  >
                    <option value="peternak">Peternak / Anggota</option>
                    <option value="viewer">Pemantau (hanya lihat)</option>
                    <option value="admin">Admin Tim Kasubi</option>
                  </select>
                </div>
              </div>
              <input
                type="text"
                placeholder="Telegram Chat ID (opsional)"
                value={tgUserBaru}
                onChange={(e) => setTgUserBaru(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono text-[#14201C] placeholder:font-sans"
              />

              {roleUserBaru !== 'admin' && (
                <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3.5 space-y-2.5">
                  <div className="text-xs font-medium text-[#14201C]">
                    Akses kandang awal
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={coopAksesBaru}
                      onChange={(e) => setCoopAksesBaru(e.target.value)}
                      className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-2.5 text-xs text-[#14201C]"
                    >
                      {adminData.coops.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nama}
                        </option>
                      ))}
                    </select>
                    <select
                      value={peranKandangBaru}
                      onChange={(e) =>
                        setPeranKandangBaru(e.target.value as PeranKandang)
                      }
                      className="h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-2.5 text-xs text-[#14201C]"
                    >
                      <option value="pengelola">Pengelola</option>
                      <option value="pencatat">Pencatat</option>
                      <option value="pemantau">Pemantau</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#515E59]">
                    <input
                      type="checkbox"
                      checked={terimaAlarmBaru}
                      onChange={(e) => setTerimaAlarmBaru(e.target.checked)}
                    />
                    <span>Terima alarm Telegram dari kandang ini</span>
                  </label>
                </div>
              )}

              <button
                type="button"
                disabled={
                  !namaUserBaru.trim() || !emailUserBaru.trim() || isPending
                }
                onClick={() =>
                  startTransition(async () => {
                    resetNotif()
                    const res = await aksiAdminSimpanPengguna({
                      nama: namaUserBaru,
                      email: emailUserBaru,
                      passwordSementara: passSementaraBaru,
                      role: roleUserBaru,
                      telegramChatId: tgUserBaru || null,
                      terimaAlarmSemua: roleUserBaru === 'admin',
                    })
                    if (!res.ok) {
                      setPesanError(res.error ?? 'Gagal membuat pengguna')
                      return
                    }
                    await onRefreshData()
                    setPesanSukses(
                      `Akun ${emailUserBaru} dibuat (wajib ganti kata sandi saat masuk pertama)`
                    )
                    setNamaUserBaru('')
                    setEmailUserBaru('')
                  })
                }
                className="h-10 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-4 rounded-lg text-sm disabled:opacity-50 cursor-pointer"
              >
                Buat akun pengguna
              </button>
            </div>
          </div>

          {/* Daftar Pengguna & Penugasan Kandang */}
          <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
            <h3 className="text-base font-medium text-[#14201C]">
              Daftar pengguna &amp; hak akses
            </h3>
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {adminData.users.map((u) => {
                const keanggotaan = adminData.coopMembers.filter(
                  (m) => m.user_id === u.id
                )
                return (
                  <div
                    key={u.id}
                    className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-4 text-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="font-medium text-sm text-[#14201C]">
                          {u.nama}
                        </div>
                        <div className="text-[#515E59]">
                          {u.email} ·{' '}
                          <span className="capitalize text-[#14201C]">
                            {u.role}
                          </span>
                        </div>
                        <div className="text-[#6F7C77]">
                          Telegram:{' '}
                          <code className="font-mono text-[#14201C]">
                            {u.telegram_chat_id ?? 'Belum ditautkan'}
                          </code>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          startTransition(async () => {
                            await aksiAdminSimpanPengguna({
                              userId: u.id,
                              nama: u.nama,
                              email: u.email,
                              role: u.role,
                              telegramChatId: u.telegram_chat_id,
                              terimaAlarmSemua: u.terima_alarm_semua,
                              aktif: !u.aktif,
                            })
                            await onRefreshData()
                          })
                        }
                        className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md font-medium cursor-pointer ${
                          u.aktif
                            ? 'bg-[#E6F2EE] text-[#1F6F5C]'
                            : 'bg-[#FCECE8] text-[#B91C1C]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.aktif ? 'bg-[#1F6F5C]' : 'bg-[#B91C1C]'
                          }`}
                        />
                        {u.aktif ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>

                    {u.role === 'admin' ? (
                      <label className="flex items-center gap-2 text-xs text-[#1F6F5C] bg-[#E6F2EE]/70 px-3 py-2 rounded-lg">
                        <input
                          type="checkbox"
                          checked={u.terima_alarm_semua}
                          onChange={(e) =>
                            startTransition(async () => {
                              await aksiAdminSimpanPengguna({
                                userId: u.id,
                                nama: u.nama,
                                email: u.email,
                                role: u.role,
                                telegramChatId: u.telegram_chat_id,
                                terimaAlarmSemua: e.target.checked,
                                aktif: u.aktif,
                              })
                              await onRefreshData()
                            })
                          }
                        />
                        <span>Terima alarm Telegram dari semua kandang</span>
                      </label>
                    ) : (
                      <div className="space-y-2 pt-2 border-t border-[#14201C]/[0.08]">
                        <div className="font-medium text-[#515E59]">
                          Akses kandang
                        </div>
                        {adminData.coops.map((c) => {
                          const m = keanggotaan.find(
                            (x) => x.coop_id === c.id
                          )
                          return (
                            <div
                              key={c.id}
                              className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-[#14201C]/[0.07]"
                            >
                              <span className="font-medium text-[#14201C]">
                                {c.nama}
                              </span>
                              <div className="flex items-center gap-2">
                                <select
                                  value={m?.peran_di_kandang ?? 'hapus'}
                                  onChange={(e) =>
                                    startTransition(async () => {
                                      await aksiAdminAturAksesKandang({
                                        userId: u.id,
                                        coopId: c.id,
                                        peranDiKandang: e.target.value as
                                          | PeranKandang
                                          | 'hapus',
                                        terimaAlarm: m?.terima_alarm ?? true,
                                      })
                                      await onRefreshData()
                                    })
                                  }
                                  className="h-7 rounded-md border border-[#14201C]/[0.12] px-2 text-xs bg-[#F6F7F6] text-[#14201C]"
                                >
                                  <option value="hapus">Tidak ada akses</option>
                                  <option value="pengelola">Pengelola</option>
                                  <option value="pencatat">Pencatat</option>
                                  <option value="pemantau">Pemantau</option>
                                </select>
                                {m && (
                                  <label className="inline-flex items-center gap-1 text-[11px] text-[#515E59]">
                                    <input
                                      type="checkbox"
                                      checked={m.terima_alarm}
                                      onChange={(e) =>
                                        startTransition(async () => {
                                          await aksiAdminAturAksesKandang({
                                            userId: u.id,
                                            coopId: c.id,
                                            peranDiKandang: m.peran_di_kandang,
                                            terimaAlarm: e.target.checked,
                                          })
                                          await onRefreshData()
                                        })
                                      }
                                    />
                                    <span>Alarm</span>
                                  </label>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* 5. SUB-TAB WORKSHOP & PENDAFTAR */}
      {subTab === 'workshop' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-base font-medium text-[#14201C]">
                  Informasi &amp; kuota workshop
                </h3>
                <p className="text-xs text-[#515E59]">
                  Formulir publik otomatis ditutup ketika jumlah pendaftar
                  mencapai kuota.
                </p>
              </div>
              <a
                href={`/api/export/peserta-workshop${wsId ? `?workshop_id=${wsId}` : ''}`}
                className="inline-flex items-center gap-1.5 h-9 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-3.5 rounded-lg text-xs shrink-0 transition-colors duration-150"
              >
                <Download className="w-4 h-4" strokeWidth={1.5} />
                Unduh CSV peserta
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Judul workshop
                </label>
                <input
                  type="text"
                  value={wsJudul}
                  onChange={(e) => setWsJudul(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Status pendaftaran
                </label>
                <select
                  value={wsStatus}
                  onChange={(e) =>
                    setWsStatus(e.target.value as WorkshopStatus)
                  }
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-[#14201C]"
                >
                  <option value="buka">Buka</option>
                  <option value="tutup">Tutup</option>
                  <option value="selesai">Selesai</option>
                  <option value="draf">Draf (sembunyikan)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Lokasi acara
                </label>
                <input
                  type="text"
                  value={wsLokasi}
                  onChange={(e) => setWsLokasi(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Kuota maksimal
                </label>
                <input
                  type="number"
                  min={1}
                  value={wsKuota}
                  onChange={(e) => setWsKuota(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] px-3 font-mono tabular-nums text-[#14201C]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-[#14201C] mb-1">
                  Deskripsi singkat
                </label>
                <textarea
                  rows={2}
                  value={wsDeskripsi}
                  onChange={(e) => setWsDeskripsi(e.target.value)}
                  className="w-full rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] p-3 text-[#14201C]"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                startTransition(async () => {
                  resetNotif()
                  const res = await aksiAdminSimpanWorkshop({
                    id: wsId || undefined,
                    judul: wsJudul,
                    deskripsi: wsDeskripsi,
                    lokasi: wsLokasi,
                    kuota: Number(wsKuota) || 15,
                    status: wsStatus,
                    jadwalMulai: wsUtama?.jadwal_mulai,
                    jadwalSelesai: wsUtama?.jadwal_selesai,
                  })
                  if (res.ok) {
                    setPesanSukses('Pengaturan workshop diperbarui')
                    await onRefreshData()
                  } else {
                    setPesanError(res.error ?? 'Gagal')
                  }
                })
              }
              className="h-9 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-4 rounded-lg text-xs cursor-pointer"
            >
              Simpan pengaturan workshop
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
            <h4 className="text-base font-medium text-[#14201C]">
              Daftar pendaftar (
              <span className="font-mono tabular-nums">
                {adminData.workshopRegistrations.length}
              </span>{' '}
              peserta)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#14201C]/[0.08] text-[#6F7C77]">
                    <th className="py-2 pr-4 font-normal">Nama peserta</th>
                    <th className="py-2 pr-4 font-normal">WhatsApp</th>
                    <th className="py-2 pr-4 font-normal">Asal</th>
                    <th className="py-2 pr-4 font-normal">Pengalaman</th>
                    <th className="py-2 pr-4 font-normal">Waktu daftar</th>
                    <th className="py-2 font-normal text-right">Kehadiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14201C]/[0.06]">
                  {adminData.workshopRegistrations.map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-[#F6F7F6] transition-colors duration-150"
                    >
                      <td className="py-3 pr-4 font-medium text-[#14201C]">
                        {r.nama}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-[#1F6F5C]">
                        {r.kontak_wa}
                      </td>
                      <td className="py-3 pr-4 text-[#515E59]">
                        {r.asal ?? '—'}
                      </td>
                      <td className="py-3 pr-4 text-[#515E59]">
                        {r.sudah_beternak
                          ? `Sudah (${r.jumlah_ayam_dimiliki ?? 0} ekor)`
                          : 'Pemula'}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-[#6F7C77]">
                        {formatWaktuWita(r.terdaftar_pada)}
                      </td>
                      <td className="py-3 text-right">
                        <select
                          value={r.status_hadir}
                          onChange={(e) =>
                            startTransition(async () => {
                              await aksiAdminUbahKehadiran(
                                r.id,
                                e.target.value as HadirStatus
                              )
                              await onRefreshData()
                            })
                          }
                          className="h-7 rounded-md border border-[#14201C]/[0.12] bg-[#F6F7F6] px-2 text-xs text-[#14201C]"
                        >
                          <option value="terdaftar">Terdaftar</option>
                          <option value="hadir">Hadir</option>
                          <option value="tidak_hadir">Tidak hadir</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 6. SUB-TAB AUDIT LOGS & AGREGASI */}
      {subTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-base font-medium text-[#14201C]">
                Log audit keamanan &amp; agregasi data
              </h3>
              <p className="text-xs text-[#515E59]">
                Mencatat perubahan token perangkat, hak akses, ambang batas,
                serta eksekusi agregasi dan retensi 90 hari.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                resetNotif()
                const res = await fetch('/api/cron/aggregate', {
                  method: 'POST',
                })
                const json = await res.json()
                if (json.ok) {
                  setPesanSukses(
                    `Agregasi selesai: ${json.ringkasan_jam_diperbarui} ringkasan jam diperbarui`
                  )
                  await onRefreshData()
                }
              }}
              className="inline-flex items-center gap-1.5 h-9 bg-[#14201C] hover:bg-[#1F6F5C] text-white font-medium px-3.5 rounded-lg text-xs shrink-0 transition-colors duration-150 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
              Jalankan agregasi sekarang
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#14201C]/[0.08] text-[#6F7C77]">
                  <th className="py-2 pr-4 font-normal">Waktu (WITA)</th>
                  <th className="py-2 pr-4 font-normal">Pelaku</th>
                  <th className="py-2 pr-4 font-normal">Aksi</th>
                  <th className="py-2 pr-4 font-normal">Target</th>
                  <th className="py-2 font-normal">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14201C]/[0.06]">
                {adminData.auditLogs.map((a) => (
                  <tr
                    key={a.id}
                    className="hover:bg-[#F6F7F6] transition-colors duration-150"
                  >
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-[#6F7C77] whitespace-nowrap">
                      {formatWaktuWita(a.dibuat_pada)}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-[#14201C]">
                      {a.pelaku_nama ?? a.pelaku_user_id ?? 'Sistem'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#1F6F5C]">
                      {a.aksi}
                    </td>
                    <td className="py-2.5 pr-4 text-[#515E59]">
                      {a.target_tabel ?? '—'}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-[#6F7C77]">
                      {a.detail ? JSON.stringify(a.detail) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function ThresholdRuleEditorCard({
  rule,
  onSaved,
  onError,
}: {
  rule: ThresholdRule
  onSaved: (msg: string) => Promise<void>
  onError: (err: string) => void
}) {
  const [waspada, setWaspada] = useState(
    rule.batas_waspada !== null ? String(rule.batas_waspada) : ''
  )
  const [bahaya, setBahaya] = useState(
    rule.batas_bahaya !== null ? String(rule.batas_bahaya) : ''
  )
  const [durWaspada, setDurWaspada] = useState(
    String(rule.durasi_waspada_menit ?? 0)
  )
  const [durBahaya, setDurBahaya] = useState(
    String(rule.durasi_bahaya_menit ?? 0)
  )
  const [histeresis, setHisteresis] = useState(
    String(rule.histeresis_menit ?? 5)
  )
  const [aksi, setAksi] = useState<AktuatorJenis[]>(rule.aksi_aktuator ?? [])
  const [aktif, setAktif] = useState(rule.aktif)
  const [isPending, startTransition] = useTransition()

  function toggleAksi(j: AktuatorJenis) {
    setAksi((prev) =>
      prev.includes(j) ? prev.filter((x) => x !== j) : [...prev, j]
    )
  }

  const judul =
    rule.parameter === 'suhu'
      ? 'Suhu udara (°C)'
      : rule.parameter === 'kelembaban'
        ? 'Kelembaban udara (%)'
        : rule.parameter === 'gas'
          ? 'Kualitas udara / gas (MQ)'
          : 'Deteksi perangkat offline (menit)'

  return (
    <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.08] p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-sm text-[#14201C]">{judul}</span>
        <label className="inline-flex items-center gap-1.5 font-medium text-[#14201C]">
          <input
            type="checkbox"
            checked={aktif}
            onChange={(e) => setAktif(e.target.checked)}
          />
          <span>Aktif</span>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[#515E59] mb-1">Batas waspada</label>
          <input
            type="number"
            step="0.5"
            value={waspada}
            onChange={(e) => setWaspada(e.target.value)}
            placeholder="Kosong = nonaktif"
            className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-3 font-mono text-sm tabular-nums text-[#14201C]"
          />
        </div>
        <div>
          <label className="block text-[#515E59] mb-1">Batas bahaya</label>
          <input
            type="number"
            step="0.5"
            value={bahaya}
            onChange={(e) => setBahaya(e.target.value)}
            placeholder="Kosong = nonaktif"
            className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-3 font-mono text-sm tabular-nums text-[#14201C]"
          />
        </div>
      </div>

      {rule.parameter !== 'offline_perangkat' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[#515E59] mb-1">Waspada (mnt)</label>
              <input
                type="number"
                min={0}
                value={durWaspada}
                onChange={(e) => setDurWaspada(e.target.value)}
                className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-2.5 font-mono tabular-nums text-[#14201C]"
              />
            </div>
            <div>
              <label className="block text-[#515E59] mb-1">Bahaya (mnt)</label>
              <input
                type="number"
                min={0}
                value={durBahaya}
                onChange={(e) => setDurBahaya(e.target.value)}
                className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-2.5 font-mono tabular-nums text-[#14201C]"
              />
            </div>
            <div>
              <label className="block text-[#515E59] mb-1">
                Histeresis (mnt)
              </label>
              <input
                type="number"
                min={0}
                value={histeresis}
                onChange={(e) => setHisteresis(e.target.value)}
                className="w-full h-9 rounded-lg border border-[#14201C]/[0.12] bg-white px-2.5 font-mono tabular-nums text-[#14201C]"
              />
            </div>
          </div>

          <div>
            <div className="text-[#515E59] mb-1.5">
              Aksi otomatis saat level bahaya
            </div>
            <div className="flex flex-wrap gap-3 text-[#14201C]">
              {(['kipas', 'exhaust'] as const).map((j) => (
                <label key={j} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={aksi.includes(j)}
                    onChange={() => toggleAksi(j)}
                  />
                  <span className="capitalize font-medium">{j}</span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}

      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const res = await aksiAdminSimpanThreshold({
              coopId: rule.coop_id,
              parameter: rule.parameter,
              batasWaspada: waspada.trim() === '' ? null : Number(waspada),
              batasBahaya: bahaya.trim() === '' ? null : Number(bahaya),
              aksiAktuator: aksi,
              durasiWaspadaMenit: Number(durWaspada) || 0,
              durasiBahayaMenit: Number(durBahaya) || 0,
              histeresisMenit: Number(histeresis) || 0,
              aktif,
            })
            if (res.ok) {
              await onSaved(`Ambang ${judul} diperbarui`)
            } else {
              onError(res.error ?? 'Gagal menyimpan ambang')
            }
          })
        }
        className="h-8 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium px-3.5 rounded-lg text-xs transition-colors duration-150 cursor-pointer"
      >
        Simpan aturan
      </button>
    </div>
  )
}
