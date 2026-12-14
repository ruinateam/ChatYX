/**
 * External provider endpoints used by more than one module.
 *
 * Keeping the host and path builders here means a provider rename or a new
 * endpoint is one edit, and the diagnostics page, the badge clients and the
 * emote loaders cannot drift apart. RTE keeps a separate host allowlist: that
 * is a security boundary, not a URL helper.
 */

const SEVEN_TV_BASE = "https://7tv.io/v3";
const SEVEN_TV_CDN = "https://cdn.7tv.app";
const BTTV_BASE = "https://api.betterttv.net/3";
const FFZ_BASE = "https://api.frankerfacez.com/v1";

export const SEVEN_TV_API = {
  gql: `${SEVEN_TV_BASE}/gql`,
  /** The global emote set; the diagnostics probe adds `?limit=1` itself. */
  globalEmoteSet: `${SEVEN_TV_BASE}/emote-sets/global`,
  emoteSet: (emoteSetId: string) =>
    `${SEVEN_TV_BASE}/emote-sets/${encodeURIComponent(emoteSetId)}`,
  twitchUser: (channelId: string) =>
    `${SEVEN_TV_BASE}/users/twitch/${encodeURIComponent(channelId)}`,
  user: (userId: string) =>
    `${SEVEN_TV_BASE}/users/${encodeURIComponent(userId)}`,
  emoteAsset: (emoteId: string) => `${SEVEN_TV_CDN}/emote/${emoteId}/4x.webp`,
  EVENT_API_WS: "wss://events.7tv.io/v3",
} as const;

export const BTTV_API = {
  /** The cached BTTV mirror also serves FFZ data under this prefix. */
  cached: (path: string) => `${BTTV_BASE}/cached/${path}`,
  userEmotes: (userId: string) =>
    `${BTTV_BASE}/cached/users/twitch/${encodeURIComponent(userId)}`,
  emoteAsset: (emoteId: string) =>
    `https://cdn.betterttv.net/emote/${emoteId}/3x`,
  BADGES: `${BTTV_BASE}/cached/badges`,
  GLOBAL_EMOTES: `${BTTV_BASE}/cached/emotes/global`,
} as const;

export const FFZ_API = {
  /** The BTTV cache is the fallback source the emote loader reads FFZ from. */
  viaBetterTtvCache: (path: string) =>
    `${BTTV_BASE}/cached/frankerfacez/${path}`,
  BADGES: `${FFZ_BASE}/badges`,
  BADGE_IDS: `${FFZ_BASE}/badges/ids`,
  GLOBAL_SET: `${FFZ_BASE}/set/global`,
  roomById: (channelId: string) =>
    `${FFZ_BASE}/room/id/${encodeURIComponent(channelId)}`,
  roomBadgeMod: (channelName: string) =>
    `https://cdn.frankerfacez.com/room-badge/mod/${encodeURIComponent(channelName)}/4/rounded`,
  roomBadgeVip: (channelName: string) =>
    `https://cdn.frankerfacez.com/room-badge/vip/${encodeURIComponent(channelName)}/4`,
} as const;
