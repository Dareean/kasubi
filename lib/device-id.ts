import { createHash } from "node:crypto";

const DEVICE_NAMESPACE = "d3aed644-b46d-5e8e-a7f1-d544992e21ef";

export function deviceUuidFromSlug(deviceSlug: string): string {
  const namespace = Buffer.from(DEVICE_NAMESPACE.replace(/-/g, ""), "hex");
  const hash = createHash("sha1")
    .update(namespace)
    .update(deviceSlug)
    .digest();

  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;

  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
