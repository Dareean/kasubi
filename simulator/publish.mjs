import mqtt from "mqtt";

const brokerUrl = process.env.MQTT_URL;
const deviceToken = process.env.DEVICE_INGEST_TOKEN;

if (!brokerUrl || !deviceToken) {
  throw new Error("MQTT_URL dan DEVICE_INGEST_TOKEN harus diatur.");
}

const broker = new URL(brokerUrl);
if (broker.protocol !== "mqtts:" && !["localhost", "127.0.0.1"].includes(broker.hostname)) {
  throw new Error("Koneksi broker jarak jauh harus memakai TLS (mqtts://).");
}

const coopId = "10000000-0000-4000-8000-000000000001";
const deviceId = "esp32-prototipe-01";
const topic = `kasubi/coop/${coopId}/device/${deviceId}/readings`;
const client = mqtt.connect(brokerUrl, { protocolVersion: 5, reconnectPeriod: 5000 });
let sequence = 0;
let publishTimer;

function publishReading() {
  const phase = Date.now() / 45000;
  const temperature = 31 + 3 * Math.sin(phase);
  const payload = {
    device_id: deviceId,
    dibaca_pada: new Date().toISOString(),
    suhu_c: Number(temperature.toFixed(2)),
    kelembaban_pct: Number((67 + 4 * Math.sin(phase + 1.2)).toFixed(2)),
    suhu_tanah_c: Number((29 + 0.6 * Math.sin(phase + 0.5)).toFixed(2)),
    gas_nilai: Math.round(412 + 24 * Math.sin(phase + 0.8)),
    kipas_aktif: temperature >= 32,
    pompa_aktif: false,
    rssi_wifi: -67
  };

  client.publish(
    topic,
    JSON.stringify(payload),
    {
      qos: 1,
      properties: { userProperties: { device_token: deviceToken } }
    },
    (error) => {
      if (error) {
        console.error("Bacaan simulator gagal dikirim.");
        return;
      }
      sequence += 1;
      console.log(`Bacaan simulator terkirim (${sequence}).`);
    }
  );
}

client.on("connect", () => {
  if (publishTimer) return;
  console.log("Simulator MQTT berjalan dengan interval 5 detik.");
  publishReading();
  publishTimer = setInterval(publishReading, 5000);
});

client.on("error", () => {
  console.error("Simulator gagal terhubung ke broker MQTT.");
});

function shutdown() {
  if (publishTimer) clearInterval(publishTimer);
  client.end(false, {}, () => process.exit(0));
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
