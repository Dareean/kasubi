#!/usr/bin/env node
import mqtt from 'mqtt'

const PREFIX = (process.env.MQTT_TOPIC_PREFIX || 'kasubi').trim()
const APP_BASE_URL = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(
  /\/+$/,
  ''
)
const BRIDGE_SECRET = (process.env.BRIDGE_SECRET || '').trim()
const POLL_MS = Number(process.env.MQTT_POLL_MS || 3000)

// Bab 8.2 PRD
export function parseTopik(topic) {
  const p = topic.split('/')
  if (p[0] !== PREFIX || p[1] !== 'coop' || p[3] !== 'device') return null
  const coopId = p[2]
  const deviceId = p[4]
  if (!coopId || !deviceId) return null
  if (p.length === 6 && (p[5] === 'readings' || p[5] === 'status')) {
    return { tipe: p[5], coopId, deviceId }
  }
  if (p.length === 7 && p[5] === 'commands' && p[6] === 'ack') {
    return { tipe: 'ack', coopId, deviceId }
  }
  return null
}

if (process.argv.includes('--selftest')) {
  const assert = (await import('node:assert/strict')).default
  assert.deepEqual(parseTopik(`${PREFIX}/coop/C1/device/D1/readings`), {
    tipe: 'readings',
    coopId: 'C1',
    deviceId: 'D1',
  })
  assert.deepEqual(parseTopik(`${PREFIX}/coop/C1/device/D1/status`), {
    tipe: 'status',
    coopId: 'C1',
    deviceId: 'D1',
  })
  assert.deepEqual(parseTopik(`${PREFIX}/coop/C1/device/D1/commands/ack`), {
    tipe: 'ack',
    coopId: 'C1',
    deviceId: 'D1',
  })
  assert.equal(parseTopik(`${PREFIX}/coop/C1/device/D1/commands`), null)
  assert.equal(parseTopik(`lain/coop/C1/device/D1/readings`), null)
  console.log('selftest: ok')
  process.exit(0)
}

const MQTT_URL = process.env.MQTT_URL?.trim()
if (!MQTT_URL) {
  console.error('MQTT_URL wajib diisi')
  process.exit(1)
}
if (!BRIDGE_SECRET) {
  console.error('BRIDGE_SECRET wajib diisi')
  process.exit(1)
}

const headersJson = {
  Authorization: `Bearer ${BRIDGE_SECRET}`,
  'Content-Type': 'application/json',
}

async function kirimKeIngest(body) {
  try {
    const res = await fetch(`${APP_BASE_URL}/api/iot/ingest`, {
      method: 'POST',
      headers: headersJson,
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      console.error(
        `ingest ${body.tipe} ${body.device_id}: HTTP ${res.status}`,
        await res.text()
      )
    }
  } catch (err) {
    console.error('ingest gagal:', err.message)
  }
}

const client = mqtt.connect(MQTT_URL, {
  username: process.env.MQTT_USERNAME,
  password: process.env.MQTT_PASSWORD,
  clientId: process.env.MQTT_CLIENT_ID || `kasubi-bridge-${process.pid}`,
  clean: true,
  reconnectPeriod: 5000,
})

const subs = [
  `${PREFIX}/coop/+/device/+/readings`,
  `${PREFIX}/coop/+/device/+/status`,
  `${PREFIX}/coop/+/device/+/commands/ack`,
]

client.on('connect', () => {
  console.log(`terhubung ke ${MQTT_URL}`)
  client.subscribe(subs, { qos: 1 }, (err) => {
    if (err) console.error('subscribe gagal:', err.message)
    else console.log('subscribe ok:', subs.join(', '))
  })
})

client.on('error', (err) => console.error('mqtt error:', err.message))

client.on('message', (topic, buf) => {
  const t = parseTopik(topic)
  if (!t) return
  let payload
  try {
    payload = JSON.parse(buf.toString())
  } catch {
    console.error('JSON tidak sah di', topic)
    return
  }
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    delete payload.device_id
  }
  kirimKeIngest({ tipe: t.tipe, device_id: t.deviceId, payload })
})

async function pollPerintah() {
  try {
    const res = await fetch(`${APP_BASE_URL}/api/iot/commands/pending`, {
      headers: { Authorization: `Bearer ${BRIDGE_SECRET}` },
    })
    if (!res.ok) {
      if (res.status !== 503) console.error('poll perintah HTTP', res.status)
      return
    }
    const data = await res.json()
    for (const item of data.items ?? []) {
      const topic = `${PREFIX}/coop/${item.coop_id}/device/${item.device_id}/commands`
      const msg = {
        aktuator: item.aktuator,
        unit: item.unit,
        perintah: item.perintah,
        command_id: item.command_id,
      }
      client.publish(topic, JSON.stringify(msg), { qos: 1 })
      console.log('publish', topic, JSON.stringify(msg))
    }
  } catch (err) {
    console.error('poll perintah gagal:', err.message)
  }
}

setInterval(pollPerintah, POLL_MS)
pollPerintah()

function berhenti() {
  console.log('berhenti...')
  client.end(false, () => process.exit(0))
}
process.on('SIGINT', berhenti)
process.on('SIGTERM', berhenti)
