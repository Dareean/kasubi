import { NextRequest, NextResponse } from 'next/server'
import { verifikasiPerangkatDenganToken } from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { readLocalDb, writeLocalDb } from '@/lib/local-store'
import { ControlCommand } from '@/lib/types'

function ambilTokenDariHeader(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (auth?.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim()
  }
  return req.headers.get('x-device-token')?.trim() ?? null
}

// Bab 6.3 & Bab 8.1: Endpoint polling perintah yang menunggu untuk ESP32
export async function GET(req: NextRequest) {
  const deviceId = req.nextUrl.searchParams.get('device_id')?.trim() ?? ''
  const rawToken = ambilTokenDariHeader(req)

  const device = await verifikasiPerangkatDenganToken(deviceId, rawToken)
  if (!device) {
    return NextResponse.json(
      { ok: false, error: 'device_id atau token perangkat tidak sah' },
      { status: 401 }
    )
  }

  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()!
    const { data } = await admin
      .from('control_commands')
      .select('*')
      .eq('coop_id', device.coop_id)
      .in('status_kirim', ['menunggu', 'terkirim'])
      .order('dibuat_pada', { ascending: true })

    const cmds = (data ?? []) as ControlCommand[]
    const idsMenunggu = cmds
      .filter((c) => c.status_kirim === 'menunggu')
      .map((c) => c.id)

    if (idsMenunggu.length > 0) {
      await admin
        .from('control_commands')
        .update({ status_kirim: 'terkirim', terkirim_pada: sekarangIso })
        .in('id', idsMenunggu)
    }

    return NextResponse.json({
      ok: true,
      device_id: device.id,
      commands: cmds.map((c) => ({
        command_id: c.id,
        aktuator: c.jenis_aktuator,
        unit: c.nomor_unit,
        perintah: c.perintah,
      })),
    })
  }

  const db = readLocalDb()
  const cmds = db.control_commands
    .filter(
      (c) =>
        c.coop_id === device.coop_id &&
        (c.status_kirim === 'menunggu' || c.status_kirim === 'terkirim')
    )
    .sort((a, b) => a.dibuat_pada.localeCompare(b.dibuat_pada))

  for (const c of cmds) {
    if (c.status_kirim === 'menunggu') {
      c.status_kirim = 'terkirim'
      c.terkirim_pada = sekarangIso
    }
  }
  writeLocalDb(db)

  return NextResponse.json({
    ok: true,
    device_id: device.id,
    commands: cmds.map((c) => ({
      command_id: c.id,
      aktuator: c.jenis_aktuator,
      unit: c.nomor_unit,
      perintah: c.perintah,
    })),
  })
}

