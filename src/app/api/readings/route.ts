import { NextRequest, NextResponse } from 'next/server'
import {
  getCurrentUser,
  isUserAdmin,
  verifikasiPerangkatDenganToken,
} from '@/lib/db'
import { prosesBacaanSensorMasuk } from '@/lib/mesin-ambang'
import { readLocalDb } from '@/lib/local-store'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { Device } from '@/lib/types'
import { payloadBacaanSchema } from '@/lib/kontrak-iot'

function ambilTokenDariHeader(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (auth?.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim()
  }
  return req.headers.get('x-device-token')?.trim() ?? null
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = payloadBacaanSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Payload JSON tidak sesuai kontrak Bab 8 PRD',
          detail: parsed.error.flatten(),
        },
        { status: 400 }
      )
    }

    const data = parsed.data
    const rawToken = ambilTokenDariHeader(req)
    let device: Device | null = await verifikasiPerangkatDenganToken(
      data.device_id,
      rawToken
    )

    // Izinkan admin yang sedang login menjalankan simulasi Tahap 1 dari dashboard
    if (!device) {
      const user = await getCurrentUser()
      if (isUserAdmin(user)) {
        if (isSupabaseConfigured()) {
          const admin = createSupabaseAdminClient()
          const { data: d } =
            (await admin
              ?.from('devices')
              .select('*')
              .eq('id', data.device_id)
              .maybeSingle()) ?? {}
          device = (d as Device) ?? null
        } else {
          const db = readLocalDb()
          device = db.devices.find((d) => d.id === data.device_id) ?? null
        }
      }
    }

    if (!device || !device.token_aktif) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Token perangkat tidak valid atau sudah dicabut (Bab 8.3 Keamanan Perangkat).',
        },
        { status: 401 }
      )
    }

    const hasil = await prosesBacaanSensorMasuk(device, data, {
      lewatiDurasiMinimum: data.lewati_durasi_minimum,
      langsungKonfirmasiOtomatis: data.langsung_konfirmasi_otomatis,
    })

    return NextResponse.json({
      ok: true,
      reading_id: hasil.reading.id,
      dibaca_pada: hasil.reading.dibaca_pada,
      diterima_pada: hasil.reading.diterima_pada,
      adalah_data_buffer_lama: hasil.adalahDataBufferLama,
      alarm_dipicu: hasil.alarmDibuatAtauDiperbarui.map((a) => ({
        id: a.id,
        parameter: a.parameter,
        level: a.level,
        telegram_terkirim: a.telegram_terkirim,
      })),
      alarm_ditutup: hasil.alarmDitutup.map((a) => a.id),
      perintah_otomatis: hasil.perintahOtomatisDibuat.map((c) => ({
        command_id: c.id,
        aktuator: c.jenis_aktuator,
        unit: c.nomor_unit,
        perintah: c.perintah,
      })),
    })
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Kesalahan server',
      },
      { status: 500 }
    )
  }
}

