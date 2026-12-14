import { expect, test } from "bun:test";
import {
  getListMotionMode,
  getSlideEntryOffset,
  usesRowShift,
} from "../src/components/chat/listMotion";

const vertical = { horizontal: false, reverseLineOrder: false } as const;

test("bottom-anchored motion modes are the ones that move the feed", () => {
  expect(getListMotionMode({ ...vertical, animation: "fade" })).toBe("fade");
  expect(getListMotionMode({ ...vertical, animation: "flow" })).toBe("flow");
  expect(getListMotionMode({ ...vertical, animation: "reveal" })).toBe(
    "reveal",
  );
  expect(getListMotionMode({ ...vertical, animation: "track" })).toBe("track");
  expect(getListMotionMode({ ...vertical, animation: "slide" })).toBe("slide");
  expect(getListMotionMode({ ...vertical, animation: "slide-right" })).toBe(
    "slide-right",
  );
  // Scroll and none keep the browser's own layout order.
  expect(getListMotionMode({ ...vertical, animation: "scroll" })).toBeNull();
  expect(getListMotionMode({ ...vertical, animation: "none" })).toBeNull();
});

test("row-shifting modes include the slide entrances", () => {
  expect(usesRowShift("fade")).toBe(true);
  expect(usesRowShift("flow")).toBe(true);
  expect(usesRowShift("slide")).toBe(true);
  expect(usesRowShift("slide-right")).toBe(true);
  expect(usesRowShift("reveal")).toBe(false);
  expect(usesRowShift("track")).toBe(false);
  expect(usesRowShift(null)).toBe(false);
});

test("slide entrances move toward the reading edge", () => {
  expect(getSlideEntryOffset("slide")).toBe(-30);
  expect(getSlideEntryOffset("slide-right")).toBe(30);
  expect(getSlideEntryOffset("fade")).toBe(0);
});

test("modes that own the feed stay out of horizontal and newest-first layouts", () => {
  expect(
    getListMotionMode({
      animation: "track",
      horizontal: true,
      reverseLineOrder: false,
    }),
  ).toBeNull();
  expect(
    getListMotionMode({
      animation: "reveal",
      horizontal: false,
      reverseLineOrder: true,
    }),
  ).toBeNull();
  expect(getListMotionMode(null)).toBeNull();
});
