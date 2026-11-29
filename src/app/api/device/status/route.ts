import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  getCurrentUser,
  isUserAdmin,
  verifikasiPerangkatDenganToken,
} from '@/lib/db'
import { sinkronisasiPerangkatBaruOnline } from '@/lib/mesin-ambang'
import { readLocalDb } from '@/lib/local-store'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { Device } from '@/lib/types'

const statusSchema = z.object({
  device_id: z.string().uuid(),
  versi_firmware: z.string().optional(),
  baru_menyala: z.boolean().optional(),
})

function ambilTokenDariHeader(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (auth?.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim()
  }
  return req.headers.get('x-device-token')?.trim() ?? null
}

// Bab 8.2, 8.3 & Q8: Laporan status ESP32 saat baru menyala (pasca listrik padam)
// Server mengirimkan ulang mode & status aktuator terakhir agar sinkron.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = statusSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Payload status perangkat tidak sah' },
        { status: 400 }
      )
    }

    const rawToken = ambilTokenDariHeader(req)
    let device: Device | null = await verifikasiPerangkatDenganToken(
      parsed.data.device_id,
      rawToken
    )

    if (!device) {
      const user = await getCurrentUser()
      if (isUserAdmin(user)) {
        if (isSupabaseConfigured()) {
          const admin = createSupabaseAdminClient()
          const { data: d } =
            (await admin
              ?.from('devices')
              .select('*')
              .eq('id', parsed.data.device_id)
              .maybeSingle()) ?? {}
          device = (d as Device) ?? null
        } else {
          const db = readLocalDb()
          device =
            db.devices.find((d) => d.id === parsed.data.device_id) ?? null
        }
      }
    }

    if (!device) {
      return NextResponse.json(
        { ok: false, error: 'Token perangkat tidak sah' },
        { status: 401 }
      )
    }

    const perintahSinkron = await sinkronisasiPerangkatBaruOnline(
      device,
      parsed.data.versi_firmware
    )

    return NextResponse.json({
      ok: true,
      device_id: device.id,
      commands_sinkronisasi: perintahSinkron.map((c) => ({
        command_id: c.id,
        aktuator: c.jenis_aktuator,
        unit: c.nomor_unit,
        perintah: c.perintah,
      })),
    })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Kesalahan' },
      { status: 500 }
    )
  }
}

