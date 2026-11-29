import { NextRequest, NextResponse } from 'next/server'
import {
  getCoopDashboardSnapshot,
  getCurrentUser,
  getDataGrafikHistoris,
} from '@/lib/db'

export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  const coopId = req.nextUrl.searchParams.get('coop_id')?.trim() ?? ''
  const rentangParam = req.nextUrl.searchParams.get('rentang') ?? 'hari_ini'
  const rentang =
    rentangParam === '7_hari' || rentangParam === '30_hari'
      ? rentangParam
      : 'hari_ini'

  if (!coopId) {
    return NextResponse.json(
      { ok: false, error: 'coop_id wajib diisi' },
      { status: 400 }
    )
  }

  const snapshot = await getCoopDashboardSnapshot(user, coopId)
  if (!snapshot) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Anda tidak memiliki hak akses ke kandang ini (isolasi data per kandang).',
      },
      { status: 403 }
    )
  }

  const grafik = await getDataGrafikHistoris(coopId, rentang)

  return NextResponse.json({
    ok: true,
    snapshot,
    grafik,
  })
}

