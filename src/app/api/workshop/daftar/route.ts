import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { daftarkanPesertaWorkshop } from '@/lib/db'

const daftarSchema = z.object({
  workshop_id: z.string().uuid(),
  nama: z.string().min(2, 'Nama peserta minimal 2 karakter').max(120),
  kontak_wa: z
    .string()
    .min(8, 'Nomor WhatsApp tidak valid')
    .max(25)
    .regex(/^[0-9+\-\s]+$/, 'Nomor WhatsApp hanya boleh berisi angka'),
  asal: z.string().max(150).optional().nullable(),
  sudah_beternak: z.boolean().optional().nullable(),
  jumlah_ayam_dimiliki: z.number().int().min(0).max(10000).optional().nullable(),
  // Honeypot anti-spam (Modul G) — harus kosong
  website_url_hp: z.string().optional(),
})

const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
    const now = Date.now()
    const rl = rateLimitMap.get(ip)
    if (rl && now < rl.resetAt) {
      if (rl.count >= 6) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Terlalu banyak pengiriman dari koneksi Anda. Silakan tunggu beberapa menit.',
          },
          { status: 429 }
        )
      }
      rl.count += 1
    } else {
      rateLimitMap.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 })
    }

    const body = await req.json()
    const parsed = daftarSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ??
            'Mohon periksa kembali isian formulir pendaftaran.',
        },
        { status: 400 }
      )
    }

    // Honeypot terisi oleh bot spam → pura-pura berhasil tanpa menyimpan
    if (parsed.data.website_url_hp && parsed.data.website_url_hp.trim() !== '') {
      return NextResponse.json({ ok: true })
    }

    const reg = await daftarkanPesertaWorkshop({
      workshopId: parsed.data.workshop_id,
      nama: parsed.data.nama,
      kontakWa: parsed.data.kontak_wa,
      asal: parsed.data.asal ?? null,
      sudahBeternak: parsed.data.sudah_beternak ?? null,
      jumlahAyamDimiliki: parsed.data.jumlah_ayam_dimiliki ?? null,
    })

    return NextResponse.json({
      ok: true,
      id: reg.id,
      pesan:
        'Pendaftaran berhasil diterima! Tim Kasubi akan menghubungi Anda melalui WhatsApp untuk konfirmasi kehadiran dan pengingat acara.',
    })
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mendaftar workshop',
      },
      { status: 400 }
    )
  }
}

