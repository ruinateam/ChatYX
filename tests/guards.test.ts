import { expect, test } from "bun:test";
import { isTwitchUserId } from "~/services/chat/twitch/twitchId";
import { clamp } from "~/utils/clamp";
import { isRecord } from "~/utils/isRecord";

test("only non-zero decimal strings are Twitch user ids", () => {
  expect(isTwitchUserId("42")).toBe(true);
  expect(isTwitchUserId("0")).toBe(false);
  expect(isTwitchUserId("")).toBe(false);
  expect(isTwitchUserId("streamer")).toBe(false);
  expect(isTwitchUserId(" 42 ")).toBe(false);
});

test("records are objects but not arrays or null", () => {
  expect(isRecord({})).toBe(true);
  expect(isRecord({ value: 1 })).toBe(true);
  expect(isRecord([])).toBe(false);
  expect(isRecord(null)).toBe(false);
  expect(isRecord("text")).toBe(false);
});

test("clamp keeps the value inside the inclusive range", () => {
  expect(clamp(5, 0, 10)).toBe(5);
  expect(clamp(-1, 0, 10)).toBe(0);
  expect(clamp(11, 0, 10)).toBe(10);
  expect(clamp(0.5, 0.25, 3)).toBe(0.5);
});
