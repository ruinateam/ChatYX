import { describe, expect, test } from "bun:test";
import {
  createSevenTVBadgeUrl,
  parseSevenTVCosmeticCatalog,
} from "../src/services/chat/seven-tv/cosmeticCatalog";

describe("7TV cosmetic catalog", () => {
  test("reads badge definitions and ignores malformed entries", () => {
    const parsed = parseSevenTVCosmeticCatalog({
      data: {
        cosmetics: {
          badges: [
            {
              id: "01M32DMVBEA9GK53DSQ4HS16R5",
              name: "peepoLuv",
              host: { url: "//cdn.7tv.app/badge/01M32DMVBEA9GK53DSQ4HS16R5" },
            },
            { id: "", name: "broken", host: { url: "//cdn.7tv.app/badge/x" } },
            { id: "02", host: null },
          ],
        },
      },
    });

    expect(parsed.badges).toEqual([
      {
        id: "01M32DMVBEA9GK53DSQ4HS16R5",
        data: {
          name: "peepoLuv",
          host: { url: "//cdn.7tv.app/badge/01M32DMVBEA9GK53DSQ4HS16R5" },
        },
      },
    ]);
  });

  test("keeps the paint fields the CSS generator reads", () => {
    const parsed = parseSevenTVCosmeticCatalog({
      data: {
        cosmetics: {
          paints: [
            {
              id: "01FQ8S87J8000BDD0YMN21KEXG",
              name: "Candy Cane",
              function: "LINEAR_GRADIENT",
              color: 255,
              angle: 45,
              repeat: true,
              shape: "circle",
              image_url: "",
              stops: [{ at: 0.1, color: 42 }],
              shadows: [{ x_offset: -1, y_offset: 0, radius: 0.7, color: 102 }],
            },
          ],
        },
      },
    });

    expect(parsed.paints).toEqual([
      {
        id: "01FQ8S87J8000BDD0YMN21KEXG",
        data: {
          name: "Candy Cane",
          function: "LINEAR_GRADIENT",
          color: 255,
          angle: 45,
          repeat: true,
          shape: "circle",
          image_url: "",
          stops: [{ at: 0.1, color: 42 }],
          shadows: [{ x_offset: -1, y_offset: 0, radius: 0.7, color: 102 }],
        },
      },
    ]);
  });

  test("returns nothing for a failed or malformed response", () => {
    expect(parseSevenTVCosmeticCatalog(null)).toEqual({
      badges: [],
      paints: [],
    });
    expect(
      parseSevenTVCosmeticCatalog({ errors: [{ message: "bad" }] }),
    ).toEqual({ badges: [], paints: [] });
    expect(
      parseSevenTVCosmeticCatalog({
        data: { cosmetics: { badges: "nope", paints: 4 } },
      }),
    ).toEqual({ badges: [], paints: [] });
  });

  test("builds a real CDN file URL instead of the extension-less redirect", () => {
    expect(createSevenTVBadgeUrl("//cdn.7tv.app/badge/abc")).toBe(
      "https://cdn.7tv.app/badge/abc/3x.webp",
    );
    expect(createSevenTVBadgeUrl("https://cdn.7tv.app/badge/abc/")).toBe(
      "https://cdn.7tv.app/badge/abc/3x.webp",
    );
    expect(createSevenTVBadgeUrl("//cdn.7tv.app/badge/abc", 4)).toBe(
      "https://cdn.7tv.app/badge/abc/4x.webp",
    );
  });
});
