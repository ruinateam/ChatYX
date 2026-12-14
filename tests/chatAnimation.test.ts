import { describe, expect, test } from "bun:test";
import {
  getAnimationScrollBehavior,
  getMessageEntryAnimationDuration,
  messageSpeedToIntervalMs,
  normalizeChatAnimationMode,
} from "../src/config/chatAnimation";
import { getAnimationStyles } from "../src/services/chat/runtime/animationStyles";

const options = {
  enabled: true,
  duration: 200,
  easing: "ease-out",
} as const;

describe("chat animation modes", () => {
  test("generates distinct entry animations", () => {
    const fadeStyles = getAnimationStyles({ ...options, type: "fade" });
    expect(fadeStyles).toContain("chatMessageFadeIn");
    expect(fadeStyles).not.toMatch(/\b(?:transform|scale|translate):/);
    expect(fadeStyles).toContain("flex-direction: column-reverse");
    expect(fadeStyles).toContain("prefers-reduced-motion: reduce");
    for (const type of [
      "flow",
      "reveal",
      "track",
      "slide",
      "slide-right",
    ] as const) {
      const styles = getAnimationStyles({ ...options, type });
      expect(styles).toContain("flex-direction: column-reverse");
      expect(styles).not.toContain("@keyframes");
      expect(styles).not.toContain("scale:");
    }
    expect(getAnimationStyles({ ...options, type: "track" })).toContain(
      ".chat-track",
    );
    expect(getAnimationStyles({ ...options, type: "reveal" })).not.toContain(
      ".chat-track",
    );
    const ownOrder = getAnimationStyles({
      ...options,
      type: "track",
      horizontal: true,
      reverseLineOrder: true,
    });
    expect(ownOrder).not.toContain("column-reverse");
    expect(ownOrder).not.toContain(".chat-track");
    expect(getAnimationStyles({ ...options, type: "scroll" })).toBe("");
    expect(getAnimationStyles({ ...options, type: "none" })).toBe("");
  });

  test("normalizes unsupported modes", () => {
    expect(normalizeChatAnimationMode("flow")).toBe("flow");
    expect(normalizeChatAnimationMode("unknown")).toBe("fade");
    expect(getAnimationScrollBehavior("scroll")).toBe("smooth");
    expect(getAnimationScrollBehavior("flow")).toBe("auto");
  });

  test("gives flow enough time to read while keeping fade compact", () => {
    expect(getMessageEntryAnimationDuration("flow")).toBe(380);
    expect(getMessageEntryAnimationDuration("reveal")).toBe(320);
    expect(getMessageEntryAnimationDuration("track")).toBe(420);
    expect(getMessageEntryAnimationDuration("slide")).toBe(380);
    expect(getMessageEntryAnimationDuration("slide-right")).toBe(380);
    expect(getMessageEntryAnimationDuration("fade")).toBe(200);
    expect(getMessageEntryAnimationDuration("none")).toBe(200);
  });

  test("maps preview speed steps to readable intervals", () => {
    expect(messageSpeedToIntervalMs(0)).toBeNull();
    expect(messageSpeedToIntervalMs(10)).toBe(3000);
    expect(messageSpeedToIntervalMs(20)).toBe(2000);
    expect(messageSpeedToIntervalMs(30)).toBe(1500);
    expect(messageSpeedToIntervalMs(40)).toBe(1000);
    expect(messageSpeedToIntervalMs(50)).toBe(750);
    expect(messageSpeedToIntervalMs(60)).toBe(500);
    expect(messageSpeedToIntervalMs(70)).toBe(350);
    expect(messageSpeedToIntervalMs(80)).toBe(250);
    expect(messageSpeedToIntervalMs(90)).toBe(150);
    expect(messageSpeedToIntervalMs(100)).toBe(100);
    expect(messageSpeedToIntervalMs(31)).toBe(1500);
  });
});
