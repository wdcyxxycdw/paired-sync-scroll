import { describe, expect, it } from "vitest";

import { ProgrammaticScrollGuard } from "../src/core/programmatic-scroll";

describe("programmatic scroll guard", () => {
  it("suppresses one event at the expected position", () => {
    const guard = new ProgrammaticScrollGuard<object>();
    const pane = {};

    guard.mark(pane, 120);

    expect(guard.consume(pane, 120)).toBe(true);
    expect(guard.consume(pane, 120)).toBe(false);
  });

  it("does not suppress a genuine user position", () => {
    const guard = new ProgrammaticScrollGuard<object>();
    const pane = {};
    guard.mark(pane, 120);

    expect(guard.consume(pane, 145)).toBe(false);
    expect(guard.consume(pane, 120)).toBe(false);
  });

  it("can clear an expected programmatic position", () => {
    const guard = new ProgrammaticScrollGuard<object>();
    const pane = {};
    guard.mark(pane, 120);

    guard.clear(pane);

    expect(guard.consume(pane, 120)).toBe(false);
  });
});
