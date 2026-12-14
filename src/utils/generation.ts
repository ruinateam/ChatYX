/**
 * A monotonic ownership token for asynchronous work.
 *
 * A service that owns resettable state captures the current generation before
 * starting an async load and checks `isCurrent()` after every await before it
 * commits. `bump()` makes every previously captured token stale, so a response
 * that arrives after `reset()`/`destroy()` cannot repopulate state that a new
 * owner now controls.
 *
 * This is deliberately tiny: one generation counter, one comparison. Services
 * keep their own reset/commit logic; only the stale-work decision is shared.
 */
export class GenerationGate {
  private value = 0;

  /** The token that work started now should check before committing. */
  capture(): number {
    return this.value;
  }

  /** Invalidate every token captured before this call. */
  bump(): void {
    this.value += 1;
  }

  /** Whether work captured with `token` still owns the store. */
  isCurrent(token: number): boolean {
    return token === this.value;
  }
}
