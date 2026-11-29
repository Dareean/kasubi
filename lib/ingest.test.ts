import assert from "node:assert/strict";
import test from "node:test";
import { deviceUuidFromSlug } from "@/lib/device-id";
import { extractDeviceToken, parseSensorPayload, PayloadError } from "@/lib/ingest";

const validPayload = {
  device_id: "esp32-prototipe-01",
  dibaca_pada: "2026-11-10T03:15:00Z",
  suhu_c: 31.8,
  kelembaban_pct: 68.5,
  suhu_tanah_c: 29.4,
  gas_nilai: 412,
  kipas_aktif: true,
  pompa_aktif: false,
  rssi_wifi: -67
};

test("accepts the exact device contract and preserves null sensor readings", () => {
  const parsed = parseSensorPayload({
    ...validPayload,
    suhu_c: null,
    kelembaban_pct: null
  });

  assert.equal(parsed.suhu_c, null);
  assert.equal(parsed.kelembaban_pct, null);
  assert.equal(parsed.gas_nilai, 412);
});

test("accepts zero sensor readings without treating them as missing", () => {
  const parsed = parseSensorPayload({ ...validPayload, suhu_c: 0 });
  assert.equal(parsed.suhu_c, 0);
});

test("rejects payload fields outside the published contract", () => {
  assert.throws(
    () => parseSensorPayload({ ...validPayload, extra: true }),
    PayloadError
  );
});

test("rejects non-UTC timestamps and non-boolean actuator states", () => {
  assert.throws(
    () => parseSensorPayload({ ...validPayload, dibaca_pada: "2026-11-10 03:15:00" }),
    PayloadError
  );
  assert.throws(
    () => parseSensorPayload({ ...validPayload, kipas_aktif: 1 }),
    PayloadError
  );
});

test("maps the payload device slug to the seeded database UUID", () => {
  assert.equal(
    deviceUuidFromSlug("esp32-prototipe-01"),
    "2853a4e2-370a-5d10-834c-65929e846e7b"
  );
});

test("extracts device token from Bearer Authorization or x-device-token header", () => {
  assert.equal(
    extractDeviceToken(new Headers({ authorization: "Bearer rahasia-perangkat" })),
    "rahasia-perangkat"
  );
  assert.equal(
    extractDeviceToken(new Headers({ "x-device-token": "token-cadangan" })),
    "token-cadangan"
  );
  assert.equal(extractDeviceToken(new Headers()), "");
});
