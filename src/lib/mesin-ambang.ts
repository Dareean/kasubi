import crypto from 'crypto'
import {
  ActuatorState,
  AlertLevel,
  AlertRecord,
  ControlCommand,
  Device,
  DeviceReadingPayload,
  ParameterPantau,
  SensorReading,
  ThresholdRule,
  ThresholdState,
} from './types'
import { isSupabaseConfigured } from './supabase/client'
import { createSupabaseAdminClient } from './supabase/admin'
import { readLocalDb, writeLocalDb } from './local-store'
import {
  buatPerintahKontrol,
  getCoopById,
  getPenerimaTelegramKandang,
  konfirmasiPerintahPerangkat,
} from './db'
import {
  kirimPesanTelegramKeChatIds,
  satuanParameter,
  susunPesanAlarmTelegram,
  susunPesanKembaliAmanTelegram,
} from './telegram'
import { formatAngka } from './utils'

const ANTI_SPAM_MENIT = 30

export interface HasilProsesBacaan {
  reading: SensorReading
  adalahDataBufferLama: boolean
  alarmDibuatAtauDiperbarui: AlertRecord[]
  alarmDitutup: AlertRecord[]
  perintahOtomatisDibuat: ControlCommand[]
}

async function getThresholdState(
  coopId: string,
  parameter: ParameterPantau
): Promise<ThresholdState> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data } = await admin
      .from('threshold_states')
      .select('*')
      .eq('coop_id', coopId)
      .eq('parameter', parameter)
      .maybeSingle()
    if (data) return data as ThresholdState
    const awal: ThresholdState = {
      coop_id: coopId,
      parameter,
      waspada_sejak: null,
      bahaya_sejak: null,
      aman_sejak: null,
      aksi_aktif: false,
      alert_aktif_id: null,
      terakhir_dibaca_pada: null,
    }
    await admin.from('threshold_states').insert(awal)
    return awal
  }

  const db = readLocalDb()
  let st = db.threshold_states.find(
    (s) => s.coop_id === coopId && s.parameter === parameter
  )
  if (!st) {
    st = {
      coop_id: coopId,
      parameter,
      waspada_sejak: null,
      bahaya_sejak: null,
      aman_sejak: null,
      aksi_aktif: false,
      alert_aktif_id: null,
      terakhir_dibaca_pada: null,
    }
    db.threshold_states.push(st)
    writeLocalDb(db)
  }
  return st
}

async function simpanThresholdState(state: ThresholdState): Promise<void> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    await admin
      .from('threshold_states')
      .upsert(state, { onConflict: 'coop_id,parameter' })
    return
  }
  const db = readLocalDb()
  const idx = db.threshold_states.findIndex(
    (s) => s.coop_id === state.coop_id && s.parameter === state.parameter
  )
  if (idx >= 0) {
    db.threshold_states[idx] = state
  } else {
    db.threshold_states.push(state)
  }
  writeLocalDb(db)
}

async function getAlertAktifParameter(
  coopId: string,
  parameter: ParameterPantau
): Promise<AlertRecord | null> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data } = await admin
      .from('alerts')
      .select('*')
      .eq('coop_id', coopId)
      .eq('parameter', parameter)
      .is('selesai_pada', null)
      .order('dibuat_pada', { ascending: false })
      .limit(1)
      .maybeSingle()
    return (data as AlertRecord) ?? null
  }
  const db = readLocalDb()
  return (
    db.alerts.find(
      (a) =>
        a.coop_id === coopId &&
        a.parameter === parameter &&
        a.selesai_pada === null
    ) ?? null
  )
}

async function simpanAlertBaru(
  alert: Omit<AlertRecord, 'id'>
): Promise<AlertRecord> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data, error } = await admin
      .from('alerts')
      .insert(alert)
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal simpan alert')
    return data as AlertRecord
  }
  const db = readLocalDb()
  const baru: AlertRecord = {
    id: crypto.randomUUID(),
    ...alert,
  }
  db.alerts.unshift(baru)
  writeLocalDb(db)
  return baru
}

async function perbaruiAlert(
  id: string,
  patch: Partial<AlertRecord>
): Promise<AlertRecord | null> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data } = await admin
      .from('alerts')
      .update(patch)
      .eq('id', id)
      .select('*')
      .maybeSingle()
    return (data as AlertRecord) ?? null
  }
  const db = readLocalDb()
  const al = db.alerts.find((a) => a.id === id)
  if (!al) return null
  Object.assign(al, patch)
  writeLocalDb(db)
  return al
}

export async function prosesBacaanSensorMasuk(
  device: Device,
  payload: DeviceReadingPayload,
  opsi?: { lewatiDurasiMinimum?: boolean; langsungKonfirmasiOtomatis?: boolean }
): Promise<HasilProsesBacaan> {
  const sekarang = new Date()
  const diterimaIso = sekarang.toISOString()
  const dibacaDt = payload.dibaca_pada
    ? new Date(payload.dibaca_pada)
    : sekarang
  const dibacaIso = Number.isNaN(dibacaDt.getTime())
    ? diterimaIso
    : dibacaDt.toISOString()

  const coopId = device.coop_id
  const coop = await getCoopById(coopId)
  const namaKandang = coop?.nama ?? 'Smart Coop'
  const zonaWaktu = coop?.zona_waktu ?? 'Asia/Makassar'

  // Cek apakah bacaan ini lebih lama daripada bacaan terakhir yang sudah masuk (buffer lokal ESP32 — Bab 8.3)
  let waktuBacaTerakhirSebelumnya: string | null = null
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data: prev } = await admin
      .from('sensor_readings')
      .select('dibaca_pada')
      .eq('coop_id', coopId)
      .order('dibaca_pada', { ascending: false })
      .limit(1)
      .maybeSingle()
    waktuBacaTerakhirSebelumnya = prev?.dibaca_pada ?? null
  } else {
    const db = readLocalDb()
    const prev = db.sensor_readings
      .filter((r) => r.coop_id === coopId)
      .sort((a, b) => b.dibaca_pada.localeCompare(a.dibaca_pada))[0]
    waktuBacaTerakhirSebelumnya = prev?.dibaca_pada ?? null
  }

  const adalahDataBufferLama = Boolean(
    waktuBacaTerakhirSebelumnya &&
      new Date(dibacaIso).getTime() <
        new Date(waktuBacaTerakhirSebelumnya).getTime()
  )

  // Simpan baris sensor_readings (append-only — Bab 7.1)
  let reading: SensorReading
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data, error } = await admin
      .from('sensor_readings')
      .insert({
        device_id: device.id,
        coop_id: coopId,
        suhu_c: payload.suhu_c ?? null,
        suhu_tanah_c: payload.suhu_tanah_c ?? null,
        kelembaban_pct: payload.kelembaban_pct ?? null,
        gas_nilai: payload.gas_nilai ?? null,
        kipas_aktif: payload.kipas_aktif ?? null,
        pompa_aktif: payload.pompa_aktif ?? null,
        rssi_wifi: payload.rssi_wifi ?? null,
        dibaca_pada: dibacaIso,
        diterima_pada: diterimaIso,
      })
      .select('*')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal simpan bacaan')
    reading = data as SensorReading

    await admin
      .from('devices')
      .update({
        status_online: true,
        terakhir_kirim_pada: diterimaIso,
      })
      .eq('id', device.id)
  } else {
    const db = readLocalDb()
    reading = {
      id: db.seq_reading_id++,
      device_id: device.id,
      coop_id: coopId,
      suhu_c: payload.suhu_c ?? null,
      suhu_tanah_c: payload.suhu_tanah_c ?? null,
      kelembaban_pct: payload.kelembaban_pct ?? null,
      gas_nilai: payload.gas_nilai ?? null,
      kipas_aktif: payload.kipas_aktif ?? null,
      pompa_aktif: payload.pompa_aktif ?? null,
      rssi_wifi: payload.rssi_wifi ?? null,
      dibaca_pada: dibacaIso,
      diterima_pada: diterimaIso,
    }
    db.sensor_readings.push(reading)
    const devRow = db.devices.find((d) => d.id === device.id)
    if (devRow) {
      devRow.status_online = true
      devRow.terakhir_kirim_pada = diterimaIso
    }
    writeLocalDb(db)
  }

  // Konfirmasi perintah bila ESP32 menyertakan ack_command_ids
  if (payload.ack_command_ids && payload.ack_command_ids.length > 0) {
    await konfirmasiPerintahPerangkat(payload.ack_command_ids, device.id)
  }

  const alarmDibuatAtauDiperbarui: AlertRecord[] = []
  const alarmDitutup: AlertRecord[] = []
  const perintahOtomatisDibuat: ControlCommand[] = []

  // Tutup alarm offline_perangkat bila sebelumnya sempat offline
  const alertOfflineAktif = await getAlertAktifParameter(
    coopId,
    'offline_perangkat'
  )
  if (alertOfflineAktif) {
    const durasiMenit =
      (sekarang.getTime() - new Date(alertOfflineAktif.dibuat_pada).getTime()) /
      60000
    const ditutup = await perbaruiAlert(alertOfflineAktif.id, {
      selesai_pada: diterimaIso,
    })
    if (ditutup) alarmDitutup.push(ditutup)
    const chatIds = await getPenerimaTelegramKandang(coopId)
    const pesanAman = susunPesanKembaliAmanTelegram({
      namaKandang,
      parameter: 'offline_perangkat',
      levelTerakhir: alertOfflineAktif.level,
      nilaiSekarang: 0,
      waktuSelesaiIso: diterimaIso,
      durasiMenit,
      zonaWaktu,
    })
    await kirimPesanTelegramKeChatIds(chatIds, pesanAman)
  }

  // Bab 8.3: Bacaan buffer tidak boleh menimpa status yang lebih baru di dashboard
  if (adalahDataBufferLama) {
    return {
      reading,
      adalahDataBufferLama: true,
      alarmDibuatAtauDiperbarui,
      alarmDitutup,
      perintahOtomatisDibuat,
    }
  }

  // Perbarui status aktuator bila dilaporkan perangkat
  if (payload.aktuator_status && payload.aktuator_status.length > 0) {
    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient()!
      for (const st of payload.aktuator_status) {
        const patch: Record<string, unknown> = {
          menyala: st.menyala,
          diperbarui_pada: diterimaIso,
        }
        if (st.mode) patch.mode = st.mode
        await admin
          .from('actuator_states')
          .update(patch)
          .eq('coop_id', coopId)
          .eq('jenis_aktuator', st.aktuator)
          .eq('nomor_unit', st.unit)
      }
    } else {
      const db = readLocalDb()
      for (const st of payload.aktuator_status) {
        const act = db.actuator_states.find(
          (a) =>
            a.coop_id === coopId &&
            a.jenis_aktuator === st.aktuator &&
            a.nomor_unit === st.unit
        )
        if (act) {
          if (st.menyala && !act.menyala) act.menyala_sejak = diterimaIso
          if (!st.menyala) act.menyala_sejak = null
          act.menyala = st.menyala
          if (st.mode) act.mode = st.mode
          act.diperbarui_pada = diterimaIso
        }
      }
      writeLocalDb(db)
    }
  }

  // Ambil daftar thresholds & actuators kandang ini
  let rules: ThresholdRule[] = []
  let actuators: ActuatorState[] = []
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const [thrRes, actRes] = await Promise.all([
      admin.from('thresholds').select('*').eq('coop_id', coopId).eq('aktif', true),
      admin
        .from('actuator_states')
        .select('*')
        .eq('coop_id', coopId)
        .eq('aktif', true),
    ])
    rules = (thrRes.data ?? []) as ThresholdRule[]
    actuators = (actRes.data ?? []) as ActuatorState[]
  } else {
    const db = readLocalDb()
    rules = db.thresholds.filter((t) => t.coop_id === coopId && t.aktif)
    actuators = db.actuator_states.filter(
      (a) => a.coop_id === coopId && a.aktif
    )
  }

  const petaNilai: Array<{ param: ParameterPantau; nilai: number | null }> = [
    { param: 'suhu', nilai: reading.suhu_c },
    { param: 'kelembaban', nilai: reading.kelembaban_pct },
    { param: 'gas', nilai: reading.gas_nilai },
  ]

  const chatIdsKandang = await getPenerimaTelegramKandang(coopId)
  const waktuBacaMs = new Date(dibacaIso).getTime()

  for (const { param, nilai } of petaNilai) {
    // Bab 8.1: Nilai sensor yang gagal dibaca dikirim sebagai null, bukan 0
    if (nilai === null || nilai === undefined || Number.isNaN(Number(nilai))) {
      continue
    }
    const rule = rules.find((r) => r.parameter === param)
    if (!rule || !rule.aktif) continue

    const st = await getThresholdState(coopId, param)
    st.terakhir_dibaca_pada = dibacaIso

    const melewatiBahaya =
      rule.batas_bahaya !== null &&
      rule.batas_bahaya !== undefined &&
      Number(nilai) > Number(rule.batas_bahaya)
    const melewatiWaspada =
      rule.batas_waspada !== null &&
      rule.batas_waspada !== undefined &&
      Number(nilai) > Number(rule.batas_waspada)

    if (melewatiBahaya) {
      st.aman_sejak = null
      if (!st.waspada_sejak) st.waspada_sejak = dibacaIso
      if (!st.bahaya_sejak) st.bahaya_sejak = dibacaIso

      const menitBertahan =
        (waktuBacaMs - new Date(st.bahaya_sejak).getTime()) / 60000
      const syaratDurasiTerpenuhi =
        opsi?.lewatiDurasiMinimum ||
        menitBertahan >= Number(rule.durasi_bahaya_menit ?? 0)

      if (syaratDurasiTerpenuhi) {
        // Q11: Aksi otomatis menyala di level bahaya untuk aktuator yang berada di mode otomatis
        const namaAktuatorDinyalakan: string[] = []
        const namaAktuatorManual: string[] = []

        for (const jenis of rule.aksi_aktuator ?? []) {
          const units = actuators.filter((a) => a.jenis_aktuator === jenis)
          for (const u of units) {
            if (u.mode === 'manual') {
              namaAktuatorManual.push(`${u.jenis_aktuator} #${u.nomor_unit}`)
              continue
            }
            if (!u.menyala || !st.aksi_aktif) {
              const satuan = satuanParameter(param)
              const des = param === 'gas' ? 0 : 1
              const alasan = `${param} ${formatAngka(nilai, des)}${satuan} > ${formatAngka(rule.batas_bahaya, des)}${satuan}`
              const cmd = await buatPerintahKontrol({
                coopId,
                deviceId: u.device_id ?? device.id,
                jenisAktuator: u.jenis_aktuator,
                nomorUnit: u.nomor_unit,
                perintah: 'nyala',
                sumber: 'otomatis',
                olehUserId: null,
                alasan,
              })
              if (opsi?.langsungKonfirmasiOtomatis) {
                await konfirmasiPerintahPerangkat([cmd.id])
                u.menyala = true
              }
              perintahOtomatisDibuat.push(cmd)
              namaAktuatorDinyalakan.push(u.jenis_aktuator)
            }
          }
        }
        if ((rule.aksi_aktuator ?? []).length > 0) {
          st.aksi_aktif = true
        }

        const unikDinyalakan = Array.from(new Set(namaAktuatorDinyalakan))
        let ringkasanTindakan =
          unikDinyalakan.length > 0
            ? `${unikDinyalakan.join(' dan ')} dinyalakan otomatis.`
            : (rule.aksi_aktuator ?? []).length > 0
              ? `${(rule.aksi_aktuator ?? []).join(' dan ')} sudah dalam keadaan menyala.`
              : 'tidak ada aktuator otomatis pada parameter ini.'
        if (namaAktuatorManual.length > 0) {
          ringkasanTindakan += ` (${namaAktuatorManual.join(', ')} dalam mode manual — tidak diubah otomatis)`
        }

        const alertAktif = await getAlertAktifParameter(coopId, param)
        const pesanTelegram = susunPesanAlarmTelegram({
          level: 'bahaya',
          namaKandang,
          parameter: param,
          nilai: Number(nilai),
          ambang: Number(rule.batas_bahaya),
          waktuIso: dibacaIso,
          zonaWaktu,
          tindakanOtomatis: ringkasanTindakan,
        })

        if (!alertAktif) {
          const hasilTg = await kirimPesanTelegramKeChatIds(
            chatIdsKandang,
            pesanTelegram
          )
          const baru = await simpanAlertBaru({
            coop_id: coopId,
            device_id: device.id,
            parameter: param,
            level: 'bahaya',
            nilai_saat_kejadian: Number(nilai),
            ambang_dilewati: Number(rule.batas_bahaya),
            pesan: pesanTelegram,
            telegram_terkirim: hasilTg.terkirim,
            terkirim_pada: hasilTg.terkirim ? diterimaIso : null,
            terakhir_dikirim_ulang_pada: null,
            selesai_pada: null,
            dibuat_pada: dibacaIso,
          })
          st.alert_aktif_id = baru.id
          alarmDibuatAtauDiperbarui.push(baru)
        } else if (alertAktif.level === 'waspada') {
          // Eskalasi dari waspada ke bahaya → segera kirim Telegram
          const hasilTg = await kirimPesanTelegramKeChatIds(
            chatIdsKandang,
            pesanTelegram
          )
          const updated = await perbaruiAlert(alertAktif.id, {
            level: 'bahaya',
            nilai_saat_kejadian: Number(nilai),
            ambang_dilewati: Number(rule.batas_bahaya),
            pesan: pesanTelegram,
            telegram_terkirim: alertAktif.telegram_terkirim || hasilTg.terkirim,
            terkirim_pada: hasilTg.terkirim
              ? diterimaIso
              : alertAktif.terkirim_pada,
            terakhir_dikirim_ulang_pada: diterimaIso,
          })
          if (updated) alarmDibuatAtauDiperbarui.push(updated)
        } else {
          // Aturan anti-spam Bab 10 & Modul D: kirim ulang maksimal setiap 30 menit
          const acuanKirim =
            alertAktif.terakhir_dikirim_ulang_pada ??
            alertAktif.terkirim_pada ??
            alertAktif.dibuat_pada
          const selisihKirimMenit =
            (sekarang.getTime() - new Date(acuanKirim).getTime()) / 60000
          if (selisihKirimMenit >= ANTI_SPAM_MENIT) {
            const hasilTg = await kirimPesanTelegramKeChatIds(
              chatIdsKandang,
              pesanTelegram
            )
            const updated = await perbaruiAlert(alertAktif.id, {
              nilai_saat_kejadian: Number(nilai),
              pesan: pesanTelegram,
              telegram_terkirim:
                alertAktif.telegram_terkirim || hasilTg.terkirim,
              terakhir_dikirim_ulang_pada: diterimaIso,
            })
            if (updated) alarmDibuatAtauDiperbarui.push(updated)
          }
        }
      }
    } else if (melewatiWaspada) {
      st.bahaya_sejak = null
      st.aman_sejak = null
      if (!st.waspada_sejak) st.waspada_sejak = dibacaIso

      const menitBertahan =
        (waktuBacaMs - new Date(st.waspada_sejak).getTime()) / 60000
      const syaratDurasiTerpenuhi =
        opsi?.lewatiDurasiMinimum ||
        menitBertahan >= Number(rule.durasi_waspada_menit ?? 0)

      if (syaratDurasiTerpenuhi) {
        const alertAktif = await getAlertAktifParameter(coopId, param)
        const tindakanWaspada =
          (rule.aksi_aktuator ?? []).length > 0
            ? `dipantau ketat (${rule.aksi_aktuator.join(' & ')} menyala otomatis bila mencapai ambang bahaya).`
            : 'tidak ada aktuator otomatis; kondisi dicatat.'

        const pesanTelegram = susunPesanAlarmTelegram({
          level: 'waspada',
          namaKandang,
          parameter: param,
          nilai: Number(nilai),
          ambang: Number(rule.batas_waspada),
          waktuIso: dibacaIso,
          zonaWaktu,
          tindakanOtomatis: tindakanWaspada,
        })

        if (!alertAktif) {
          const hasilTg = await kirimPesanTelegramKeChatIds(
            chatIdsKandang,
            pesanTelegram
          )
          const baru = await simpanAlertBaru({
            coop_id: coopId,
            device_id: device.id,
            parameter: param,
            level: 'waspada',
            nilai_saat_kejadian: Number(nilai),
            ambang_dilewati: Number(rule.batas_waspada),
            pesan: pesanTelegram,
            telegram_terkirim: hasilTg.terkirim,
            terkirim_pada: hasilTg.terkirim ? diterimaIso : null,
            terakhir_dikirim_ulang_pada: null,
            selesai_pada: null,
            dibuat_pada: dibacaIso,
          })
          st.alert_aktif_id = baru.id
          alarmDibuatAtauDiperbarui.push(baru)
        } else {
          const acuanKirim =
            alertAktif.terakhir_dikirim_ulang_pada ??
            alertAktif.terkirim_pada ??
            alertAktif.dibuat_pada
          const selisihKirimMenit =
            (sekarang.getTime() - new Date(acuanKirim).getTime()) / 60000
          if (selisihKirimMenit >= ANTI_SPAM_MENIT) {
            const hasilTg = await kirimPesanTelegramKeChatIds(
              chatIdsKandang,
              pesanTelegram
            )
            const updated = await perbaruiAlert(alertAktif.id, {
              nilai_saat_kejadian: Number(nilai),
              terakhir_dikirim_ulang_pada: diterimaIso,
              telegram_terkirim:
                alertAktif.telegram_terkirim || hasilTg.terkirim,
            })
            if (updated) alarmDibuatAtauDiperbarui.push(updated)
          }
        }
      }
    } else {
      // Kondisi berada di bawah ambang waspada (AMAN)
      st.waspada_sejak = null
      st.bahaya_sejak = null
      if (!st.aman_sejak) st.aman_sejak = dibacaIso

      const menitAman =
        (waktuBacaMs - new Date(st.aman_sejak).getTime()) / 60000
      const histeresisTerpenuhi =
        opsi?.lewatiDurasiMinimum ||
        menitAman >= Number(rule.histeresis_menit ?? 0)

      const alertAktif = await getAlertAktifParameter(coopId, param)

      if (histeresisTerpenuhi && (st.aksi_aktif || alertAktif)) {
        const namaDimatikan: string[] = []
        if (st.aksi_aktif) {
          for (const jenis of rule.aksi_aktuator ?? []) {
            const units = actuators.filter(
              (a) => a.jenis_aktuator === jenis && a.mode === 'otomatis' && a.menyala
            )
            for (const u of units) {
              const satuan = satuanParameter(param)
              const des = param === 'gas' ? 0 : 1
              const alasan = `${param} kembali aman (${formatAngka(nilai, des)}${satuan}) bertahan ${rule.histeresis_menit} menit (histeresis)`
              const cmd = await buatPerintahKontrol({
                coopId,
                deviceId: u.device_id ?? device.id,
                jenisAktuator: u.jenis_aktuator,
                nomorUnit: u.nomor_unit,
                perintah: 'mati',
                sumber: 'otomatis',
                olehUserId: null,
                alasan,
              })
              if (opsi?.langsungKonfirmasiOtomatis) {
                await konfirmasiPerintahPerangkat([cmd.id])
                u.menyala = false
              }
              perintahOtomatisDibuat.push(cmd)
              namaDimatikan.push(u.jenis_aktuator)
            }
          }
          st.aksi_aktif = false
        }

        if (alertAktif) {
          const durasiKejadianMenit =
            (waktuBacaMs - new Date(alertAktif.dibuat_pada).getTime()) / 60000
          const ditutup = await perbaruiAlert(alertAktif.id, {
            selesai_pada: dibacaIso,
          })
          if (ditutup) alarmDitutup.push(ditutup)
          st.alert_aktif_id = null

          const unikDimatikan = Array.from(new Set(namaDimatikan))
          const pesanAman = susunPesanKembaliAmanTelegram({
            namaKandang,
            parameter: param,
            levelTerakhir: alertAktif.level,
            nilaiSekarang: Number(nilai),
            waktuSelesaiIso: dibacaIso,
            durasiMenit: durasiKejadianMenit,
            zonaWaktu,
            tindakanPenutup:
              unikDimatikan.length > 0
                ? `Tindakan sistem: ${unikDimatikan.join(' dan ')} dimatikan otomatis setelah histeresis.`
                : null,
          })
          await kirimPesanTelegramKeChatIds(chatIdsKandang, pesanAman)
        }
      }
    }

    await simpanThresholdState(st)
  }

  return {
    reading,
    adalahDataBufferLama: false,
    alarmDibuatAtauDiperbarui,
    alarmDitutup,
    perintahOtomatisDibuat,
  }
}

// =====================================================================
// Q8: SINKRONISASI PERINTAH SAAT ESP32 MENYALA KEMBALI SETELAH LISTRIK PADAM
// =====================================================================

export async function sinkronisasiPerangkatBaruOnline(
  device: Device,
  versiFirmware?: string | null
): Promise<ControlCommand[]> {
  const sekarangIso = new Date().toISOString()
  let actuators: ActuatorState[] = []

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    await admin
      .from('devices')
      .update({
        status_online: true,
        terakhir_kirim_pada: sekarangIso,
        ...(versiFirmware ? { versi_firmware: versiFirmware } : {}),
      })
      .eq('id', device.id)

    const { data } = await admin
      .from('actuator_states')
      .select('*')
      .eq('coop_id', device.coop_id)
      .eq('aktif', true)
    actuators = (data ?? []) as ActuatorState[]
  } else {
    const db = readLocalDb()
    const d = db.devices.find((x) => x.id === device.id)
    if (d) {
      d.status_online = true
      d.terakhir_kirim_pada = sekarangIso
      if (versiFirmware) d.versi_firmware = versiFirmware
    }
    actuators = db.actuator_states.filter(
      (a) => a.coop_id === device.coop_id && a.aktif
    )
    writeLocalDb(db)
  }

  const perintahSinkron: ControlCommand[] = []
  for (const act of actuators) {
    // Kirim ulang mode bila di server tercatat manual (karena ESP32 menyala pada mode otomatis)
    if (act.mode === 'manual') {
      const cmdMode = await buatPerintahKontrol({
        coopId: device.coop_id,
        deviceId: device.id,
        jenisAktuator: act.jenis_aktuator,
        nomorUnit: act.nomor_unit,
        perintah: 'mode_manual',
        sumber: 'sinkronisasi',
        olehUserId: null,
        alasan: 'Sinkronisasi mode manual setelah perangkat menyala kembali',
      })
      perintahSinkron.push(cmdMode)
    }
    // Kirim ulang status nyala/mati terakhir
    const cmdState = await buatPerintahKontrol({
      coopId: device.coop_id,
      deviceId: device.id,
      jenisAktuator: act.jenis_aktuator,
      nomorUnit: act.nomor_unit,
      perintah: act.menyala ? 'nyala' : 'mati',
      sumber: 'sinkronisasi',
      olehUserId: null,
      alasan: 'Sinkronisasi status terakhir setelah perangkat menyala kembali',
    })
    perintahSinkron.push(cmdState)
  }

  return perintahSinkron
}

// =====================================================================
// CRON: DETEKSI PERANGKAT OFFLINE (BAB 8.3) & BATAS NYALA POMPA (Q9)
// =====================================================================

export async function periksaOfflineDanPompaTerjadwal(): Promise<{
  perangkatDitandaiOffline: number
  alarmOfflineDikirim: number
  pompaDimatikanOtomatis: number
}> {
  const sekarang = new Date()
  const sekarangIso = sekarang.toISOString()
  let perangkatDitandaiOffline = 0
  let alarmOfflineDikirim = 0
  let pompaDimatikanOtomatis = 0

  let devices: Device[] = []
  let thresholds: ThresholdRule[] = []
  let actuators: ActuatorState[] = []

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const [dRes, tRes, aRes] = await Promise.all([
      admin.from('devices').select('*').eq('token_aktif', true),
      admin
        .from('thresholds')
        .select('*')
        .eq('parameter', 'offline_perangkat')
        .eq('aktif', true),
      admin
        .from('actuator_states')
        .select('*')
        .eq('jenis_aktuator', 'pompa')
        .eq('menyala', true)
        .eq('aktif', true),
    ])
    devices = (dRes.data ?? []) as Device[]
    thresholds = (tRes.data ?? []) as ThresholdRule[]
    actuators = (aRes.data ?? []) as ActuatorState[]
  } else {
    const db = readLocalDb()
    devices = db.devices.filter((d) => d.token_aktif)
    thresholds = db.thresholds.filter(
      (t) => t.parameter === 'offline_perangkat' && t.aktif
    )
    actuators = db.actuator_states.filter(
      (a) => a.jenis_aktuator === 'pompa' && a.menyala && a.aktif
    )
  }

  for (const dev of devices) {
    if (!dev.terakhir_kirim_pada) continue
    const rule = thresholds.find((t) => t.coop_id === dev.coop_id)
    const batasOfflineMenit = Number(rule?.batas_waspada ?? 5)
    const batasAlarmMenit = Number(rule?.batas_bahaya ?? 15)
    const selisihMenit =
      (sekarang.getTime() - new Date(dev.terakhir_kirim_pada).getTime()) / 60000

    if (selisihMenit >= batasOfflineMenit && dev.status_online) {
      perangkatDitandaiOffline += 1
      if (isSupabaseConfigured()) {
        await createSupabaseAdminClient()!
          .from('devices')
          .update({ status_online: false })
          .eq('id', dev.id)
      } else {
        const db = readLocalDb()
        const target = db.devices.find((x) => x.id === dev.id)
        if (target) target.status_online = false
        writeLocalDb(db)
      }
    }

    if (selisihMenit >= batasAlarmMenit) {
      const coop = await getCoopById(dev.coop_id)
      const alertAktif = await getAlertAktifParameter(
        dev.coop_id,
        'offline_perangkat'
      )
      const pesan = susunPesanAlarmTelegram({
        level: 'bahaya',
        namaKandang: coop?.nama ?? 'Smart Coop',
        parameter: 'offline_perangkat',
        nilai: Math.round(selisihMenit),
        ambang: batasAlarmMenit,
        waktuIso: sekarangIso,
        zonaWaktu: coop?.zona_waktu ?? 'Asia/Makassar',
        tindakanOtomatis: null,
      })
      const chatIds = await getPenerimaTelegramKandang(dev.coop_id)

      if (!alertAktif) {
        const hasilTg = await kirimPesanTelegramKeChatIds(chatIds, pesan)
        await simpanAlertBaru({
          coop_id: dev.coop_id,
          device_id: dev.id,
          parameter: 'offline_perangkat',
          level: 'bahaya',
          nilai_saat_kejadian: Math.round(selisihMenit),
          ambang_dilewati: batasAlarmMenit,
          pesan,
          telegram_terkirim: hasilTg.terkirim,
          terkirim_pada: hasilTg.terkirim ? sekarangIso : null,
          terakhir_dikirim_ulang_pada: null,
          selesai_pada: null,
          dibuat_pada: sekarangIso,
        })
        alarmOfflineDikirim += 1
      } else {
        const acuan =
          alertAktif.terakhir_dikirim_ulang_pada ??
          alertAktif.terkirim_pada ??
          alertAktif.dibuat_pada
        if ((sekarang.getTime() - new Date(acuan).getTime()) / 60000 >= ANTI_SPAM_MENIT) {
          const hasilTg = await kirimPesanTelegramKeChatIds(chatIds, pesan)
          await perbaruiAlert(alertAktif.id, {
            nilai_saat_kejadian: Math.round(selisihMenit),
            pesan,
            telegram_terkirim: alertAktif.telegram_terkirim || hasilTg.terkirim,
            terakhir_dikirim_ulang_pada: sekarangIso,
          })
          alarmOfflineDikirim += 1
        }
      }
    }
  }

  // Q9: Matikan pompa otomatis bila sudah melampaui durasi_maks_menit
  for (const pompa of actuators) {
    if (!pompa.durasi_maks_menit) continue
    const sejak = pompa.menyala_sejak ?? pompa.diperbarui_pada
    const menitNyala = (sekarang.getTime() - new Date(sejak).getTime()) / 60000
    if (menitNyala >= pompa.durasi_maks_menit) {
      await buatPerintahKontrol({
        coopId: pompa.coop_id,
        deviceId: pompa.device_id,
        jenisAktuator: 'pompa',
        nomorUnit: pompa.nomor_unit,
        perintah: 'mati',
        sumber: 'otomatis',
        olehUserId: null,
        alasan: `Batas waktu nyala pompa (${pompa.durasi_maks_menit} menit) tercapai`,
      })
      pompaDimatikanOtomatis += 1
    }
  }

  return {
    perangkatDitandaiOffline,
    alarmOfflineDikirim,
    pompaDimatikanOtomatis,
  }
}

export type { AlertLevel }

