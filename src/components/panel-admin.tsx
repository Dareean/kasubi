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
      setPesanError('Belum ada perangkat terdaftar di kandang ini.')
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
      `Payload berhasil diproses! Reading #${json.reading_id} (${json.alarm_dipicu?.length ?? 0} alarm dipicu, ${json.perintah_otomatis?.length ?? 0} perintah otomatis).`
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
      <div className="bg-white rounded-[20px] border border-[#D8DFDC]/70 p-2 flex flex-wrap gap-1.5">
        {(
          [
            {
              id: 'simulasi',
              label: 'Simulator IoT (Tahap 1 & 2)',
              icon: Activity,
            },
            {
              id: 'ambang',
              label: 'Aturan Ambang Batas',
              icon: Sliders,
            },
            {
              id: 'kandang_perangkat',
              label: 'Kandang, ESP32 & Aktuator',
              icon: Cpu,
            },
            {
              id: 'pengguna',
              label: 'Pengguna & Penerima Alarm',
              icon: Users,
            },
            {
              id: 'workshop',
              label: 'Workshop & Pendaftar',
              icon: Wrench,
            },
            {
              id: 'audit',
              label: 'Log Audit & Cron',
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
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-medium transition cursor-pointer ${
                aktif
                  ? 'bg-[#DDEFE8] text-[#1F6F5C] font-semibold'
                  : 'text-[#5C6B66] hover:bg-[#F5F7F6] hover:text-[#14201C]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {pesanSukses && (
        <div className="rounded-2xl bg-[#DDEFE8] border border-[#6FB09B] px-4 py-3 text-sm text-[#14201C] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#1F6F5C] shrink-0" />
          <span>{pesanSukses}</span>
        </div>
      )}

      {pesanError && (
        <div className="rounded-2xl bg-[#FBE9E4] border border-[#B91C1C]/40 px-4 py-3 text-sm text-[#B91C1C] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0" />
          <span>{pesanError}</span>
        </div>
      )}

      {/* 1. SUB-TAB SIMULATOR IOT */}
      {subTab === 'simulasi' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-[20px] p-5 sm:p-6 space-y-4">
            <div>
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#1F6F5C] bg-[#DDEFE8] px-2.5 py-0.5 rounded-full mb-1.5">
                Tahap 1 &amp; 2 PRD — Pengujian Meja
              </span>
              <h3 className="text-lg font-bold text-[#14201C]">
                Simulator Pengiriman Payload ESP32 — {coopAktif.nama}
              </h3>
              <p className="text-xs text-[#5C6B66] mt-0.5">
                Mengirim payload JSON sesuai kontrak Bab 8 ke endpoint{' '}
                <code className="bg-[#F5F7F6] px-1.5 py-0.5 rounded text-[#14201C]">
                  POST /api/readings
                </code>{' '}
                untuk membuktikan jalur data, grafik, otomasi kipas/exhaust, dan
                alarm Telegram.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#14201C]">
                Skenario Cepat 1-Ketukan:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    kirimSimulasiBacaan({
                      suhu: 28.9,
                      kelembaban: 68.5,
                      gas: 320,
                    })
                  }
                  className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#DDEFE8] text-[#14201C] border border-[#6FB09B]/40 hover:bg-[#CEE7DD] text-left cursor-pointer"
                >
                  1. Kondisi AMAN
                  <span className="block text-[11px] font-normal text-[#1F6F5C]">
                    28,9°C • 68,5% • MQ 320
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
                  className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#E59824]/30 hover:bg-[#FDE68A] text-left cursor-pointer"
                >
                  2. Picu WASPADA
                  <span className="block text-[11px] font-normal text-[#92400E]">
                    30,8°C • MQ 430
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
                  className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#FBE9E4] text-[#B91C1C] border border-[#B91C1C]/25 hover:bg-[#F7D7CE] text-left cursor-pointer"
                >
                  3. Picu BAHAYA + Otomasi
                  <span className="block text-[11px] font-normal text-[#B91C1C]">
                    33,4°C • Kipas+Exhaust ON
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#D8DFDC]/60">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Perangkat ESP32 Pengirim (<code>device_id</code> UUID)
                </label>
                <select
                  value={simDeviceId}
                  onChange={(e) => setSimDeviceId(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-xs sm:text-sm text-[#14201C]"
                >
                  {perangkatKandang.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nama} ({d.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Suhu Udara DHT22 (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={simSuhu}
                  onChange={(e) => setSimSuhu(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-sm text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Suhu DS18B20 (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={simSuhuTanah}
                  onChange={(e) => setSimSuhuTanah(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-sm text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Kelembaban DHT22 (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={simKelembaban}
                  onChange={(e) => setSimKelembaban(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-sm text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Nilai Sensor Seri MQ
                </label>
                <input
                  type="number"
                  disabled={simNullGas}
                  value={simGas}
                  onChange={(e) => setSimGas(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-sm text-[#14201C] disabled:opacity-50"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs text-[#5C6B66] pt-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simLewatiDurasi}
                  onChange={(e) => setSimLewatiDurasi(e.target.checked)}
                  className="rounded border-[#D8DFDC]"
                />
                <span>
                  Langsung picu alarm/histeresis tanpa menunggu durasi 5–10
                  menit (uji meja)
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simAutoAck}
                  onChange={(e) => setSimAutoAck(e.target.checked)}
                  className="rounded border-[#D8DFDC]"
                />
                <span>
                  Otomatis konfirmasi (<code>ack</code>) perintah kontrol otomatis
                  dari ESP32
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simNullGas}
                  onChange={(e) => setSimNullGas(e.target.checked)}
                  className="rounded border-[#D8DFDC]"
                />
                <span>
                  Simulasikan sensor MQ gagal baca (<code>gas_nilai: null</code>)
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={simBufferLama}
                  onChange={(e) => setSimBufferLama(e.target.checked)}
                  className="rounded border-[#D8DFDC]"
                />
                <span>
                  Simulasikan kirim ulang buffer WiFi putus (
                  <code>dibaca_pada</code> 25 menit lalu)
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => kirimSimulasiBacaan()}
                className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition cursor-pointer"
              >
                Kirim Payload Sensor Sekarang
              </button>
              <button
                type="button"
                onClick={() =>
                  startTransition(async () => {
                    resetNotif()
                    await aksiSimulasiStatusOfflinePerangkat(coopAktif.id, true)
                    await fetch('/api/cron/offline-check', { method: 'POST' })
                    setPesanSukses(
                      'Perangkat disimulasikan tidak mengirim data > 15 menit (Offline + Alarm Offline tercatat).'
                    )
                    await onRefreshData()
                  })
                }
                disabled={isPending}
                className="inline-flex items-center gap-1.5 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] font-semibold px-3.5 py-2.5 rounded-xl text-xs sm:text-sm transition cursor-pointer"
              >
                <WifiOff className="w-4 h-4" />
                Uji Perangkat Offline
              </button>
            </div>
          </div>

          {/* Kontrak Protokol Bab 8 & Respons JSON */}
          <div className="bg-[#14201C] text-white rounded-[20px] p-5 sm:p-6 space-y-4 text-xs font-mono">
            <div>
              <div className="text-[#6FB09B] font-bold uppercase tracking-wider mb-1 font-sans">
                Kontrak Data Firmware ESP32 (Bab 8 PRD)
              </div>
              <p className="text-[#DDEFE8]/80 font-sans text-xs">
                Topik MQTT (menunggu konfirmasi Qhiran — Q4) &amp; Endpoint HTTP
                Cadangan (aktif — Q26) memakai payload JSON yang identik:
              </p>
            </div>

            <div className="bg-black/30 p-3.5 rounded-xl border border-white/10 space-y-1 overflow-x-auto text-[#DDEFE8]">
              <div className="text-[#E59824]"># Topik MQTT (Bab 8.2):</div>
              <div>
                kasubi/coop/{coopAktif.id}/device/
                {perangkatKandang[0]?.id ?? '{device_id}'}/readings
              </div>
              <div>
                kasubi/coop/{coopAktif.id}/device/
                {perangkatKandang[0]?.id ?? '{device_id}'}/commands
              </div>
              <div className="text-[#E59824] pt-2">
                # Endpoint HTTP Cadangan (Bab 6.3):
              </div>
              <div>POST /api/readings (Header: x-device-token: ...)</div>
              <div>
                GET /api/commands/pending?device_id=
                {perangkatKandang[0]?.id ?? '{device_id}'}
              </div>
              <div>POST /api/commands/ack</div>
              <div>POST /api/device/status</div>
            </div>

            {hasilSimulasi && (
              <div>
                <div className="text-[#6FB09B] font-bold mb-1 font-sans">
                  Respons Terakhir Server:
                </div>
                <pre className="bg-black/30 p-3.5 rounded-xl border border-white/10 overflow-x-auto text-[11px] text-[#DDEFE8]">
                  {hasilSimulasi}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. SUB-TAB AMBANG BATAS */}
      {subTab === 'ambang' && (
        <div className="bg-white rounded-[20px] p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#14201C]">
              Pengaturan Ambang Batas &amp; Otomasi — {coopAktif.nama}
            </h3>
            <p className="text-xs text-[#5C6B66]">
              Sesuai Bab 10, Q10 &amp; Q11: durasi waspada dan bahaya diatur
              terpisah; aksi otomatis menyala pada level bahaya dan mati setelah
              kembali aman selama durasi histeresis.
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
            <div className="rounded-[20px] bg-[#FEF3C7] border border-[#E59824]/50 p-4 space-y-2">
              <div className="text-sm font-bold text-[#92400E] flex items-center justify-between gap-2">
                <span>
                  Token Rahasia Perangkat &ldquo;{tokenBaruTampil.namaPerangkat}
                  &rdquo; (Salin Sekarang!)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(tokenBaruTampil.token)
                    setPesanSukses('Token perangkat disalin ke clipboard.')
                  }}
                  className="inline-flex items-center gap-1 bg-[#92400E] text-white text-xs px-3 py-1 rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin Token
                </button>
              </div>
              <p className="text-xs text-[#92400E]">
                Database hanya menyimpan SHA-256 <code>token_hash</code>. Token
                asli ini hanya ditampilkan satu kali:
              </p>
              <code className="block bg-white border border-[#E59824]/40 rounded-xl px-3 py-2 font-mono text-xs sm:text-sm font-bold text-[#14201C] break-all">
                {tokenBaruTampil.token}
              </code>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-[20px] p-5 space-y-4">
              <h3 className="text-[17px] font-semibold text-[#14201C]">
                Perangkat ESP32 di {coopAktif.nama}
              </h3>
              <div className="space-y-2.5">
                {perangkatKandang.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl bg-[#F5F7F6] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#14201C] text-sm">
                        {d.nama}{' '}
                        <span
                          className={`ml-1 px-2.5 py-0.5 rounded-full text-[11px] ${
                            d.token_aktif
                              ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                              : 'bg-[#FBE9E4] text-[#B91C1C]'
                          }`}
                        >
                          {d.token_aktif ? 'Token Aktif' : 'Token Dicabut'}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-[#5C6B66]">
                        UUID: {d.id}
                      </div>
                      <div className="text-[#5C6B66]">
                        Firmware: {d.versi_firmware ?? '—'} • Kirim terakhir:{' '}
                        {formatWaktuWita(d.terakhir_kirim_pada)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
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
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#D8DFDC] hover:bg-[#DDEFE8]/40 font-semibold text-[#14201C] cursor-pointer"
                      >
                        Putar Token Baru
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
                                setPesanSukses(
                                  `Token ${d.nama} berhasil dicabut.`
                                )
                                await onRefreshData()
                              }
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#FBE9E4] hover:bg-[#F7D7CE] font-semibold text-[#B91C1C] cursor-pointer"
                        >
                          Cabut Token
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#D8DFDC]/60 space-y-2">
                <div className="text-xs font-semibold text-[#14201C]">
                  Daftarkan ESP32 Baru untuk Kandang Ini:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nama perangkat (mis. ESP32 Prototipe 02)"
                    value={namaDeviceBaru}
                    onChange={(e) => setNamaDeviceBaru(e.target.value)}
                    className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-xs sm:text-sm text-[#14201C]"
                  />
                  <input
                    type="text"
                    placeholder="Versi firmware (mis. v1.1.0)"
                    value={firmwareBaru}
                    onChange={(e) => setFirmwareBaru(e.target.value)}
                    className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-xs sm:text-sm text-[#14201C]"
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
                  className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-3.5 py-2 rounded-xl text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Daftarkan Perangkat &amp; Buat Token
                </button>
              </div>
            </div>

            <div className="bg-white rounded-[20px] p-5 space-y-4">
              <div>
                <h3 className="text-[17px] font-semibold text-[#14201C]">
                  Susunan Unit Aktuator — {coopAktif.nama}
                </h3>
                <p className="text-xs text-[#5C6B66]">
                  Jenis dan jumlah unit aktuator didaftarkan per kandang tanpa
                  mengubah kode. Pompa memiliki batas waktu nyala otomatis mati.
                </p>
              </div>

              <div className="space-y-2">
                {actuatorsKandangIni.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl bg-[#F5F7F6] p-3.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#14201C] text-sm">
                        {a.nama ??
                          `${a.jenis_aktuator.toUpperCase()} #${a.nomor_unit}`}
                      </span>
                      <span className="ml-2 text-[#5C6B66]">
                        ({a.jenis_aktuator} • unit {a.nomor_unit})
                      </span>
                      {a.jenis_aktuator === 'pompa' && (
                        <div className="text-[#1F6F5C] font-medium mt-0.5">
                          Batas nyala otomatis mati:{' '}
                          {a.durasi_maks_menit ?? 15} menit
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full font-semibold ${
                        a.aktif
                          ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                          : 'bg-white text-[#5C6B66]'
                      }`}
                    >
                      {a.aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#D8DFDC]/60 space-y-2">
                <div className="text-xs font-semibold text-[#14201C]">
                  Tambah / Perbarui Unit Aktuator:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    value={jenisAktBaru}
                    onChange={(e) =>
                      setJenisAktBaru(e.target.value as AktuatorJenis)
                    }
                    className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-2.5 py-2 text-xs sm:text-sm text-[#14201C]"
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
                    placeholder="Unit ke-"
                    className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-2.5 py-2 text-xs sm:text-sm text-[#14201C]"
                  />
                  <input
                    type="text"
                    value={namaAktBaru}
                    onChange={(e) => setNamaAktBaru(e.target.value)}
                    placeholder="Nama tampilan"
                    className="col-span-2 rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-2.5 py-2 text-xs sm:text-sm text-[#14201C]"
                  />
                </div>
                {jenisAktBaru === 'pompa' && (
                  <div>
                    <label className="block text-xs text-[#5C6B66] mb-1">
                      Batas waktu nyala pompa sebelum mati otomatis (menit —
                      Q9):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={durasiPompaBaru}
                      onChange={(e) => setDurasiPompaBaru(e.target.value)}
                      className="w-36 rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-1.5 text-xs sm:text-sm text-[#14201C]"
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
                        setPesanSukses('Unit aktuator berhasil disimpan.')
                        setNamaAktBaru('')
                        await onRefreshData()
                      } else {
                        setPesanError(res.error ?? 'Gagal')
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-3.5 py-2 rounded-xl text-xs sm:text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Simpan Unit Aktuator
                </button>
              </div>
            </div>
          </div>

          {/* Tambah Kandang Pilot Baru */}
          <div className="bg-white rounded-[20px] p-5 space-y-4">
            <h3 className="text-[17px] font-semibold text-[#14201C]">
              Daftar Kandang &amp; Penambahan Kandang Rumah Tangga Pilot
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {adminData.coops.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl bg-[#F5F7F6] p-4 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#14201C]">
                      {c.nama}
                    </span>
                    <span className="uppercase px-2.5 py-0.5 rounded-full bg-[#DDEFE8] text-[#1F6F5C] font-semibold">
                      {c.status}
                    </span>
                  </div>
                  <div className="text-[#5C6B66]">{c.lokasi ?? '—'}</div>
                  <div className="text-[#14201C]">
                    Kapasitas fisik: <strong>{c.kapasitas_ekor} ekor</strong> •
                    Ayam uji resmi:{' '}
                    <strong>{c.jumlah_uji_ekor ?? 6} ekor</strong> • Ukuran:{' '}
                    {c.ukuran_kandang ?? '2 × 2 × 4 m'}
                  </div>
                  <div className="text-[#5C6B66]">
                    Mulai uji: {c.tanggal_mulai_uji ?? '—'}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#D8DFDC]/60 space-y-3">
              <div className="text-xs font-semibold text-[#14201C]">
                Tambah Kandang Baru (tanpa mengubah kode):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Nama kandang (mis. Smart Coop Pilot 02)"
                  value={namaKandangBaru}
                  onChange={(e) => setNamaKandangBaru(e.target.value)}
                  className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-xs sm:text-sm text-[#14201C]"
                />
                <input
                  type="text"
                  placeholder="Lokasi desa / kecamatan"
                  value={lokasiKandangBaru}
                  onChange={(e) => setLokasiKandangBaru(e.target.value)}
                  className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-xs sm:text-sm text-[#14201C]"
                />
                <select
                  value={statusKandangBaru}
                  onChange={(e) =>
                    setStatusKandangBaru(e.target.value as CoopStatus)
                  }
                  className="rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-xs sm:text-sm text-[#14201C]"
                >
                  <option value="prototipe">Prototipe</option>
                  <option value="pilot">Pilot</option>
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
                <div>
                  <label className="block text-[11px] text-[#5C6B66] mb-0.5">
                    Kapasitas Fisik (ekor)
                  </label>
                  <input
                    type="number"
                    value={kapasitasBaru}
                    onChange={(e) => setKapasitasBaru(e.target.value)}
                    className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-1.5 text-xs sm:text-sm text-[#14201C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5C6B66] mb-0.5">
                    Jumlah Ayam Uji Resmi (ekor)
                  </label>
                  <input
                    type="number"
                    value={jumlahUjiBaru}
                    onChange={(e) => setJumlahUjiBaru(e.target.value)}
                    className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-1.5 text-xs sm:text-sm text-[#14201C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5C6B66] mb-0.5">
                    Tanggal Mulai Uji (Q20)
                  </label>
                  <input
                    type="date"
                    value={mulaiUjiBaru}
                    onChange={(e) => setMulaiUjiBaru(e.target.value)}
                    className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-1.5 text-xs sm:text-sm text-[#14201C]"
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
                      setPesanSukses('Kandang baru berhasil ditambahkan.')
                      setNamaKandangBaru('')
                      setLokasiKandangBaru('')
                      await onRefreshData()
                    } else {
                      setPesanError(res.error ?? 'Gagal')
                    }
                  })
                }
                className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-4 py-2 rounded-xl text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Kandang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. SUB-TAB PENGGUNA & PENERIMA ALARM */}
      {subTab === 'pengguna' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-[20px] p-5 space-y-4">
            <div>
              <h3 className="text-[17px] font-semibold text-[#14201C]">
                Buat Akun Pengguna Baru (Onboarding — Q17)
              </h3>
              <p className="text-xs text-[#5C6B66]">
                Admin menentukan email &amp; kata sandi sementara. Pengguna wajib
                mengganti kata sandinya saat login pertama.
              </p>
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              <input
                type="text"
                placeholder="Nama lengkap (mis. Pak Budi — Pilot 02)"
                value={namaUserBaru}
                onChange={(e) => setNamaUserBaru(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
              />
              <input
                type="email"
                placeholder="Email login (mis. budi@kasubi.id)"
                value={emailUserBaru}
                onChange={(e) => setEmailUserBaru(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-[#5C6B66] mb-1">
                    Kata Sandi Sementara
                  </label>
                  <input
                    type="text"
                    value={passSementaraBaru}
                    onChange={(e) => setPassSementaraBaru(e.target.value)}
                    className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C6B66] mb-1">
                    Peran Global (Q14)
                  </label>
                  <select
                    value={roleUserBaru}
                    onChange={(e) =>
                      setRoleUserBaru(e.target.value as UserRole)
                    }
                    className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
                  >
                    <option value="peternak">Peternak / Anggota</option>
                    <option value="viewer">Viewer (Hanya Lihat)</option>
                    <option value="admin">Admin Tim Kasubi</option>
                  </select>
                </div>
              </div>
              <input
                type="text"
                placeholder="Telegram Chat ID (opsional, bisa ditautkan lewat /start)"
                value={tgUserBaru}
                onChange={(e) => setTgUserBaru(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
              />

              {roleUserBaru !== 'admin' && (
                <div className="rounded-2xl bg-[#F5F7F6] p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-[#14201C]">
                    Tetapkan Akses Kandang Awal (<code>coop_members</code>):
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={coopAksesBaru}
                      onChange={(e) => setCoopAksesBaru(e.target.value)}
                      className="rounded-xl border border-[#D8DFDC] bg-white px-2.5 py-1.5 text-xs text-[#14201C]"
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
                      className="rounded-xl border border-[#D8DFDC] bg-white px-2.5 py-1.5 text-xs text-[#14201C]"
                    >
                      <option value="pengelola">
                        Pengelola (Kontrol + Log)
                      </option>
                      <option value="pencatat">Pencatat (Isi Log Saja)</option>
                      <option value="pemantau">Pemantau (Lihat Saja)</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#5C6B66]">
                    <input
                      type="checkbox"
                      checked={terimaAlarmBaru}
                      onChange={(e) => setTerimaAlarmBaru(e.target.checked)}
                    />
                    <span>
                      Terima alarm Telegram dari kandang ini (
                      <code>terima_alarm</code>)
                    </span>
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
                      `Akun ${emailUserBaru} berhasil dibuat (wajib ganti password saat login pertama).`
                    )
                    setNamaUserBaru('')
                    setEmailUserBaru('')
                  })
                }
                className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-4 py-2.5 rounded-xl text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
              >
                Buat Akun Pengguna
              </button>
            </div>
          </div>

          {/* Daftar Pengguna & Penugasan Kandang */}
          <div className="bg-white rounded-[20px] p-5 space-y-4">
            <h3 className="text-[17px] font-semibold text-[#14201C]">
              Daftar Pengguna &amp; Hak Akses per Kandang
            </h3>
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {adminData.users.map((u) => {
                const keanggotaan = adminData.coopMembers.filter(
                  (m) => m.user_id === u.id
                )
                return (
                  <div
                    key={u.id}
                    className="rounded-2xl bg-[#F5F7F6] p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-[#14201C]">
                          {u.nama}
                        </div>
                        <div className="text-[#5C6B66]">
                          {u.email} • Role:{' '}
                          <strong className="uppercase text-[#14201C]">
                            {u.role}
                          </strong>
                        </div>
                        <div className="text-[#5C6B66]">
                          Telegram Chat ID:{' '}
                          <code className="bg-white px-1.5 py-0.5 rounded text-[#14201C]">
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
                        className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                          u.aktif
                            ? 'bg-[#DDEFE8] text-[#1F6F5C]'
                            : 'bg-[#FBE9E4] text-[#B91C1C]'
                        }`}
                      >
                        {u.aktif ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>

                    {u.role === 'admin' ? (
                      <label className="flex items-center gap-2 text-xs text-[#1F6F5C] bg-[#DDEFE8] px-3 py-1.5 rounded-xl">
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
                        <span>
                          Admin menerima alarm Telegram dari semua kandang (Q15)
                        </span>
                      </label>
                    ) : (
                      <div className="space-y-1.5 pt-2 border-t border-[#D8DFDC]/60">
                        <div className="font-semibold text-[#14201C]">
                          Akses Kandang (<code>coop_members</code>):
                        </div>
                        {adminData.coops.map((c) => {
                          const m = keanggotaan.find(
                            (x) => x.coop_id === c.id
                          )
                          return (
                            <div
                              key={c.id}
                              className="flex flex-wrap items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-[#D8DFDC]/60"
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
                                  className="rounded-lg border border-[#D8DFDC] px-2 py-1 text-xs bg-[#F5F7F6] text-[#14201C]"
                                >
                                  <option value="hapus">Tidak Ada Akses</option>
                                  <option value="pengelola">Pengelola</option>
                                  <option value="pencatat">Pencatat</option>
                                  <option value="pemantau">Pemantau</option>
                                </select>
                                {m && (
                                  <label className="inline-flex items-center gap-1 text-[11px] text-[#5C6B66]">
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
          <div className="bg-white rounded-[20px] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-[17px] font-semibold text-[#14201C]">
                  Pengaturan Informasi &amp; Kuota Workshop (Modul G &amp; Q23)
                </h3>
                <p className="text-xs text-[#5C6B66]">
                  Target SMART goal: 10–15 peserta. Halaman publik otomatis
                  menutup formulir bila jumlah pendaftar mencapai kuota.
                </p>
              </div>
              <a
                href={`/api/export/peserta-workshop${wsId ? `?workshop_id=${wsId}` : ''}`}
                className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-3.5 py-2 rounded-xl text-xs shrink-0"
              >
                <Download className="w-4 h-4" />
                Unduh CSV Daftar Peserta
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Judul Workshop
                </label>
                <input
                  type="text"
                  value={wsJudul}
                  onChange={(e) => setWsJudul(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Status Pendaftaran
                </label>
                <select
                  value={wsStatus}
                  onChange={(e) =>
                    setWsStatus(e.target.value as WorkshopStatus)
                  }
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
                >
                  <option value="buka">Buka</option>
                  <option value="tutup">Tutup</option>
                  <option value="selesai">Selesai</option>
                  <option value="draf">Draf (Sembunyikan)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Lokasi Acara
                </label>
                <input
                  type="text"
                  value={wsLokasi}
                  onChange={(e) => setWsLokasi(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Kuota Maksimal Peserta
                </label>
                <input
                  type="number"
                  min={1}
                  value={wsKuota}
                  onChange={(e) => setWsKuota(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-[#14201C] mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  value={wsDeskripsi}
                  onChange={(e) => setWsDeskripsi(e.target.value)}
                  className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] px-3 py-2 text-[#14201C]"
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
                    setPesanSukses('Pengaturan workshop berhasil diperbarui.')
                    await onRefreshData()
                  } else {
                    setPesanError(res.error ?? 'Gagal')
                  }
                })
              }
              className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-4 py-2 rounded-xl text-xs sm:text-sm cursor-pointer"
            >
              Simpan Pengaturan Workshop
            </button>
          </div>

          <div className="bg-white rounded-[20px] p-5 space-y-3">
            <h4 className="text-sm font-semibold text-[#14201C]">
              Daftar Pendaftar Workshop ({adminData.workshopRegistrations.length}{' '}
              orang — Nomor WhatsApp hanya terlihat oleh Admin)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8DFDC] text-[#5C6B66]">
                    <th className="py-2 pr-3 font-medium">Nama Peserta</th>
                    <th className="py-2 pr-3 font-medium">Nomor WhatsApp</th>
                    <th className="py-2 pr-3 font-medium">Asal</th>
                    <th className="py-2 pr-3 font-medium">Pengalaman</th>
                    <th className="py-2 pr-3 font-medium">Waktu Daftar</th>
                    <th className="py-2 font-medium">Status Kehadiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8DFDC]/60">
                  {adminData.workshopRegistrations.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#14201C]">
                        {r.nama}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#1F6F5C]">
                        {r.kontak_wa}
                      </td>
                      <td className="py-2.5 pr-3 text-[#5C6B66]">
                        {r.asal ?? '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-[#5C6B66]">
                        {r.sudah_beternak
                          ? `Sudah (${r.jumlah_ayam_dimiliki ?? 0} ekor)`
                          : 'Pemula'}
                      </td>
                      <td className="py-2.5 pr-3 text-[#5C6B66]">
                        {formatWaktuWita(r.terdaftar_pada)}
                      </td>
                      <td className="py-2.5">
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
                          className="rounded-lg border border-[#D8DFDC] bg-[#F5F7F6] px-2 py-1 text-xs text-[#14201C]"
                        >
                          <option value="terdaftar">Terdaftar</option>
                          <option value="hadir">Hadir</option>
                          <option value="tidak_hadir">Tidak Hadir</option>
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
        <div className="bg-white rounded-[20px] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-[17px] font-semibold text-[#14201C]">
                Log Audit Keamanan &amp; Tugas Agregasi Data (Q18 &amp; Bab 7.3)
              </h3>
              <p className="text-xs text-[#5C6B66]">
                Mencatat setiap perubahan token perangkat, perubahan peran
                pengguna, ambang batas, serta eksekusi agregasi &amp; retensi 90
                hari.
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
                    `Agregasi selesai: ${json.ringkasan_jam_diperbarui} ringkasan jam diperbarui.`
                  )
                  await onRefreshData()
                }
              }}
              className="inline-flex items-center gap-1.5 bg-[#14201C] hover:bg-[#1F6F5C] text-white font-semibold px-3.5 py-2 rounded-xl text-xs shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Jalankan Agregasi &amp; Cek Retensi Sekarang
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D8DFDC] text-[#5C6B66]">
                  <th className="py-2 pr-3 font-medium">Waktu (WITA)</th>
                  <th className="py-2 pr-3 font-medium">Pelaku</th>
                  <th className="py-2 pr-3 font-medium">Aksi</th>
                  <th className="py-2 pr-3 font-medium">Target</th>
                  <th className="py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DFDC]/60">
                {adminData.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 text-[#5C6B66] whitespace-nowrap">
                      {formatWaktuWita(a.dibuat_pada)}
                    </td>
                    <td className="py-2 pr-3 font-medium text-[#14201C]">
                      {a.pelaku_nama ?? a.pelaku_user_id ?? 'Sistem'}
                    </td>
                    <td className="py-2 pr-3 font-mono font-semibold text-[#1F6F5C]">
                      {a.aksi}
                    </td>
                    <td className="py-2 pr-3 text-[#5C6B66]">
                      {a.target_tabel ?? '—'}
                    </td>
                    <td className="py-2 font-mono text-[11px] text-[#5C6B66]">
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
      ? 'Suhu Udara (°C)'
      : rule.parameter === 'kelembaban'
        ? 'Kelembaban Udara (%)'
        : rule.parameter === 'gas'
          ? 'Kualitas Udara / Gas (MQ)'
          : 'Deteksi Perangkat Offline (menit tanpa data)'

  return (
    <div className="rounded-2xl bg-[#F5F7F6] border border-[#D8DFDC]/80 p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-sm text-[#14201C]">{judul}</span>
        <label className="inline-flex items-center gap-1.5 font-semibold text-[#14201C]">
          <input
            type="checkbox"
            checked={aktif}
            onChange={(e) => setAktif(e.target.checked)}
          />
          <span>Aturan Aktif</span>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[#5C6B66] mb-0.5">Batas Waspada</label>
          <input
            type="number"
            step="0.5"
            value={waspada}
            onChange={(e) => setWaspada(e.target.value)}
            placeholder="Kosong = tidak ada"
            className="w-full rounded-xl border border-[#D8DFDC] bg-white px-2.5 py-1.5 text-sm text-[#14201C]"
          />
        </div>
        <div>
          <label className="block text-[#5C6B66] mb-0.5">Batas Bahaya</label>
          <input
            type="number"
            step="0.5"
            value={bahaya}
            onChange={(e) => setBahaya(e.target.value)}
            placeholder="Kosong = tidak ada"
            className="w-full rounded-xl border border-[#D8DFDC] bg-white px-2.5 py-1.5 text-sm text-[#14201C]"
          />
        </div>
      </div>

      {rule.parameter !== 'offline_perangkat' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[#5C6B66] mb-0.5">
                Durasi Waspada (mnt)
              </label>
              <input
                type="number"
                min={0}
                value={durWaspada}
                onChange={(e) => setDurWaspada(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-white px-2 py-1.5 text-[#14201C]"
              />
            </div>
            <div>
              <label className="block text-[#5C6B66] mb-0.5">
                Durasi Bahaya (mnt)
              </label>
              <input
                type="number"
                min={0}
                value={durBahaya}
                onChange={(e) => setDurBahaya(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-white px-2 py-1.5 text-[#14201C]"
              />
            </div>
            <div>
              <label className="block text-[#5C6B66] mb-0.5">
                Histeresis Mati (mnt)
              </label>
              <input
                type="number"
                min={0}
                value={histeresis}
                onChange={(e) => setHisteresis(e.target.value)}
                className="w-full rounded-xl border border-[#D8DFDC] bg-white px-2 py-1.5 text-[#14201C]"
              />
            </div>
          </div>

          <div>
            <div className="text-[#5C6B66] mb-1">
              Aksi Otomatis Saat Level Bahaya (Q10 &amp; Q11):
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
              await onSaved(`Ambang ${judul} berhasil diperbarui.`)
            } else {
              onError(res.error ?? 'Gagal menyimpan ambang')
            }
          })
        }
        className="bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-3.5 py-1.5 rounded-xl text-xs cursor-pointer"
      >
        Simpan Aturan
      </button>
    </div>
  )
}
