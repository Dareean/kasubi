import assert from "node:assert/strict";
import test from "node:test";
import { isDeviceConnected } from "@/lib/device-status";

const now = Date.parse("2026-11-25T00:00:00.000Z");

test("keeps a device online at exactly five minutes since its last report", () => {
  const lastSentAt = new Date(now - 5 * 60_000).toISOString();
  assert.equal(isDeviceConnected(true, lastSentAt, now), true);
});

test("marks a device offline after more than five minutes without a report", () => {
  const lastSentAt = new Date(now - 5 * 60_000 - 1).toISOString();
  assert.equal(isDeviceConnected(true, lastSentAt, now), false);
});

test("treats a device without a report or an online flag as disconnected", () => {
  assert.equal(isDeviceConnected(true, null, now), false);
  assert.equal(isDeviceConnected(false, new Date(now).toISOString(), now), false);
});
