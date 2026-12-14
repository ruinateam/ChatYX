import { TWITCH_GQL_ENDPOINT, TWITCH_WEB_CLIENT_ID } from "~/config/twitch";
import { fetchJsonWithTimeout } from "~/services/network/fetchJsonWithTimeout";
import { networkClient } from "~/services/network/networkClient";
import { normalizeLogin } from "./logins";

/**
 * Channel summary shown by the setup channel field: the resolved profile plus
 * emote and role counts from Twitch, 7TV, BetterTTV, FrankerFaceZ and IVR.
 *
 * The component renders the result; all network access and response parsing
 * live here so the presentation has no provider knowledge.
 */

export type TwitchChannelProfile = {
  id: string;
  login: string;
  displayName: string;
  avatarUrl: string;
};

export type TwitchChannelSummary = {
  profile: TwitchChannelProfile;
  emotes: {
    twitch: number;
    sevenTv: number;
    bttv: number;
    ffz: number;
  };
  roles: {
    moderators: number;
    vips: number;
    founders: number;
    leadModerators: number;
  };
};

const SUMMARY_TIMEOUT_MS = 10000;

function countArray(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

function uniqueCount(values: Array<string | number | undefined | null>): number {
  return new Set(values.filter((value) => value !== undefined && value !== null)).size;
}

async function fetchTwitchGql(query: string, variables: Record<string, unknown>) {
  const payload = await fetchJsonWithTimeout(
    TWITCH_GQL_ENDPOINT,
    {
      method: "POST",
      headers: {
        "Client-ID": TWITCH_WEB_CLIENT_ID,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        operationName: "ChatYXSetupChannelSummary",
        query,
        variables,
      }),
    },
    SUMMARY_TIMEOUT_MS,
  );

  return (payload as { data?: unknown })?.data;
}

async function loadChannelProfile(login: string): Promise<TwitchChannelProfile | null> {
  try {
    const data = await fetchTwitchGql(
      `
        query ChatYXSetupChannelSummary($logins: [String!]!) {
          users(logins: $logins) {
            id
            login
            displayName
            profileImageURL(width: 96)
          }
        }
      `,
      { logins: [login] },
    );
    const user = (data as { users?: unknown[] })?.users?.[0];
    if (user && typeof user === "object") {
      const entry = user as {
        id?: unknown;
        login?: unknown;
        displayName?: unknown;
        profileImageURL?: unknown;
      };
      const id = String(entry.id || "");
      const resolvedLogin = normalizeLogin(String(entry.login || login));
      if (id && resolvedLogin) {
        return {
          id,
          login: resolvedLogin,
          displayName: String(entry.displayName || entry.login || resolvedLogin),
          avatarUrl: String(entry.profileImageURL || ""),
        };
      }
    }
  } catch {
    // IVR fallback below.
  }

  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    let payload: unknown;
    try {
      const response = await networkClient.request(
        `https://api.ivr.fi/v2/twitch/user?login=${encodeURIComponent(login)}`,
        { route: "rte", init: { signal: controller.signal } },
      );
      if (!response.ok) return null;
      payload = await response.json();
    } finally {
      window.clearTimeout(timeout);
    }
    const user = Array.isArray(payload) ? payload[0] : null;
    if (!user || typeof user !== "object") return null;

    const entry = user as {
      id?: unknown;
      login?: unknown;
      displayName?: unknown;
      logo?: unknown;
    };
    const id = String(entry.id || "");
    const resolvedLogin = normalizeLogin(String(entry.login || login));
    if (!id || !resolvedLogin) return null;

    return {
      id,
      login: resolvedLogin,
      displayName: String(entry.displayName || entry.login || resolvedLogin),
      avatarUrl: String(entry.logo || ""),
    };
  } catch {
    return null;
  }
}

async function loadTwitchEmoteCount(login: string): Promise<number> {
  try {
    const data = await fetchTwitchGql(
      `
        query ChatYXSetupChannelSummary($login: String!) {
          user(login: $login) {
            channel {
              localEmoteSets {
                emotes {
                  id
                }
              }
            }
          }
        }
      `,
      { login },
    );
    const emoteSets = (data as any)?.user?.channel?.localEmoteSets;
    if (!Array.isArray(emoteSets)) return 0;

    return uniqueCount(
      emoteSets.flatMap((set) =>
        Array.isArray(set?.emotes)
          ? set.emotes.map((emote: { id?: unknown }) => String(emote.id || ""))
          : [],
      ),
    );
  } catch {
    return 0;
  }
}

async function loadSevenTvEmoteCount(channelId: string): Promise<number> {
  try {
    const data = await fetchJsonWithTimeout(
      `https://7tv.io/v3/users/twitch/${encodeURIComponent(channelId)}`,
      undefined,
      10000,
    );
    return countArray((data as any)?.emote_set?.emotes);
  } catch {
    return 0;
  }
}

async function loadBttvEmoteCount(channelId: string): Promise<number> {
  try {
    const data = await fetchJsonWithTimeout(
      `https://api.betterttv.net/3/cached/users/twitch/${encodeURIComponent(channelId)}`,
      undefined,
      10000,
    );
    return (
      countArray((data as any)?.channelEmotes) +
      countArray((data as any)?.sharedEmotes)
    );
  } catch {
    return 0;
  }
}

async function loadFfzEmoteCount(channelId: string): Promise<number> {
  try {
    const data = await fetchJsonWithTimeout(
      `https://api.frankerfacez.com/v1/room/id/${encodeURIComponent(channelId)}`,
      undefined,
      10000,
    );
    const sets = (data as any)?.sets;
    if (!sets || typeof sets !== "object") return 0;

    return Object.values(sets as Record<string, unknown>).reduce<number>(
      (total, set) => total + countArray((set as { emoticons?: unknown })?.emoticons),
      0,
    );
  } catch {
    return 0;
  }
}

async function loadRoleCounts(login: string): Promise<TwitchChannelSummary["roles"]> {
  const roles: TwitchChannelSummary["roles"] = {
    moderators: 0,
    vips: 0,
    founders: 0,
    leadModerators: 0,
  };

  const [modVipResult, foundersResult] = await Promise.allSettled([
    fetchJsonWithTimeout(
      `https://api.ivr.fi/v2/twitch/modvip/${encodeURIComponent(login)}`,
      undefined,
      10000,
    ),
    fetchJsonWithTimeout(
      `https://api.ivr.fi/v2/twitch/founders/${encodeURIComponent(login)}`,
      undefined,
      10000,
    ),
  ]);

  if (modVipResult.status === "fulfilled") {
    roles.moderators = countArray((modVipResult.value as any)?.mods);
    roles.vips = countArray((modVipResult.value as any)?.vips);
  }

  if (foundersResult.status === "fulfilled") {
    const founders = Array.isArray(foundersResult.value)
      ? foundersResult.value
      : (foundersResult.value as any)?.founders;
    roles.founders = countArray(founders);
  }

  return roles;
}

/** Resolves a channel and its provider counts, or null when it does not exist. */
export async function loadChannelSummary(
  login: string,
): Promise<TwitchChannelSummary | null> {
  const profile = await loadChannelProfile(login);
  if (!profile) return null;

  const [twitch, sevenTv, bttv, ffz, roles] = await Promise.all([
    loadTwitchEmoteCount(profile.login),
    loadSevenTvEmoteCount(profile.id),
    loadBttvEmoteCount(profile.id),
    loadFfzEmoteCount(profile.id),
    loadRoleCounts(profile.login),
  ]);

  return {
    profile,
    emotes: { twitch, sevenTv, bttv, ffz },
    roles,
  };
}
