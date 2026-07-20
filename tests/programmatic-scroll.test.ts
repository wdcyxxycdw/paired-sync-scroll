import { describe, expect, it } from "vitest";

import { ProgrammaticScrollGuard } from "../src/core/programmatic-scroll";

describe("programmatic scroll guard", () => {
  it("suppresses all scroll events during the recent programmatic window", () => {
    let now = 1000;
    const guard = new ProgrammaticScrollGuard<object>(() => now, 200);
    const pane = {};

    guard.mark(pane);

    expect(guard.consume(pane)).toBe(true);
    now = 1100;
    expect(guard.consume(pane)).toBe(true);
    now = 1201;
    expect(guard.consume(pane)).toBe(false);
  });

  it("can clear suppression when fresh user input starts", () => {
    let now = 1000;
    const guard = new ProgrammaticScrollGuard<object>(() => now, 200);
    const pane = {};
    guard.mark(pane);

    guard.clear(pane);

    expect(guard.consume(pane)).toBe(false);
  });

  it("expires stale markers", () => {
    let now = 1000;
    const guard = new ProgrammaticScrollGuard<object>(() => now, 200);
    const pane = {};
    guard.mark(pane);
    now = 1201;

    expect(guard.consume(pane)).toBe(false);
  });
});
