import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getPerangkatById, konfirmasiPerintahPerangkat } from '@/lib/db'
import {
  prosesBacaanSensorMasuk,
  sinkronisasiPerangkatBaruOnline,
} from '@/lib/mesin-ambang'
import { payloadBacaanTanpaDeviceSchema } from '@/lib/kontrak-iot'

// Jalur masuk khusus bridge MQTT (bukan untuk perangkat langsung).
// Bridge sudah memegang BRIDGE_SECRET; token perangkat tidak dikirim ulang.
const bodySchema = z.discriminatedUnion('tipe', [
  z.object({
    tipe: z.literal('readings'),
    device_id: z.string().uuid(),
    payload: payloadBacaanTanpaDeviceSchema,
  }),
  z.object({
    tipe: z.literal('status'),
    device_id: z.string().uuid(),
    payload: z
      .object({
        versi_firmware: z.string().optional(),
        baru_menyala: z.boolean().optional(),
      })
      .optional()
      .default({}),
  }),
  z.object({
    tipe: z.literal('ack'),
    device_id: z.string().uuid(),
    payload: z.object({
      command_id: z.string().uuid().optional(),
      command_ids: z.array(z.string().uuid()).optional(),
    }),
  }),
])

function cekBridge(req: NextRequest): 'ok' | 'salah' | 'belum' {
  const secret = process.env.BRIDGE_SECRET?.trim()
  if (!secret) return 'belum'
  return req.headers.get('authorization') === `Bearer ${secret}`
    ? 'ok'
    : 'salah'
}

export async function POST(req: NextRequest) {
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

  try {
    const parsed = bodySchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Payload bridge tidak sesuai kontrak Bab 8 PRD',
          detail: parsed.error.flatten(),
        },
        { status: 400 }
      )
    }

    const { tipe, device_id, payload } = parsed.data
    const device = await getPerangkatById(device_id)
    if (!device || !device.token_aktif) {
      return NextResponse.json(
        { ok: false, error: 'Perangkat tidak ditemukan atau token dicabut' },
        { status: 404 }
      )
    }

    if (tipe === 'readings') {
      const hasil = await prosesBacaanSensorMasuk(device, {
        device_id,
        ...payload,
      })
      return NextResponse.json({
        ok: true,
        reading_id: hasil.reading.id,
        diterima_pada: hasil.reading.diterima_pada,
        alarm_dipicu: hasil.alarmDibuatAtauDiperbarui.map((a) => a.id),
        perintah_otomatis: hasil.perintahOtomatisDibuat.map((c) => c.id),
      })
    }

    if (tipe === 'status') {
      const perintahSinkron = await sinkronisasiPerangkatBaruOnline(
        device,
        payload.versi_firmware
      )
      return NextResponse.json({
        ok: true,
        device_id: device.id,
        commands_sinkronisasi: perintahSinkron.map((c) => c.id),
      })
    }

    const ids = [
      ...(payload.command_id ? [payload.command_id] : []),
      ...(payload.command_ids ?? []),
    ]
    if (ids.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Wajib menyertakan command_id' },
        { status: 400 }
      )
    }
    const jumlah = await konfirmasiPerintahPerangkat(ids, device.id)
    return NextResponse.json({ ok: true, dikonfirmasi: jumlah })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Kesalahan' },
      { status: 500 }
    )
  }
}
