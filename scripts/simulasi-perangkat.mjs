#!/usr/bin/env node
/**
 * Skrip Simulasi Perangkat ESP32 (Tahap 1 PRD Web Kasubi)
 * Mengirim payload JSON bacaan sensor sesuai kontrak Bab 8 ke POST /api/readings
 * serta mengambil perintah pending dari GET /api/commands/pending dan mengirim ACK.
 *
 * Cara pakai:
 *   npm run simulasi
 *   node scripts/simulasi-perangkat.mjs --suhu=33.2 --gas=580
 */

const BASE_URL = process.env.KASUBI_URL || 'http://localhost:3000'
const DEVICE_ID =
  process.env.KASUBI_DEVICE_ID || '22222222-2222-4222-8222-222222222222'
const DEVICE_TOKEN =
  process.env.KASUBI_DEVICE_TOKEN || 'kasubi-dev-token-prototipe-01'

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [k, v] = arg.replace(/^--/, '').split('=')
    return [k, v ?? 'true']
  })
)

async function jalankan() {
  const suhu = args.suhu !== undefined ? Number(args.suhu) : 29.4
  const kelembaban =
    args.kelembaban !== undefined ? Number(args.kelembaban) : 68.5
  const suhuTanah =
    args.suhu_tanah !== undefined
      ? Number(args.suhu_tanah)
      : Number((suhu - 1.5).toFixed(1))
  const gas =
    args.gas === 'null'
      ? null
      : args.gas !== undefined
        ? Number(args.gas)
        : 345

  const payload = {
    device_id: DEVICE_ID,
    dibaca_pada: new Date().toISOString(),
    suhu_c: suhu,
    kelembaban_pct: kelembaban,
    suhu_tanah_c: suhuTanah,
    gas_nilai: gas,
    kipas_aktif: suhu >= 32,
    pompa_aktif: false,
    rssi_wifi: -65,
    lewati_durasi_minimum: args.instan !== 'false',
  }

  console.log(`[ESP32 Simulasi] Mengirim bacaan ke ${BASE_URL}/api/readings...`)
  console.log(JSON.stringify(payload, null, 2))

  const resRead = await fetch(`${BASE_URL}/api/readings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-device-token': DEVICE_TOKEN,
    },
    body: JSON.stringify(payload),
  })
  const jsonRead = await resRead.json()
  console.log('[Respons /api/readings]:', JSON.stringify(jsonRead, null, 2))

  // Polling perintah yang menunggu (Bab 6.3 & Bab 8.1)
  const resPending = await fetch(
    `${BASE_URL}/api/commands/pending?device_id=${DEVICE_ID}`,
    {
      headers: {
        'x-device-token': DEVICE_TOKEN,
      },
    }
  )
  const jsonPending = await resPending.json()
  console.log(
    '[Respons /api/commands/pending]:',
    JSON.stringify(jsonPending, null, 2)
  )

  if (jsonPending.commands && jsonPending.commands.length > 0) {
    const ids = jsonPending.commands.map((c) => c.command_id)
    console.log(`[ESP32 Simulasi] Mengonfirmasi (ACK) ${ids.length} perintah...`)
    const resAck = await fetch(`${BASE_URL}/api/commands/ack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-token': DEVICE_TOKEN,
      },
      body: JSON.stringify({
        device_id: DEVICE_ID,
        command_ids: ids,
      }),
    })
    console.log('[Respons /api/commands/ack]:', await resAck.json())
  }
}

jalankan().catch((err) => {
  console.error('Gagal menjalankan simulasi:', err.message)
  process.exit(1)
})

