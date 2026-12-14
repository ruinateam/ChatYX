import { expect, test } from "bun:test";
import { isTwitchUserId } from "~/services/chat/twitch/twitchId";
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
