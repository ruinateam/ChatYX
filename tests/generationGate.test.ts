import { expect, test } from "bun:test";
import { GenerationGate } from "~/utils/generation";

test("a captured token stays current until the gate is bumped", () => {
  const gate = new GenerationGate();
  const token = gate.capture();

  expect(gate.isCurrent(token)).toBe(true);

  gate.bump();

  expect(gate.isCurrent(token)).toBe(false);
});

test("work started after a bump owns the store again", () => {
  const gate = new GenerationGate();
  const stale = gate.capture();
  gate.bump();

  const fresh = gate.capture();
  expect(gate.isCurrent(fresh)).toBe(true);
  expect(gate.isCurrent(stale)).toBe(false);
});

test("captures are distinct across successive resets", () => {
  const gate = new GenerationGate();
  const first = gate.capture();
  gate.bump();
  const second = gate.capture();
  gate.bump();
  const third = gate.capture();

  expect(new Set([first, second, third]).size).toBe(3);
});
