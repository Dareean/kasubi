const ingestUrl = process.env.INGEST_URL || "http://localhost:3000/api/readings";
const deviceToken = process.env.DEVICE_INGEST_TOKEN;

if (!deviceToken) {
  throw new Error("DEVICE_INGEST_TOKEN harus diatur.");
}

const deviceId = "esp32-prototipe-01";
let sequence = 0;

async function publishReading() {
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

  try {
    const response = await fetch(ingestUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${deviceToken}`
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      console.error(`Bacaan simulator ditolak (HTTP ${response.status}).`);
      return;
    }

    sequence += 1;
    console.log(
      `Bacaan simulator terkirim (${sequence}): suhu ${payload.suhu_c} °C, kipas ${payload.kipas_aktif ? "MENYALA" : "MATI"}.`
    );
  } catch {
    console.error("Simulator gagal menghubungi endpoint ingest.");
  }
}

console.log(`Simulator HTTP berjalan ke ${ingestUrl} dengan interval 5 detik.`);
void publishReading();
const publishTimer = setInterval(() => {
  void publishReading();
}, 5000);

function shutdown() {
  clearInterval(publishTimer);
  process.exit(0);
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
