/**
 * Narrows an untrusted value to a non-array object.
 *
 * Configuration, provider and storage payloads all cross this boundary the
 * same way, so the check has one definition. Arrays are excluded because every
 * caller reads named fields; treating an array as a record hides a shape error.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
