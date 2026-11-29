import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  bolehKontrolKandang,
  getCurrentUser,
  konfirmasiPerintahPerangkat,
  verifikasiPerangkatDenganToken,
} from '@/lib/db'

const ackSchema = z.object({
  device_id: z.string().uuid().optional(),
  coop_id: z.string().uuid().optional(),
  command_id: z.string().uuid().optional(),
  command_ids: z.array(z.string().uuid()).optional(),
})

function ambilTokenDariHeader(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (auth?.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim()
  }
  return req.headers.get('x-device-token')?.trim() ?? null
}

// Bab 8.1 & 8.2: Konfirmasi perintah dari ESP32 (memuat command_id)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = ackSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Format konfirmasi perintah tidak sah' },
        { status: 400 }
      )
    }

    const ids = [
      ...(parsed.data.command_id ? [parsed.data.command_id] : []),
      ...(parsed.data.command_ids ?? []),
    ]
    if (ids.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Wajib menyertakan command_id' },
        { status: 400 }
      )
    }

    const rawToken = ambilTokenDariHeader(req)
    let terautentikasi = false

    if (parsed.data.device_id && rawToken) {
      const dev = await verifikasiPerangkatDenganToken(
        parsed.data.device_id,
        rawToken
      )
      if (dev) terautentikasi = true
    }

    // Izinkan simulasi konfirmasi dari dashboard oleh pengelola/admin
    if (!terautentikasi) {
      const user = await getCurrentUser()
      if (user && parsed.data.coop_id) {
        terautentikasi = await bolehKontrolKandang(user, parsed.data.coop_id)
      }
    }

    if (!terautentikasi) {
      return NextResponse.json(
        { ok: false, error: 'Tidak memiliki otorisasi konfirmasi perangkat' },
        { status: 401 }
      )
    }

    const jumlah = await konfirmasiPerintahPerangkat(
      ids,
      parsed.data.device_id
    )
    return NextResponse.json({
      ok: true,
      dikonfirmasi: jumlah,
    })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Kesalahan' },
      { status: 500 }
    )
  }
}

