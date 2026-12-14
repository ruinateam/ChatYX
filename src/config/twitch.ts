// Production only uses a backend when explicitly configured.
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export const TWITCH_CONFIG = {
  /**
   * Whether `VITE_API_URL` points the Twitch calls at the project backend.
   * Callers that would otherwise request a relative primary URL need this to
   * decide between the backend and the public fallback.
   */
  backendConfigured: Boolean(API_BASE),
  API_BASE_URL: API_BASE ? `${API_BASE}/api/twitch` : "",

  TWITCH_API_BASE: "https://api.twitch.tv/helix",
  TWITCH_OAUTH_URL: "https://id.twitch.tv/oauth2/token",
};

/**
 * Public anonymous GQL endpoint and its well-known web client id. Shared by the
 * setup bot-profile lookups, the channel summary field, the badge client and the
 * predictions client so the constants are declared once.
 */
export const TWITCH_GQL_ENDPOINT = "https://gql.twitch.tv/gql";
export const TWITCH_WEB_CLIENT_ID =
  import.meta.env.VITE_TWITCH_GQL_CLIENT_ID || "kimne78kx3ncx6brgo4mv6wki5h1ko";

export const FALLBACK_APIS = {
  badges_global: "https://api.ivr.fi/v2/twitch/badges/global",
  badges_channel: (channelName: string) =>
    `https://api.ivr.fi/v2/twitch/badges/channel?login=${encodeURIComponent(channelName)}`,
  user_info: (channelName: string) =>
    `https://api.ivr.fi/v2/twitch/user?login=${encodeURIComponent(channelName)}`,
  // Cheermotes require a local API with OAuth — no public endpoint available
  cheermotes: null,
};
