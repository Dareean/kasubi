#!/usr/bin/env node
const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
const base = (process.env.APP_BASE_URL || '').replace(/\/+$/, '')
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim()

if (!token) {
  console.error('TELEGRAM_BOT_TOKEN wajib diisi di .env.local')
  process.exit(1)
}
if (!base) {
  console.error('APP_BASE_URL wajib diisi, mis. https://kasubi.example.com')
  process.exit(1)
}

async function panggil(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  const data = await res.json()
  if (!data.ok) throw new Error(`${method}: ${data.description ?? 'gagal'}`)
  return data.result
}

const me = await panggil('getMe')
console.log(`Bot: @${me.username} (id ${me.id})`)

const url = `${base}/api/telegram/webhook`
await panggil('setWebhook', {
  url,
  allowed_updates: ['message'],
  drop_pending_updates: true,
  ...(secret ? { secret_token: secret } : {}),
})
console.log('setWebhook: ok ->', url)

const info = await panggil('getWebhookInfo')
console.log('getWebhookInfo:', JSON.stringify(info, null, 2))
if (info.last_error_message) {
  console.error('Perhatian, error webhook terakhir:', info.last_error_message)
}
