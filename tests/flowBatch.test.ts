import { expect, test } from "bun:test";
import {
  measureFlowBatch,
  remainingOffsetsAfterRowResize,
} from "../src/components/chat/flowBatch";

test("a batch of new rows measures by its total height", () => {
  const rows = [12.25, 30.25].map((height) => ({
    getBoundingClientRect: () => ({ height }),
  })) as unknown as HTMLElement[];

  expect(measureFlowBatch(rows)).toBe(42.5);
});

test("rows absorb simultaneous growth and shrinkage below them without losing their current offset", () => {
  expect(
    remainingOffsetsAfterRowResize([0, 8, 8, 8], [18.5, -12.25, 0, 90]),
  ).toEqual([0, 26.5, 14.25, 14.25]);
  expect(remainingOffsetsAfterRowResize([0, 22, 22], [0, -18, 0])).toEqual([
    0, 22, 4,
  ]);
});
