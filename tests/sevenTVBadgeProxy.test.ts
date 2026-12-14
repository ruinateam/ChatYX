import { afterEach, expect, test } from "bun:test";
import { SevenTVEventApiService } from "../src/services/chat/seven-tv/eventApi";
import { setRteProxyEnabled } from "../src/services/network/rteProxyTransport";

afterEach(() => {
  setRteProxyEnabled(false);
});

function seedBadge(api: SevenTVEventApiService) {
  api.cosmetics.set("01M32DMVBEA9GK53DSQ4HS16R5", {
    _kind: "BADGE",
    name: "peepoLuv",
    host: { url: "//cdn.7tv.app/badge/01M32DMVBEA9GK53DSQ4HS16R5" },
  });
  api.userCosmetics.set("zadrotlshe", ["01M32DMVBEA9GK53DSQ4HS16R5"]);
}

test("7TV badge images use the RTE proxy when it is enabled", () => {
  const api = new SevenTVEventApiService();
  seedBadge(api);
  setRteProxyEnabled(true);

  expect(api.getUserBadges("zadrotlshe")[0].url).toBe(
    "https://ext.rte.net.ru:8443/https://cdn.7tv.app/badge/01M32DMVBEA9GK53DSQ4HS16R5/3x.webp",
  );
});

test("7TV badge images stay direct when the proxy is disabled", () => {
  const api = new SevenTVEventApiService();
  seedBadge(api);

  expect(api.getUserBadges("zadrotlshe")[0].url).toBe(
    "https://cdn.7tv.app/badge/01M32DMVBEA9GK53DSQ4HS16R5/3x.webp",
  );
});
