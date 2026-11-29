export type UserRole = 'admin' | 'peternak' | 'viewer'
export type PeranKandang = 'pengelola' | 'pencatat' | 'pemantau'
export type CoopStatus = 'prototipe' | 'pilot' | 'aktif' | 'nonaktif'
export type DeviceJenis = 'esp32'
export type AktuatorJenis = 'kipas' | 'exhaust' | 'pompa'
export type AktuatorMode = 'otomatis' | 'manual'
export type PerintahJenis = 'nyala' | 'mati' | 'mode_otomatis' | 'mode_manual'
export type PerintahSumber = 'manual' | 'otomatis' | 'sinkronisasi'
export type PerintahStatus = 'menunggu' | 'terkirim' | 'dikonfirmasi' | 'gagal'
export type ParameterPantau = 'suhu' | 'kelembaban' | 'gas' | 'offline_perangkat'
export type AlertLevel = 'waspada' | 'bahaya'
export type StatusKeamanan = 'aman' | 'waspada' | 'bahaya'
export type PeriodeJenis = 'jam' | 'hari'
export type HadirStatus = 'terdaftar' | 'hadir' | 'tidak_hadir'
export type WorkshopStatus = 'draf' | 'buka' | 'tutup' | 'selesai'

export interface UserProfile {
  id: string
  nama: string
  email: string
  role: UserRole
  telegram_chat_id: string | null
  telegram_kode_tautan?: string | null
  terima_alarm_semua: boolean
  wajib_ganti_password: boolean
  aktif: boolean
  dibuat_pada: string
}

export interface Coop {
  id: string
  nama: string
  lokasi: string | null
  kapasitas_ekor: number
  jumlah_uji_ekor: number | null
  ukuran_kandang: string | null
  status: CoopStatus
  zona_waktu: string
  tanggal_mulai_uji: string | null
  tanggal_selesai_uji: string | null
  dibuat_pada: string
}

export interface CoopMember {
  user_id: string
  coop_id: string
  peran_di_kandang: PeranKandang
  terima_alarm: boolean
  dibuat_pada: string
  user_nama?: string
  user_email?: string
  user_role?: UserRole
  user_telegram_chat_id?: string | null
}

export interface Device {
  id: string
  coop_id: string
  nama: string
  jenis: DeviceJenis
  token_hash?: string
  token_aktif: boolean
  token_dibuat_pada: string
  status_online: boolean
  terakhir_kirim_pada: string | null
  versi_firmware: string | null
  dibuat_pada: string
}

export interface SensorReading {
  id: number
  device_id: string
  coop_id: string
  suhu_c: number | null
  suhu_tanah_c: number | null
  kelembaban_pct: number | null
  gas_nilai: number | null
  kipas_aktif: boolean | null
  pompa_aktif: boolean | null
  rssi_wifi: number | null
  dibaca_pada: string
  diterima_pada: string
}

export interface ActuatorState {
  id: string
  coop_id: string
  device_id: string | null
  jenis_aktuator: AktuatorJenis
  nomor_unit: number
  nama: string | null
  menyala: boolean
  mode: AktuatorMode
  menyala_sejak: string | null
  durasi_maks_menit: number | null
  aktif: boolean
  diperbarui_pada: string
}

export interface ControlCommand {
  id: string
  coop_id: string
  device_id: string | null
  jenis_aktuator: AktuatorJenis
  nomor_unit: number
  perintah: PerintahJenis
  sumber: PerintahSumber
  oleh_user_id: string | null
  oleh_user_nama?: string | null
  alasan: string | null
  status_kirim: PerintahStatus
  dibuat_pada: string
  terkirim_pada: string | null
  dikonfirmasi_pada: string | null
}

export interface ThresholdRule {
  id: string
  coop_id: string
  parameter: ParameterPantau
  batas_waspada: number | null
  batas_bahaya: number | null
  aksi_aktuator: AktuatorJenis[]
  durasi_waspada_menit: number
  durasi_bahaya_menit: number
  histeresis_menit: number
  aktif: boolean
  diperbarui_oleh: string | null
  diperbarui_pada: string
}

export interface AlertRecord {
  id: string
  coop_id: string
  device_id: string | null
  parameter: ParameterPantau
  level: AlertLevel
  nilai_saat_kejadian: number | null
  ambang_dilewati: number | null
  pesan: string
  telegram_terkirim: boolean
  terkirim_pada: string | null
  terakhir_dikirim_ulang_pada: string | null
  selesai_pada: string | null
  dibuat_pada: string
}

export interface ThresholdState {
  coop_id: string
  parameter: ParameterPantau
  waspada_sejak: string | null
  bahaya_sejak: string | null
  aman_sejak: string | null
  aksi_aktif: boolean
  alert_aktif_id: string | null
  terakhir_dibaca_pada: string | null
}

export interface ProductionLog {
  id: string
  coop_id: string
  tanggal: string // YYYY-MM-DD
  telur_butir: number
  telur_rusak_butir: number | null
  pakan_gram: number | null
  ayam_sakit_ekor: number
  ayam_mati_ekor: number
  catatan: string | null
  diisi_oleh: string
  diisi_oleh_nama?: string
  dibuat_pada: string
  diperbarui_oleh: string | null
  diperbarui_pada: string
}

export interface ReadingSummary {
  id: number
  coop_id: string
  jenis_periode: PeriodeJenis
  periode_mulai: string
  suhu_rata2: number | null
  suhu_min: number | null
  suhu_maks: number | null
  suhu_tanah_rata2: number | null
  kelembaban_rata2: number | null
  gas_rata2: number | null
  gas_maks: number | null
  jumlah_bacaan: number
  jumlah_alarm: number
  dihitung_pada: string
}

export interface Workshop {
  id: string
  judul: string
  deskripsi: string | null
  jadwal_mulai: string | null
  jadwal_selesai: string | null
  lokasi: string | null
  kuota: number | null
  status: WorkshopStatus
  jumlah_terdaftar?: number
  dibuat_pada: string
  diperbarui_pada: string
}

export interface WorkshopRegistration {
  id: string
  workshop_id: string
  nama: string
  kontak_wa: string
  asal: string | null
  sudah_beternak: boolean | null
  jumlah_ayam_dimiliki: number | null
  status_hadir: HadirStatus
  terdaftar_pada: string
}

export interface AuditLog {
  id: number
  pelaku_user_id: string | null
  pelaku_nama?: string | null
  aksi: string
  target_tabel: string | null
  target_id: string | null
  detail: Record<string, unknown> | null
  dibuat_pada: string
}

export interface DeviceReadingPayload {
  device_id: string
  dibaca_pada?: string
  suhu_c?: number | null
  kelembaban_pct?: number | null
  suhu_tanah_c?: number | null
  gas_nilai?: number | null
  kipas_aktif?: boolean | null
  pompa_aktif?: boolean | null
  rssi_wifi?: number | null
  aktuator_status?: Array<{
    aktuator: AktuatorJenis
    unit: number
    menyala: boolean
    mode?: AktuatorMode
  }>
  ack_command_ids?: string[]
}

