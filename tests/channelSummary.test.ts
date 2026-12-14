import { afterEach, expect, test } from "bun:test";
import { loadChannelSummary } from "~/services/setup/channelSummary";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("resolves the profile and provider counts from each endpoint", async () => {
  const requested: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requested.push(url);

    if (url.includes("gql.twitch.tv")) {
      const operations = JSON.parse(String(init?.body));
      const operation = operations[0] ?? operations;
      if (
        operation.operationName === "ChatYXSetupChannelSummary" &&
        operation.variables?.logins
      ) {
        return json({
          data: {
            users: [
              {
                id: "42",
                login: "Streamer",
                displayName: "Streamer",
                profileImageURL: "https://example.test/avatar.png",
              },
            ],
          },
        });
      }
      return json({
        data: {
          user: {
            channel: {
              localEmoteSets: [
                { emotes: [{ id: "1" }, { id: "2" }] },
                { emotes: [{ id: "2" }, { id: "3" }] },
              ],
            },
          },
        },
      });
    }

    if (url.includes("7tv.io/v3/users/twitch/42")) {
      return json({ emote_set: { emotes: [{ id: "a" }, { id: "b" }] } });
    }
    if (url.includes("betterttv.net/3/cached/users/twitch/42")) {
      return json({
        channelEmotes: [{ id: "a" }],
        sharedEmotes: [{ id: "b" }, { id: "c" }],
      });
    }
    if (url.includes("frankerfacez.com/v1/room/id/42")) {
      return json({
        sets: { 1: { emoticons: [{ id: "a" }, { id: "b" }, { id: "c" }] } },
      });
    }
    if (url.includes("/modvip/streamer")) {
      return json({
        mods: [{ login: "m1" }, { login: "m2" }],
        vips: [{ login: "v1" }],
      });
    }
    if (url.includes("/founders/streamer")) {
      return json([{ login: "f1" }]);
    }

    return new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;

  const summary = await loadChannelSummary("Streamer");

  expect(summary).toEqual({
    profile: {
      id: "42",
      login: "streamer",
      displayName: "Streamer",
      avatarUrl: "https://example.test/avatar.png",
    },
    emotes: { twitch: 3, sevenTv: 2, bttv: 3, ffz: 3 },
    roles: { moderators: 2, vips: 1, founders: 1, leadModerators: 0 },
  });

  // The profile query is sent with the logins form used by Twitch GQL.
  expect(requested.some((url) => url.includes("gql.twitch.tv"))).toBe(true);
});

test("returns null when the channel does not resolve", async () => {
  globalThis.fetch = (async () =>
    json({ data: { users: [] } })) as unknown as typeof fetch;

  await expect(loadChannelSummary("missing")).resolves.toBeNull();
});
