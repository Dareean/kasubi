'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import {
  adminAturAksesKandang,
  adminBuatAtauUbahPengguna,
  adminSimpanAktuatorUnit,
  adminSimpanKandang,
  adminSimpanThreshold,
  adminSimpanWorkshop,
  adminTambahAtauPutarTokenPerangkat,
  adminUbahKehadiranPeserta,
  bolehKontrolKandang,
  buatPerintahKontrol,
  catatAudit,
  getCoopDashboardSnapshot,
  getCurrentUser,
  isUserAdmin,
  konfirmasiPerintahPerangkat,
  LOCAL_SESSION_COOKIE,
  simpanProductionLog,
} from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { readLocalDb, writeLocalDb } from '@/lib/local-store'
import { hashTokenSha256 } from '@/lib/crypto-hash'
import {
  AktuatorJenis,
  CoopStatus,
  HadirStatus,
  ParameterPantau,
  PeranKandang,
  PerintahJenis,
  UserRole,
  WorkshopStatus,
} from '@/lib/types'

// =====================================================================
// AUTENTIKASI & KATA SANDI
// =====================================================================

export async function aksiLogin(
  email: string,
  password: string
): Promise<{
  ok: boolean
  error?: string
  wajibGantiPassword?: boolean
}> {
  const emailBersih = email.trim().toLowerCase()

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient()
    if (!supabase) return { ok: false, error: 'Layanan autentikasi belum siap' }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailBersih,
      password,
    })
    if (error || !data.user) {
      return {
        ok: false,
        error: 'Email atau kata sandi salah.',
      }
    }
    const admin = createSupabaseAdminClient() ?? supabase
    const { data: profil } = await admin
      .from('users')
      .select('aktif, wajib_ganti_password')
      .eq('id', data.user.id)
      .maybeSingle()

    if (!profil || !profil.aktif) {
      await supabase.auth.signOut()
      return {
        ok: false,
        error: 'Akun Anda sedang dinonaktifkan. Hubungi admin Tim Kasubi.',
      }
    }

    return {
      ok: true,
      wajibGantiPassword: Boolean(profil.wajib_ganti_password),
    }
  }

  const db = readLocalDb()
  const user = db.users.find(
    (u) =>
      u.email.toLowerCase() === emailBersih &&
      u.password_hash === hashTokenSha256(password)
  )
  if (!user) {
    return { ok: false, error: 'Email atau kata sandi salah.' }
  }
  if (!user.aktif) {
    return {
      ok: false,
      error: 'Akun Anda sedang dinonaktifkan. Hubungi admin Tim Kasubi.',
    }
  }

  const cookieStore = await cookies()
  cookieStore.set(LOCAL_SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  })

  return {
    ok: true,
    wajibGantiPassword: user.wajib_ganti_password,
  }
}

export async function aksiLogout(): Promise<{ ok: boolean }> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient()
    await supabase?.auth.signOut()
  }
  const cookieStore = await cookies()
  cookieStore.delete(LOCAL_SESSION_COOKIE)
  return { ok: true }
}

// Q17: Pengguna wajib mengganti kata sandi sementara saat login pertama
export async function aksiGantiPassword(
  passwordBaru: string
): Promise<{ ok: boolean; error?: string }> {
  if (!passwordBaru || passwordBaru.length < 6) {
    return { ok: false, error: 'Kata sandi baru minimal 6 karakter.' }
  }
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: 'Sesi login tidak ditemukan.' }
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient()
    const admin = createSupabaseAdminClient() ?? supabase
    if (!supabase || !admin) {
      return { ok: false, error: 'Layanan belum siap' }
    }
    const { error } = await supabase.auth.updateUser({ password: passwordBaru })
    if (error) return { ok: false, error: error.message }
    await admin
      .from('users')
      .update({ wajib_ganti_password: false })
      .eq('id', user.id)
    revalidatePath('/dashboard')
    return { ok: true }
  }

  const db = readLocalDb()
  const u = db.users.find((x) => x.id === user.id)
  if (!u) return { ok: false, error: 'Pengguna tidak ditemukan' }
  u.password_hash = hashTokenSha256(passwordBaru)
  u.wajib_ganti_password = false
  writeLocalDb(db)
  await catatAudit({
    pelakuUserId: user.id,
    aksi: 'ganti_password_pertama',
    targetTabel: 'users',
    targetId: user.id,
  })
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function aksiSimpanTelegramMandiri(
  chatId: string
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'Wajib login' }
  const bersih = chatId.trim() || null

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { error } = await admin
      .from('users')
      .update({ telegram_chat_id: bersih })
      .eq('id', user.id)
    if (error) return { ok: false, error: error.message }
    revalidatePath('/dashboard')
    return { ok: true }
  }

  const db = readLocalDb()
  const u = db.users.find((x) => x.id === user.id)
  if (!u) return { ok: false, error: 'Pengguna tidak ditemukan' }
  u.telegram_chat_id = bersih
  writeLocalDb(db)
  revalidatePath('/dashboard')
  return { ok: true }
}

// =====================================================================
// MODUL C: KONTROL MANUAL & MODE OTOMATIS
// =====================================================================

export async function aksiKirimPerintahKontrol(input: {
  coopId: string
  jenisAktuator: AktuatorJenis
  nomorUnit: number
  perintah: PerintahJenis
  alasan?: string
}): Promise<{ ok: boolean; error?: string; commandId?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user) return { ok: false, error: 'Wajib login terlebih dahulu.' }

    const boleh = await bolehKontrolKandang(user, input.coopId)
    if (!boleh) {
      return {
        ok: false,
        error:
          'Anda tidak memiliki hak mengontrol aktuator di kandang ini (khusus pengelola kandang & admin).',
      }
    }

    const snap = await getCoopDashboardSnapshot(user, input.coopId)
    if (!snap) {
      return { ok: false, error: 'Kandang tidak ditemukan.' }
    }
    if (!snap.perangkatOnline) {
      return {
        ok: false,
        error:
          'Perangkat sedang tidak terhubung (offline). Perintah kontrol tidak dapat dikirim.',
      }
    }

    const cmd = await buatPerintahKontrol({
      coopId: input.coopId,
      jenisAktuator: input.jenisAktuator,
      nomorUnit: input.nomorUnit,
      perintah: input.perintah,
      sumber: 'manual',
      olehUserId: user.id,
      alasan:
        input.alasan ??
        `Perintah manual dari dashboard oleh ${user.nama}`,
    })

    revalidatePath('/dashboard')
    return { ok: true, commandId: cmd.id }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengirim perintah',
    }
  }
}

export async function aksiSimulasiKonfirmasiPerintah(
  coopId: string,
  commandIds: string[]
): Promise<{ ok: boolean; error?: string; jumlah?: number }> {
  const user = await getCurrentUser()
  if (!user || !(await bolehKontrolKandang(user, coopId))) {
    return { ok: false, error: 'Tidak memiliki akses' }
  }
  const jumlah = await konfirmasiPerintahPerangkat(commandIds)
  revalidatePath('/dashboard')
  return { ok: true, jumlah }
}

export async function aksiSimulasiStatusOfflinePerangkat(
  coopId: string,
  jadikanOffline: boolean
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser()
  if (!isUserAdmin(user)) {
    return { ok: false, error: 'Khusus admin' }
  }
  const waktuMundur = jadikanOffline
    ? new Date(Date.now() - 16 * 60 * 1000).toISOString()
    : new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    await admin
      .from('devices')
      .update({
        status_online: !jadikanOffline,
        terakhir_kirim_pada: waktuMundur,
      })
      .eq('coop_id', coopId)
  } else {
    const db = readLocalDb()
    for (const d of db.devices.filter((x) => x.coop_id === coopId)) {
      d.status_online = !jadikanOffline
      d.terakhir_kirim_pada = waktuMundur
    }
    writeLocalDb(db)
  }

  revalidatePath('/dashboard')
  return { ok: true }
}

// =====================================================================
// MODUL E: PENCATATAN PRODUKSI HARIAN
// =====================================================================

export async function aksiSimpanProduksiHarian(input: {
  coopId: string
  tanggal: string
  telurButir: number
  telurRusakButir?: number | null
  pakanGram?: number | null
  ayamSakitEkor: number
  ayamMatiEkor: number
  catatan?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user) return { ok: false, error: 'Wajib login terlebih dahulu.' }

    await simpanProductionLog(user, input)
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan log produksi',
    }
  }
}

// =====================================================================
// MODUL F: MANAJEMEN ADMIN
// =====================================================================

export async function aksiAdminSimpanKandang(input: {
  id?: string
  nama: string
  lokasi?: string | null
  kapasitas_ekor: number
  jumlah_uji_ekor?: number | null
  ukuran_kandang?: string | null
  status: CoopStatus
  tanggal_mulai_uji?: string | null
  tanggal_selesai_uji?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    await adminSimpanKandang(user, input)
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

export async function aksiAdminKelolaPerangkat(input: {
  deviceId?: string
  coopId: string
  nama: string
  versiFirmware?: string | null
  cabutSaja?: boolean
}): Promise<{
  ok: boolean
  error?: string
  tokenAsli?: string | null
  deviceId?: string
}> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    const res = await adminTambahAtauPutarTokenPerangkat(user, input)
    revalidatePath('/dashboard')
    return {
      ok: true,
      tokenAsli: res.tokenAsli,
      deviceId: res.device.id,
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

export async function aksiAdminSimpanAktuator(input: {
  id?: string
  coopId: string
  jenisAktuator: AktuatorJenis
  nomorUnit: number
  nama?: string | null
  durasiMaksMenit?: number | null
  aktif?: boolean
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    await adminSimpanAktuatorUnit(user, input)
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

export async function aksiAdminSimpanThreshold(input: {
  coopId: string
  parameter: ParameterPantau
  batasWaspada: number | null
  batasBahaya: number | null
  aksiAktuator: AktuatorJenis[]
  durasiWaspadaMenit: number
  durasiBahayaMenit: number
  histeresisMenit: number
  aktif: boolean
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    await adminSimpanThreshold(user, input)
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

export async function aksiAdminSimpanPengguna(input: {
  userId?: string
  nama: string
  email: string
  passwordSementara?: string
  role: UserRole
  telegramChatId?: string | null
  terimaAlarmSemua?: boolean
  aktif?: boolean
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    await adminBuatAtauUbahPengguna(user, input)
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

export async function aksiAdminAturAksesKandang(input: {
  userId: string
  coopId: string
  peranDiKandang: PeranKandang | 'hapus'
  terimaAlarm: boolean
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    await adminAturAksesKandang(user, input)
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

export async function aksiAdminSimpanWorkshop(input: {
  id?: string
  judul: string
  deskripsi?: string | null
  jadwalMulai?: string | null
  jadwalSelesai?: string | null
  lokasi?: string | null
  kuota?: number | null
  status: WorkshopStatus
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    await adminSimpanWorkshop(user, input)
    revalidatePath('/')
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

export async function aksiAdminUbahKehadiran(
  registrationId: string,
  statusHadir: HadirStatus
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await getCurrentUser()
    if (!user || !isUserAdmin(user)) return { ok: false, error: 'Khusus admin' }
    await adminUbahKehadiranPeserta(user, registrationId, statusHadir)
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal' }
  }
}

