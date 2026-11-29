import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import {
  getAccessibleCoops,
  getAllAdminData,
  getCoopDashboardSnapshot,
  getCurrentUser,
  getDataGrafikHistoris,
  getProductionLogsForCoop,
  isUserAdmin,
  pastikanKodeTautanTelegramUser,
} from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { readLocalDb } from '@/lib/local-store'
import { ReadingSummary } from '@/lib/types'
import { DashboardClient } from '@/components/dashboard-client'

async function getDailySummariesForCoop(
  coopId: string
): Promise<ReadingSummary[]> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) return []
    const { data } = await admin
      .from('reading_summaries')
      .select('*')
      .eq('coop_id', coopId)
      .eq('jenis_periode', 'hari')
      .order('periode_mulai', { ascending: false })
      .limit(90)
    return (data ?? []) as ReadingSummary[]
  }
  const db = readLocalDb()
  return db.reading_summaries
    .filter((s) => s.coop_id === coopId && s.jenis_periode === 'hari')
    .sort((a, b) => b.periode_mulai.localeCompare(a.periode_mulai))
}

async function DashboardInner({
  searchParams,
}: {
  searchParams: Promise<{ coop?: string }>
}) {
  await connection()
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }
  // Q17: Wajib ganti kata sandi sementara saat login pertama
  if (user.wajib_ganti_password) {
    redirect('/ganti-password')
  }

  const params = await searchParams
  const semuaKandang = await getAccessibleCoops(user)

  if (semuaKandang.length === 0) {
    return (
      <div className="min-h-screen bg-[#F5F7F6] flex items-center justify-center p-6">
        <div className="bg-white rounded-[20px] border border-[#D8DFDC]/80 max-w-md w-full p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-[#14201C]">
            Belum Ada Kandang yang Ditugaskan
          </h1>
          <p className="text-xs sm:text-sm text-[#5C6B66]">
            Akun Anda ({user.email}) sudah aktif, namun belum dihubungkan ke
            kandang mana pun di tabel <code>coop_members</code>. Silakan hubungi
            Admin Tim Kasubi.
          </p>
        </div>
      </div>
    )
  }

  const targetCoopId =
    params.coop && semuaKandang.some((c) => c.id === params.coop)
      ? params.coop
      : semuaKandang[0].id

  const [
    snapshot,
    grafik,
    logsProduksi,
    summariesHarian,
    kodeTautanTelegram,
    adminData,
  ] = await Promise.all([
    getCoopDashboardSnapshot(user, targetCoopId),
    getDataGrafikHistoris(targetCoopId, 'hari_ini'),
    getProductionLogsForCoop(targetCoopId),
    getDailySummariesForCoop(targetCoopId),
    pastikanKodeTautanTelegramUser(user.id),
    isUserAdmin(user) ? getAllAdminData() : Promise.resolve(null),
  ])

  if (!snapshot) {
    redirect('/dashboard')
  }

  // Ringkasan perbandingan antar-kandang (Bab 5.2 Fase Pilot)
  const perbandinganKandang = await Promise.all(
    semuaKandang.map(async (c) => {
      const snap =
        c.id === snapshot.coop.id
          ? snapshot
          : await getCoopDashboardSnapshot(user, c.id)
      return {
        coop: c,
        suhuRata2: snap?.bacaanTerakhir?.suhu_c ?? null,
        totalTelur7Hari: snap?.ringkasanProduksi7Hari.totalTelur7Hari ?? 0,
        jumlahAlarm: snap?.alertsTerbaru.length ?? 0,
        online: snap?.perangkatOnline ?? false,
      }
    })
  )

  return (
    <DashboardClient
      user={user}
      kodeTautanTelegram={kodeTautanTelegram}
      semuaKandang={semuaKandang}
      initialSnapshot={snapshot}
      initialGrafik={grafik}
      initialLogsProduksi={logsProduksi}
      initialSummariesHarian={summariesHarian}
      perbandinganKandang={perbandinganKandang}
      adminData={adminData}
      supabaseAktif={isSupabaseConfigured()}
    />
  )
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ coop?: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F7F6] flex items-center justify-center p-6 text-sm font-medium text-[#5C6B66]">
          Memuat kondisi kandang terkini...
        </div>
      }
    >
      <DashboardInner searchParams={searchParams} />
    </Suspense>
  )
}

