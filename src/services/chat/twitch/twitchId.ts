/**
 * Twitch user ids are non-zero decimal strings.
 *
 * `"0"` and the channel login are the values callers use when resolution has
 * not produced a real id, so they are not ids for endpoint construction.
 */
export function isTwitchUserId(value: string): boolean {
  return /^\d+$/.test(value) && value !== "0";
}
