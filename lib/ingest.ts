import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { deviceUuidFromSlug } from "@/lib/device-id";

export type SensorPayload = {
  device_id: string;
  dibaca_pada: string;
  suhu_c: number | null;
  kelembaban_pct: number | null;
  suhu_tanah_c: number | null;
  gas_nilai: number | null;
  kipas_aktif: boolean;
  pompa_aktif: boolean;
  rssi_wifi: number | null;
};

export class PayloadError extends Error {}
export class DeviceAuthError extends Error {}

const payloadKeys = [
  "device_id",
  "dibaca_pada",
  "suhu_c",
  "kelembaban_pct",
  "suhu_tanah_c",
  "gas_nilai",
  "kipas_aktif",
  "pompa_aktif",
  "rssi_wifi"
].sort();

function isNullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

export function parseSensorPayload(value: unknown): SensorPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PayloadError("Payload harus berupa objek JSON.");
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.length !== payloadKeys.length || keys.some((key, index) => key !== payloadKeys[index])) {
    throw new PayloadError("Field payload tidak sesuai kontrak perangkat.");
  }

  if (typeof record.device_id !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(record.device_id)) {
    throw new PayloadError("device_id tidak valid.");
  }
  if (
    typeof record.dibaca_pada !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(record.dibaca_pada) ||
    !Number.isFinite(Date.parse(record.dibaca_pada))
  ) {
    throw new PayloadError("dibaca_pada harus berupa waktu ISO 8601 UTC.");
  }
  if (
    !isNullableNumber(record.suhu_c) ||
    !isNullableNumber(record.kelembaban_pct) ||
    !isNullableNumber(record.suhu_tanah_c) ||
    !isNullableNumber(record.gas_nilai) ||
    !isNullableNumber(record.rssi_wifi)
  ) {
    throw new PayloadError("Nilai sensor harus berupa angka atau null.");
  }
  if (typeof record.kipas_aktif !== "boolean" || typeof record.pompa_aktif !== "boolean") {
    throw new PayloadError("Status aktuator harus berupa boolean.");
  }

  return record as SensorPayload;
}

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Konfigurasi Supabase server belum lengkap.");
  }

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export function extractDeviceToken(headers: Headers): string {
  const authorization = headers.get("authorization");
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  return headers.get("x-device-token")?.trim() ?? "";
}

export async function ingestSensorReading(
  payloadValue: unknown,
  deviceToken: string,
  expectedCoopId?: string
): Promise<void> {
  const payload = parseSensorPayload(payloadValue);
  if (!deviceToken) {
    throw new DeviceAuthError("Token perangkat tidak valid.");
  }

  const tokenHash = createHash("sha256").update(deviceToken, "utf8").digest("hex");
  const { error } = await getServiceClient().rpc("ingest_sensor_reading", {
    p_device_id: deviceUuidFromSlug(payload.device_id),
    p_token_hash: tokenHash,
    p_suhu_c: payload.suhu_c,
    p_kelembaban_pct: payload.kelembaban_pct,
    p_suhu_tanah_c: payload.suhu_tanah_c,
    p_gas_nilai: payload.gas_nilai,
    p_kipas_aktif: payload.kipas_aktif,
    p_pompa_aktif: payload.pompa_aktif,
    p_dibaca_pada: payload.dibaca_pada,
    p_expected_coop_id: expectedCoopId ?? null
  });

  if (error?.code === "28000") {
    throw new DeviceAuthError("Token perangkat tidak valid.");
  }
  if (error) {
    throw new Error("Bacaan sensor gagal disimpan.");
  }
}
