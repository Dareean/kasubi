const OFFLINE_AFTER_MS = 5 * 60_000;

export function isDeviceConnected(
  statusOnline: boolean,
  lastSentAt: string | null,
  now: number
): boolean {
  if (!statusOnline || !lastSentAt) return false;
  return now - new Date(lastSentAt).getTime() <= OFFLINE_AFTER_MS;
}
