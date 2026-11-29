import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import {
  ActuatorState,
  AlertRecord,
  AuditLog,
  ControlCommand,
  Coop,
  CoopMember,
  Device,
  ProductionLog,
  ReadingSummary,
  SensorReading,
  ThresholdRule,
  ThresholdState,
  UserProfile,
  Workshop,
  WorkshopRegistration,
} from './types'
import { hashTokenSha256 } from './crypto-hash'
import { geserTanggalYmd, tanggalLokalSekarang } from './waktu'

export interface LocalUserWithPassword extends UserProfile {
  password_hash: string
}

export interface LocalDatabaseSchema {
  users: LocalUserWithPassword[]
  coops: Coop[]
  coop_members: CoopMember[]
  devices: Device[]
  sensor_readings: SensorReading[]
  actuator_states: ActuatorState[]
  control_commands: ControlCommand[]
  thresholds: ThresholdRule[]
  alerts: AlertRecord[]
  threshold_states: ThresholdState[]
  production_logs: ProductionLog[]
  reading_summaries: ReadingSummary[]
  workshops: Workshop[]
  workshop_registrations: WorkshopRegistration[]
  audit_logs: AuditLog[]
  seq_reading_id: number
  seq_summary_id: number
  seq_audit_id: number
}

const DATA_DIR = path.join(process.cwd(), '.data')
const DB_FILE = path.join(DATA_DIR, 'kasubi-local.json')

export const COOP_PROTOTIPE_ID = '11111111-1111-4111-8111-111111111111'
export const COOP_PILOT_SIGI_ID = '99999999-9999-4999-8999-999999999999'
export const DEVICE_PROTOTIPE_ID = '22222222-2222-4222-8222-222222222222'
export const DEVICE_PILOT_SIGI_ID = '88888888-8888-4888-8888-888888888888'
export const WORKSHOP_DEFAULT_ID = '33333333-3333-4333-8333-333333333333'

export const USER_ADMIN_ID = 'aaaa1111-1111-4111-8111-111111111111'
export const USER_PAK_R_ID = 'bbbb2222-2222-4222-8222-222222222222'
export const USER_SIGI_ID = 'cccc3333-3333-4333-8333-333333333333'
export const USER_VIEWER_ID = 'dddd4444-4444-4444-8444-444444444444'

function buatDataAwal(): LocalDatabaseSchema {
  const sekarang = new Date()
  const sekarangIso = sekarang.toISOString()
  const hariIni = tanggalLokalSekarang('Asia/Makassar')
  const mulaiUji = geserTanggalYmd(hariIni, -14)

  const users: LocalUserWithPassword[] = [
    {
      id: USER_ADMIN_ID,
      nama: 'Dareean (Admin Tim Kasubi)',
      email: 'dareean@kasubi.id',
      role: 'admin',
      telegram_chat_id: '100200301',
      telegram_kode_tautan: 'KSB-ADMIN01',
      terima_alarm_semua: true,
      wajib_ganti_password: false,
      aktif: true,
      dibuat_pada: sekarangIso,
      password_hash: hashTokenSha256('kasubi2026'),
    },
    {
      id: USER_PAK_R_ID,
      nama: 'Pak R (Peternak Prototipe Palu)',
      email: 'pak.r@kasubi.id',
      role: 'peternak',
      telegram_chat_id: '100200302',
      telegram_kode_tautan: 'KSB-PAKR02',
      terima_alarm_semua: false,
      wajib_ganti_password: false,
      aktif: true,
      dibuat_pada: sekarangIso,
      password_hash: hashTokenSha256('peternak123'),
    },
    {
      id: USER_SIGI_ID,
      nama: 'Bu Siti (Peternak Pilot Sigi)',
      email: 'peternak.sigi@kasubi.id',
      role: 'peternak',
      telegram_chat_id: null,
      telegram_kode_tautan: 'KSB-SIGI03',
      terima_alarm_semua: false,
      wajib_ganti_password: false,
      aktif: true,
      dibuat_pada: sekarangIso,
      password_hash: hashTokenSha256('sigi123'),
    },
    {
      id: USER_VIEWER_ID,
      nama: 'Qhiran — RINOYA (Pemantau)',
      email: 'viewer@kasubi.id',
      role: 'viewer',
      telegram_chat_id: null,
      telegram_kode_tautan: 'KSB-VIEW04',
      terima_alarm_semua: false,
      wajib_ganti_password: false,
      aktif: true,
      dibuat_pada: sekarangIso,
      password_hash: hashTokenSha256('viewer123'),
    },
  ]

  const coops: Coop[] = [
    {
      id: COOP_PROTOTIPE_ID,
      nama: 'Smart Coop Prototipe — Palu',
      lokasi: 'Kec. Mantikulore, Kota Palu, Sulawesi Tengah',
      kapasitas_ekor: 12,
      jumlah_uji_ekor: 6,
      ukuran_kandang: '2 × 2 × 4 m',
      status: 'prototipe',
      zona_waktu: 'Asia/Makassar',
      tanggal_mulai_uji: mulaiUji,
      tanggal_selesai_uji: null,
      dibuat_pada: sekarangIso,
    },
    {
      id: COOP_PILOT_SIGI_ID,
      nama: 'Smart Coop Pilot 01 — Sigi',
      lokasi: 'Kab. Sigi, Sulawesi Tengah',
      kapasitas_ekor: 12,
      jumlah_uji_ekor: 6,
      ukuran_kandang: '2 × 2 × 4 m',
      status: 'pilot',
      zona_waktu: 'Asia/Makassar',
      tanggal_mulai_uji: geserTanggalYmd(hariIni, -7),
      tanggal_selesai_uji: null,
      dibuat_pada: sekarangIso,
    },
  ]

  const coop_members: CoopMember[] = [
    {
      user_id: USER_PAK_R_ID,
      coop_id: COOP_PROTOTIPE_ID,
      peran_di_kandang: 'pengelola',
      terima_alarm: true,
      dibuat_pada: sekarangIso,
    },
    {
      user_id: USER_VIEWER_ID,
      coop_id: COOP_PROTOTIPE_ID,
      peran_di_kandang: 'pemantau',
      terima_alarm: false,
      dibuat_pada: sekarangIso,
    },
    {
      user_id: USER_SIGI_ID,
      coop_id: COOP_PILOT_SIGI_ID,
      peran_di_kandang: 'pengelola',
      terima_alarm: true,
      dibuat_pada: sekarangIso,
    },
  ]

  const satuMenitLalu = new Date(sekarang.getTime() - 40 * 1000).toISOString()

  const devices: Device[] = [
    {
      id: DEVICE_PROTOTIPE_ID,
      coop_id: COOP_PROTOTIPE_ID,
      nama: 'ESP32 Prototipe 01',
      jenis: 'esp32',
      token_hash: hashTokenSha256('kasubi-dev-token-prototipe-01'),
      token_aktif: true,
      token_dibuat_pada: sekarangIso,
      status_online: true,
      terakhir_kirim_pada: satuMenitLalu,
      versi_firmware: 'v1.1.0-esp32',
      dibuat_pada: sekarangIso,
    },
    {
      id: DEVICE_PILOT_SIGI_ID,
      coop_id: COOP_PILOT_SIGI_ID,
      nama: 'ESP32 Pilot Sigi 01',
      jenis: 'esp32',
      token_hash: hashTokenSha256('kasubi-dev-token-sigi-01'),
      token_aktif: true,
      token_dibuat_pada: sekarangIso,
      status_online: true,
      terakhir_kirim_pada: satuMenitLalu,
      versi_firmware: 'v1.1.0-esp32',
      dibuat_pada: sekarangIso,
    },
  ]

  const actuator_states: ActuatorState[] = [
    {
      id: 'act-1',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      jenis_aktuator: 'kipas',
      nomor_unit: 1,
      nama: 'Kipas Sirkulasi 1',
      menyala: false,
      mode: 'otomatis',
      menyala_sejak: null,
      durasi_maks_menit: null,
      aktif: true,
      diperbarui_pada: satuMenitLalu,
    },
    {
      id: 'act-2',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      jenis_aktuator: 'exhaust',
      nomor_unit: 1,
      nama: 'Exhaust Fan 12" #1',
      menyala: false,
      mode: 'otomatis',
      menyala_sejak: null,
      durasi_maks_menit: null,
      aktif: true,
      diperbarui_pada: satuMenitLalu,
    },
    {
      id: 'act-3',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      jenis_aktuator: 'exhaust',
      nomor_unit: 2,
      nama: 'Exhaust Fan 12" #2',
      menyala: false,
      mode: 'otomatis',
      menyala_sejak: null,
      durasi_maks_menit: null,
      aktif: true,
      diperbarui_pada: satuMenitLalu,
    },
    {
      id: 'act-4',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      jenis_aktuator: 'pompa',
      nomor_unit: 1,
      nama: 'Pompa Air Minum',
      menyala: false,
      mode: 'manual',
      menyala_sejak: null,
      durasi_maks_menit: 15,
      aktif: true,
      diperbarui_pada: satuMenitLalu,
    },
    {
      id: 'act-5',
      coop_id: COOP_PILOT_SIGI_ID,
      device_id: DEVICE_PILOT_SIGI_ID,
      jenis_aktuator: 'exhaust',
      nomor_unit: 1,
      nama: 'Exhaust Fan 12" #1',
      menyala: false,
      mode: 'otomatis',
      menyala_sejak: null,
      durasi_maks_menit: null,
      aktif: true,
      diperbarui_pada: satuMenitLalu,
    },
    {
      id: 'act-6',
      coop_id: COOP_PILOT_SIGI_ID,
      device_id: DEVICE_PILOT_SIGI_ID,
      jenis_aktuator: 'pompa',
      nomor_unit: 1,
      nama: 'Pompa Air Minum',
      menyala: false,
      mode: 'manual',
      menyala_sejak: null,
      durasi_maks_menit: 15,
      aktif: true,
      diperbarui_pada: satuMenitLalu,
    },
  ]

  const thresholds: ThresholdRule[] = []
  for (const coopId of [COOP_PROTOTIPE_ID, COOP_PILOT_SIGI_ID]) {
    thresholds.push(
      {
        id: crypto.randomUUID(),
        coop_id: coopId,
        parameter: 'suhu',
        batas_waspada: 30,
        batas_bahaya: 32,
        aksi_aktuator: ['kipas', 'exhaust'],
        durasi_waspada_menit: 10,
        durasi_bahaya_menit: 5,
        histeresis_menit: 5,
        aktif: true,
        diperbarui_oleh: USER_ADMIN_ID,
        diperbarui_pada: sekarangIso,
      },
      {
        id: crypto.randomUUID(),
        coop_id: coopId,
        parameter: 'gas',
        batas_waspada: 400,
        batas_bahaya: 550,
        aksi_aktuator: ['exhaust'],
        durasi_waspada_menit: 10,
        durasi_bahaya_menit: 5,
        histeresis_menit: 5,
        aktif: true,
        diperbarui_oleh: USER_ADMIN_ID,
        diperbarui_pada: sekarangIso,
      },
      {
        id: crypto.randomUUID(),
        coop_id: coopId,
        parameter: 'kelembaban',
        batas_waspada: 80,
        batas_bahaya: null,
        aksi_aktuator: [],
        durasi_waspada_menit: 30,
        durasi_bahaya_menit: 0,
        histeresis_menit: 5,
        aktif: true,
        diperbarui_oleh: USER_ADMIN_ID,
        diperbarui_pada: sekarangIso,
      },
      {
        id: crypto.randomUUID(),
        coop_id: coopId,
        parameter: 'offline_perangkat',
        batas_waspada: 5,
        batas_bahaya: 15,
        aksi_aktuator: [],
        durasi_waspada_menit: 0,
        durasi_bahaya_menit: 0,
        histeresis_menit: 0,
        aktif: true,
        diperbarui_oleh: USER_ADMIN_ID,
        diperbarui_pada: sekarangIso,
      }
    )
  }

  // Buat bacaan sensor historis (tiap 15 menit selama 7 hari terakhir + tiap menit 30 menit terakhir)
  const sensor_readings: SensorReading[] = []
  let seqReading = 1
  const tujuhHariLaluMs = sekarang.getTime() - 7 * 24 * 3600 * 1000
  const tigaPuluhMenitLaluMs = sekarang.getTime() - 30 * 60 * 1000

  for (let t = tujuhHariLaluMs; t < tigaPuluhMenitLaluMs; t += 15 * 60 * 1000) {
    const dt = new Date(t)
    const jamWita = (dt.getUTCHours() + 8) % 24
    const gelombangSiang = Math.sin(((jamWita - 6) / 24) * Math.PI * 2)
    const suhu = Number((28.4 + gelombangSiang * 3.1 + ((t / 900000) % 3) * 0.15).toFixed(1))
    const suhuTanah = Number((suhu - 1.6).toFixed(1))
    const kelembaban = Number((70 - gelombangSiang * 8 + ((t / 900000) % 4) * 0.5).toFixed(1))
    const gas = Math.round(310 + Math.max(0, gelombangSiang) * 75 + ((t / 900000) % 5) * 6)
    const kipasNyala = suhu >= 31.5

    sensor_readings.push({
      id: seqReading++,
      device_id: DEVICE_PROTOTIPE_ID,
      coop_id: COOP_PROTOTIPE_ID,
      suhu_c: suhu,
      suhu_tanah_c: suhuTanah,
      kelembaban_pct: kelembaban,
      gas_nilai: gas,
      kipas_aktif: kipasNyala,
      pompa_aktif: false,
      rssi_wifi: -64,
      dibaca_pada: dt.toISOString(),
      diterima_pada: dt.toISOString(),
    })
  }

  for (let m = 30; m >= 1; m--) {
    const dt = new Date(sekarang.getTime() - m * 60 * 1000)
    const suhu = Number((28.8 + Math.sin(m / 5) * 0.5).toFixed(1))
    const kelembaban = Number((69.2 + Math.cos(m / 6) * 1.4).toFixed(1))
    const gas = Math.round(328 + Math.sin(m / 4) * 18)
    sensor_readings.push({
      id: seqReading++,
      device_id: DEVICE_PROTOTIPE_ID,
      coop_id: COOP_PROTOTIPE_ID,
      suhu_c: suhu,
      suhu_tanah_c: Number((suhu - 1.4).toFixed(1)),
      kelembaban_pct: kelembaban,
      gas_nilai: gas,
      kipas_aktif: false,
      pompa_aktif: false,
      rssi_wifi: -63,
      dibaca_pada: dt.toISOString(),
      diterima_pada: dt.toISOString(),
    })
  }

  // Bacaan terbaru untuk kandang Pilot Sigi
  sensor_readings.push({
    id: seqReading++,
    device_id: DEVICE_PILOT_SIGI_ID,
    coop_id: COOP_PILOT_SIGI_ID,
    suhu_c: 29.1,
    suhu_tanah_c: 27.6,
    kelembaban_pct: 71.0,
    gas_nilai: 315,
    kipas_aktif: false,
    pompa_aktif: false,
    rssi_wifi: -68,
    dibaca_pada: satuMenitLalu,
    diterima_pada: satuMenitLalu,
  })

  // Ringkasan bacaan per jam (30 hari terakhir) & per hari (14 hari terakhir)
  const reading_summaries: ReadingSummary[] = []
  let seqSummary = 1
  const tigaPuluhHariLaluJam =
    Math.floor((sekarang.getTime() - 30 * 24 * 3600 * 1000) / 3600000) * 3600000
  const jamSekarang = Math.floor(sekarang.getTime() / 3600000) * 3600000

  for (let t = tigaPuluhHariLaluJam; t < jamSekarang; t += 3600000) {
    const dt = new Date(t)
    const jamWita = (dt.getUTCHours() + 8) % 24
    const g = Math.sin(((jamWita - 6) / 24) * Math.PI * 2)
    const rata = Number((28.5 + g * 2.9).toFixed(2))
    reading_summaries.push({
      id: seqSummary++,
      coop_id: COOP_PROTOTIPE_ID,
      jenis_periode: 'jam',
      periode_mulai: dt.toISOString(),
      suhu_rata2: rata,
      suhu_min: Number((rata - 0.8).toFixed(2)),
      suhu_maks: Number((rata + 1.1).toFixed(2)),
      suhu_tanah_rata2: Number((rata - 1.5).toFixed(2)),
      kelembaban_rata2: Number((70.5 - g * 6.5).toFixed(2)),
      gas_rata2: Math.round(320 + Math.max(0, g) * 65),
      gas_maks: Math.round(355 + Math.max(0, g) * 85),
      jumlah_bacaan: 60,
      jumlah_alarm: rata + 1.1 >= 32 ? 1 : 0,
      dihitung_pada: sekarangIso,
    })
  }

  for (let h = -14; h <= -1; h++) {
    const tgl = geserTanggalYmd(hariIni, h)
    const periodeMulai = new Date(`${tgl}T00:00:00+08:00`).toISOString()
    const variasi = ((Math.abs(h) % 4) - 1.5) * 0.3
    reading_summaries.push({
      id: seqSummary++,
      coop_id: COOP_PROTOTIPE_ID,
      jenis_periode: 'hari',
      periode_mulai: periodeMulai,
      suhu_rata2: Number((28.9 + variasi).toFixed(2)),
      suhu_min: Number((25.8 + variasi).toFixed(2)),
      suhu_maks: Number((32.2 + variasi).toFixed(2)),
      suhu_tanah_rata2: Number((27.3 + variasi).toFixed(2)),
      kelembaban_rata2: Number((70.2 - variasi * 2).toFixed(2)),
      gas_rata2: Math.round(335 + variasi * 20),
      gas_maks: Math.round(415 + variasi * 25),
      jumlah_bacaan: 1440,
      jumlah_alarm: h === -2 || h === -6 ? 1 : 0,
      dihitung_pada: sekarangIso,
    })
  }

  // Contoh riwayat alarm yang sudah selesai (agar grafik & tabel alarm punya data nyata untuk diinspeksi)
  const kemarinSiang = new Date(sekarang.getTime() - 26 * 3600 * 1000)
  const kemarinSiangSelesai = new Date(kemarinSiang.getTime() + 27 * 60 * 1000)
  const limaHariLalu = new Date(sekarang.getTime() - 5 * 24 * 3600 * 1000)
  const limaHariLaluSelesai = new Date(limaHariLalu.getTime() + 18 * 60 * 1000)

  const alerts: AlertRecord[] = [
    {
      id: 'alert-hist-1',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      parameter: 'suhu',
      level: 'bahaya',
      nilai_saat_kejadian: 33.1,
      ambang_dilewati: 32,
      pesan: [
        'BAHAYA — Smart Coop Prototipe — Palu',
        'Suhu kandang 33,1°C (ambang bahaya: di atas 32,0°C)',
        'Waktu: 14.20 WITA',
        'Tindakan sistem: kipas dan exhaust dinyalakan otomatis.',
        'Buka dashboard untuk melihat kondisi terkini dan mengambil alih kontrol bila perlu.',
      ].join('\n'),
      telegram_terkirim: true,
      terkirim_pada: kemarinSiang.toISOString(),
      terakhir_dikirim_ulang_pada: null,
      selesai_pada: kemarinSiangSelesai.toISOString(),
      dibuat_pada: kemarinSiang.toISOString(),
    },
    {
      id: 'alert-hist-2',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      parameter: 'gas',
      level: 'waspada',
      nilai_saat_kejadian: 428,
      ambang_dilewati: 400,
      pesan: [
        'WASPADA — Smart Coop Prototipe — Palu',
        'Kualitas udara / gas 428 (ambang waspada: di atas 400)',
        'Waktu: 13.10 WITA',
        'Tindakan sistem: belum menyalakan aktuator (menunggu level bahaya).',
        'Buka dashboard untuk melihat kondisi terkini dan mengambil alih kontrol bila perlu.',
      ].join('\n'),
      telegram_terkirim: true,
      terkirim_pada: limaHariLalu.toISOString(),
      terakhir_dikirim_ulang_pada: null,
      selesai_pada: limaHariLaluSelesai.toISOString(),
      dibuat_pada: limaHariLalu.toISOString(),
    },
  ]

  const control_commands: ControlCommand[] = [
    {
      id: 'cmd-hist-1',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      jenis_aktuator: 'kipas',
      nomor_unit: 1,
      perintah: 'nyala',
      sumber: 'otomatis',
      oleh_user_id: null,
      alasan: 'suhu 33,1°C > 32°C selama 5 menit',
      status_kirim: 'dikonfirmasi',
      dibuat_pada: kemarinSiang.toISOString(),
      terkirim_pada: kemarinSiang.toISOString(),
      dikonfirmasi_pada: new Date(kemarinSiang.getTime() + 4000).toISOString(),
    },
    {
      id: 'cmd-hist-2',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      jenis_aktuator: 'exhaust',
      nomor_unit: 1,
      perintah: 'nyala',
      sumber: 'otomatis',
      oleh_user_id: null,
      alasan: 'suhu 33,1°C > 32°C selama 5 menit',
      status_kirim: 'dikonfirmasi',
      dibuat_pada: kemarinSiang.toISOString(),
      terkirim_pada: kemarinSiang.toISOString(),
      dikonfirmasi_pada: new Date(kemarinSiang.getTime() + 5000).toISOString(),
    },
    {
      id: 'cmd-hist-3',
      coop_id: COOP_PROTOTIPE_ID,
      device_id: DEVICE_PROTOTIPE_ID,
      jenis_aktuator: 'kipas',
      nomor_unit: 1,
      perintah: 'mati',
      sumber: 'otomatis',
      oleh_user_id: null,
      alasan: 'suhu kembali aman (29,4°C) bertahan 5 menit (histeresis)',
      status_kirim: 'dikonfirmasi',
      dibuat_pada: kemarinSiangSelesai.toISOString(),
      terkirim_pada: kemarinSiangSelesai.toISOString(),
      dikonfirmasi_pada: new Date(kemarinSiangSelesai.getTime() + 4000).toISOString(),
    },
  ]

  // Catatan produksi harian 14 hari terakhir (sengaja 1 hari bolong pada h = -3 agar fitur deteksi tanggal kosong terlihat jelas)
  const production_logs: ProductionLog[] = []
  for (let h = -14; h <= -1; h++) {
    if (h === -3) continue // sengaja dikosongkan sebagai contoh tanggal belum diisi (Modul E)
    const tgl = geserTanggalYmd(hariIni, h)
    const telur = 5 + (Math.abs(h) % 2) // 5–6 butir dari 6 ekor ayam uji
    production_logs.push({
      id: crypto.randomUUID(),
      coop_id: COOP_PROTOTIPE_ID,
      tanggal: tgl,
      telur_butir: telur,
      telur_rusak_butir: h === -8 ? 1 : 0,
      pakan_gram: 720,
      ayam_sakit_ekor: h === -9 ? 1 : 0,
      ayam_mati_ekor: 0,
      catatan:
        h === -9
          ? '1 ekor terlihat lesu siang hari, diberi vitamin di air minum'
          : h === -5
            ? 'Ganti sekam dan pembersihan tempat minum'
            : null,
      diisi_oleh: USER_PAK_R_ID,
      dibuat_pada: new Date(`${tgl}T09:00:00+08:00`).toISOString(),
      diperbarui_oleh: USER_PAK_R_ID,
      diperbarui_pada: new Date(`${tgl}T09:00:00+08:00`).toISOString(),
    })
  }

  const workshops: Workshop[] = [
    {
      id: WORKSHOP_DEFAULT_ID,
      judul:
        'Workshop Household Smart Farming: Budidaya Ayam Petelur Skala Rumah Tangga Berbasis Smart Coop IoT',
      deskripsi:
        'Pelatihan praktis bersama Tim Kasubi (SAUDAGRO + Sekolah Tani Muda Indonesia + RINOYA UNTAD) tentang manajemen kandang sehat, pemantauan suhu & amonia otomatis dari ponsel, serta pencatatan produksi telur harian.',
      jadwal_mulai: '2026-12-05T01:00:00Z',
      jadwal_selesai: '2026-12-05T05:00:00Z',
      lokasi: '[Placeholder Lokasi — Aula Sekolah Tani Muda / Kampus UNTAD, Kota Palu]',
      kuota: 15,
      status: 'buka',
      dibuat_pada: sekarangIso,
      diperbarui_pada: sekarangIso,
    },
  ]

  const workshop_registrations: WorkshopRegistration[] = [
    {
      id: 'wreg-1',
      workshop_id: WORKSHOP_DEFAULT_ID,
      nama: 'Ibu Rahmawati',
      kontak_wa: '081245678901',
      asal: 'Kel. Tondo, Kota Palu',
      sudah_beternak: false,
      jumlah_ayam_dimiliki: 0,
      status_hadir: 'terdaftar',
      terdaftar_pada: sekarangIso,
    },
    {
      id: 'wreg-2',
      workshop_id: WORKSHOP_DEFAULT_ID,
      nama: 'Pak Herman',
      kontak_wa: '085241112233',
      asal: 'Birobuli, Kota Palu',
      sudah_beternak: true,
      jumlah_ayam_dimiliki: 8,
      status_hadir: 'terdaftar',
      terdaftar_pada: sekarangIso,
    },
  ]

  const audit_logs: AuditLog[] = [
    {
      id: 1,
      pelaku_user_id: USER_ADMIN_ID,
      aksi: 'inisialisasi_sistem',
      target_tabel: 'coops',
      target_id: COOP_PROTOTIPE_ID,
      detail: { keterangan: 'Kandang prototipe & perangkat awal didaftarkan' },
      dibuat_pada: sekarangIso,
    },
  ]

  return {
    users,
    coops,
    coop_members,
    devices,
    sensor_readings,
    actuator_states,
    control_commands,
    thresholds,
    alerts,
    threshold_states: [],
    production_logs,
    reading_summaries,
    workshops,
    workshop_registrations,
    audit_logs,
    seq_reading_id: seqReading,
    seq_summary_id: seqSummary,
    seq_audit_id: 2,
  }
}

let cachedDb: LocalDatabaseSchema | null = null

export function readLocalDb(): LocalDatabaseSchema {
  if (cachedDb) {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8')
        cachedDb = JSON.parse(raw) as LocalDatabaseSchema
        return cachedDb
      }
    } catch {
      // Gunakan cache memori bila gagal baca disk
      return cachedDb
    }
  }

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8')
      cachedDb = JSON.parse(raw) as LocalDatabaseSchema
      return cachedDb
    }
  } catch {
    // Abaikan bila sistem file read-only
  }

  const awal = buatDataAwal()
  cachedDb = awal
  writeLocalDb(awal)
  return awal
}

export function writeLocalDb(db: LocalDatabaseSchema): void {
  cachedDb = db
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8')
  } catch {
    // Abaikan bila gagal tulis disk
  }
}

