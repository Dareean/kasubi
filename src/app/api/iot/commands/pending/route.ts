import { NextRequest, NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { readLocalDb, writeLocalDb } from '@/lib/local-store'
import { ControlCommand, Device } from '@/lib/types'

// Khusus bridge MQTT: ambil perintah menunggu untuk dipublikasikan ke topik
// kasubi/coop/{coop_id}/device/{device_id}/commands (Bab 8.2).
function cekBridge(req: NextRequest): 'ok' | 'salah' | 'belum' {
  const secret = process.env.BRIDGE_SECRET?.trim()
  if (!secret) return 'belum'
  return req.headers.get('authorization') === `Bearer ${secret}`
    ? 'ok'
    : 'salah'
}

function bentukItem(cmds: ControlCommand[], devices: Device[]) {
  const items: {
    command_id: string
    device_id: string
    coop_id: string
    aktuator: string
    unit: number
    perintah: string
  }[] = []
  for (const c of cmds) {
    for (const d of devices) {
      if (d.coop_id !== c.coop_id) continue
      items.push({
        command_id: c.id,
        device_id: d.id,
        coop_id: c.coop_id,
        aktuator: c.jenis_aktuator,
        unit: c.nomor_unit,
        perintah: c.perintah,
      })
    }
  }
  return items
}

export async function GET(req: NextRequest) {
  const status = cekBridge(req)
  if (status === 'belum') {
    return NextResponse.json(
      { ok: false, error: 'BRIDGE_SECRET belum dikonfigurasi' },
      { status: 503 }
    )
  }
  if (status === 'salah') {
    return NextResponse.json({ ok: false, error: 'Tidak sah' }, { status: 401 })
  }

  const sekarangIso = new Date().toISOString()

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient()
    if (!admin) {
      return NextResponse.json(
        { ok: false, error: 'Supabase admin tidak tersedia' },
        { status: 503 }
      )
    }
    const { data: cmdsData } = await admin
      .from('control_commands')
      .select('*')
      .eq('status_kirim', 'menunggu')
      .order('dibuat_pada', { ascending: true })
    const cmds = (cmdsData ?? []) as ControlCommand[]
    if (cmds.length === 0) return NextResponse.json({ ok: true, items: [] })

    const coopIds = Array.from(new Set(cmds.map((c) => c.coop_id)))
    const { data: devData } = await admin
      .from('devices')
      .select('id, coop_id, token_aktif')
      .in('coop_id', coopIds)
      .eq('token_aktif', true)
    const devices = (devData ?? []) as Device[]

    const items = bentukItem(cmds, devices)
    await admin
      .from('control_commands')
      .update({ status_kirim: 'terkirim', terkirim_pada: sekarangIso })
      .in(
        'id',
        cmds.map((c) => c.id)
      )
    return NextResponse.json({ ok: true, items })
  }

  const db = readLocalDb()
  const cmds = db.control_commands
    .filter((c) => c.status_kirim === 'menunggu')
    .sort((a, b) => a.dibuat_pada.localeCompare(b.dibuat_pada))
  if (cmds.length === 0) return NextResponse.json({ ok: true, items: [] })

  const devices = db.devices.filter((d) => d.token_aktif)
  const items = bentukItem(cmds, devices)

  for (const c of cmds) {
    c.status_kirim = 'terkirim'
    c.terkirim_pada = sekarangIso
  }
  writeLocalDb(db)

  return NextResponse.json({ ok: true, items })
}
