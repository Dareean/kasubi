import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser, isUserAdmin } from '@/lib/db'
import { periksaOfflineDanPompaTerjadwal } from '@/lib/mesin-ambang'

async function bolehJalankanCron(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim()
  const auth = req.headers.get('authorization')
  if (secret && auth === `Bearer ${secret}`) return true
  const user = await getCurrentUser()
  return isUserAdmin(user)
}

export async function GET(req: NextRequest) {
  if (!(await bolehJalankanCron(req))) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  const hasil = await periksaOfflineDanPompaTerjadwal()
  return NextResponse.json({ ok: true, ...hasil })
}

export async function POST(req: NextRequest) {
  return GET(req)
}

