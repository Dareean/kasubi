import mqtt, { type IClientOptions, type MqttClient } from "mqtt";
import { ingestSensorReading, PayloadError, DeviceAuthError } from "@/lib/ingest";

const brokerUrl = process.env.MQTT_URL;
if (!brokerUrl) {
  throw new Error("MQTT_URL harus diatur.");
}

const broker = new URL(brokerUrl);
if (broker.protocol !== "mqtts:" && !["localhost", "127.0.0.1"].includes(broker.hostname)) {
  throw new Error("Koneksi broker jarak jauh harus memakai TLS (mqtts://).");
}

const subscription = "kasubi/coop/+/device/+/readings";
const options: IClientOptions = { protocolVersion: 5, reconnectPeriod: 5000 };
const client: MqttClient = mqtt.connect(brokerUrl, options);

client.on("connect", () => {
  client.subscribe(subscription, { qos: 1 }, (error) => {
    if (error) {
      console.error("Gagal berlangganan topik bacaan MQTT.");
      return;
    }
    console.log("Penerima bacaan MQTT aktif.");
  });
});

client.on("message", async (topic, message, packet) => {
  const topicMatch = topic.match(
    /^kasubi\/coop\/([0-9a-f-]{36})\/device\/([a-z0-9][a-z0-9-]{0,62})\/readings$/
  );
  if (!topicMatch) {
    console.error("Pesan MQTT memakai topik yang tidak valid.");
    return;
  }

  const deviceToken = packet.properties?.userProperties?.device_token;
  if (typeof deviceToken !== "string" || !deviceToken) {
    console.error("Pesan MQTT tidak memiliki token perangkat.");
    return;
  }

  try {
    const payload: unknown = JSON.parse(message.toString("utf8"));
    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload) ||
      (payload as Record<string, unknown>).device_id !== topicMatch[2]
    ) {
      throw new PayloadError("Identitas perangkat pada topik dan payload berbeda.");
    }
    await ingestSensorReading(payload, deviceToken, topicMatch[1]);
  } catch (error) {
    if (error instanceof PayloadError || error instanceof DeviceAuthError) {
      console.error(`Bacaan MQTT ditolak: ${error.message}`);
      return;
    }
    console.error("Bacaan MQTT gagal disimpan.");
  }
});

client.on("error", () => {
  console.error("Koneksi ke broker MQTT gagal.");
});

function shutdown() {
  client.end(false, {}, () => process.exit(0));
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
