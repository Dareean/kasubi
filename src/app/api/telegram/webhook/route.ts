import { NextRequest, NextResponse } from 'next/server'
import { tautkanTelegramDenganKode } from '@/lib/db'
import { kirimPesanTelegramKeChatIds } from '@/lib/telegram'

// Q16: Penautan Telegram otomatis lewat /start <kode_unik> dari dashboard
export async function POST(req: NextRequest) {
  try {
    const secretEnv = process.env.TELEGRAM_WEBHOOK_SECRET?.trim()
    if (secretEnv) {
      const headerSecret = req.headers.get('x-telegram-bot-api-secret-token')
      if (headerSecret !== secretEnv) {
        return NextResponse.json({ ok: false }, { status: 401 })
      }
    }

    const update = await req.json()
    const message = update?.message
    const text: string = message?.text?.trim() ?? ''
    const chatId = message?.chat?.id ? String(message.chat.id) : null

    if (!chatId || !text.startsWith('/start')) {
      return NextResponse.json({ ok: true })
    }

    const parts = text.split(/\s+/)
    const kode = parts[1]?.trim() ?? ''
    if (!kode) {
      await kirimPesanTelegramKeChatIds(
        [chatId],
        [
          'Halo dari Bot Smart Coop Kasubi!',
          `Chat ID Telegram Anda adalah: ${chatId}`,
          'Untuk menautkan otomatis, klik tombol "Tautkan Telegram" dari halaman Alarm di Dashboard Web Kasubi.',
        ].join('\n')
      )
      return NextResponse.json({ ok: true, chat_id: chatId })
    }

    const user = await tautkanTelegramDenganKode(kode, chatId)
    if (!user) {
      await kirimPesanTelegramKeChatIds(
        [chatId],
        'Kode tautan tidak ditemukan atau sudah kedaluwarsa. Silakan buka kembali halaman Alarm di Dashboard Web Kasubi.'
      )
      return NextResponse.json({ ok: false, error: 'Kode tidak ditemukan' })
    }

    await kirimPesanTelegramKeChatIds(
      [chatId],
      [
        `Berhasil ditautkan!`,
        `Akun: ${user.nama} (${user.email})`,
        `Chat ID: ${chatId}`,
        `Anda sekarang akan menerima alarm otomatis Smart Coop Kasubi di Telegram ini.`,
      ].join('\n')
    )

    return NextResponse.json({
      ok: true,
      user_id: user.id,
      nama: user.nama,
      chat_id: chatId,
    })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Kesalahan' },
      { status: 500 }
    )
  }
}

