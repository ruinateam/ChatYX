import { describe, expect, test } from "bun:test";
import {
  generateSevenTVPaintCSS,
  type Paint,
} from "../src/services/chat/seven-tv/paintService";

function createPaint(overrides: Partial<Paint> = {}): Paint {
  return {
    id: "paint-1",
    name: "Test Paint",
    function: "LINEAR_GRADIENT",
    color: null,
    angle: 15,
    stops: [
      { at: 0, color: 0xff0000 },
      { at: 1, color: 0x0000ff },
    ],
    ...overrides,
  };
}

describe("7TV paint CSS", () => {
  test("renders a linear gradient with its angle and stops", () => {
    const css = generateSevenTVPaintCSS(createPaint({ angle: 120 }));

    expect(css).toContain("linear-gradient(120deg");
    expect(css).toContain("#ff0000 0%");
    expect(css).toContain("#0000ff 100%");
    expect(css).toContain("-webkit-text-fill-color: transparent");
  });

  test("renders a radial gradient", () => {
    const css = generateSevenTVPaintCSS(
      createPaint({
        function: "RADIAL_GRADIENT",
        stops: [{ at: 0.5, color: 0x00ff00 }],
      }),
    );

    expect(css).toContain("radial-gradient(circle");
    expect(css).toContain("#00ff00 50%");
  });

  test("renders a URL paint and a solid colour", () => {
    expect(
      generateSevenTVPaintCSS(
        createPaint({
          function: "URL",
          image_url: "https://cdn.example/paint.png",
        }),
      ),
    ).toContain("background: url(https://cdn.example/paint.png)");

    expect(
      generateSevenTVPaintCSS(
        createPaint({ function: "SOLID", color: 0x123456, stops: [] }),
      ),
    ).toContain("color: #123456");
  });

  test("renders text shadows from the paint", () => {
    const css = generateSevenTVPaintCSS(
      createPaint({
        function: "SOLID",
        color: 0xffffff,
        stops: [],
        shadows: [{ x_offset: 1, y_offset: 2, radius: 3, color: 0x000000ff }],
      }),
    );

    expect(css).toContain("text-shadow: 1px 2px 3px #000000ff");
  });
});
