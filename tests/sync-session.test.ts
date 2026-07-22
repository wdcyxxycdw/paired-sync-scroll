import { describe, expect, it } from "vitest";

import { PairStore } from "../src/core/pair-store";
import {
  normalizeWheelDelta,
  SyncSessionCoordinator,
  type ModifierEventLike,
  type WheelEventLike
} from "../src/core/sync-session";
import type { IndependentScrollModifier } from "../src/core/models";

interface Pane {
  id: string;
  path: string;
  top: number;
  maxTop: number;
  height: number;
}

class FakeAdapter {
  pair: [Pane, Pane] | null = null;
  scrollListeners = new Map<Pane, () => void>();
  wheelListeners = new Map<Pane, (event: WheelEvent) => void>();
  expectedProgrammatic = new Map<Pane, number>();
  scrolls: Array<[string, number, number]> = [];

  findEligiblePair(): { first: Pane; second: Pane } | null {
    return this.pair ? { first: this.pair[0], second: this.pair[1] } : null;
  }

  path(pane: Pane): string {
    return pane.path;
  }

  scrollTop(pane: Pane): number {
    return pane.top;
  }

  viewportHeight(pane: Pane): number {
    return pane.height;
  }

  scrollByPixels(pane: Pane, delta: number): number {
    const before = pane.top;
    pane.top = Math.max(0, Math.min(pane.maxTop, pane.top + delta));
    if (pane.top !== before) {
      this.expectedProgrammatic.set(pane, pane.top);
    }
    this.scrolls.push([pane.id, delta, pane.top]);
    return pane.top;
  }

  clearProgrammaticScroll(pane: Pane): void {
    this.expectedProgrammatic.delete(pane);
  }

  consumeProgrammaticScroll(pane: Pane): boolean {
    const expected = this.expectedProgrammatic.get(pane);
    if (expected === undefined) {
      return false;
    }
    this.expectedProgrammatic.delete(pane);
    return expected === pane.top;
  }

  addScrollListener(pane: Pane, listener: () => void): () => void {
    this.scrollListeners.set(pane, listener);
    return () => this.scrollListeners.delete(pane);
  }

  addWheelListener(pane: Pane, listener: (event: WheelEvent) => void): () => void {
    this.wheelListeners.set(pane, listener);
    return () => this.wheelListeners.delete(pane);
  }

  emitScroll(pane: Pane): void {
    this.scrollListeners.get(pane)?.();
  }
}

function createSession(modifier: IndependentScrollModifier = "alt") {
  const first: Pane = { id: "left", path: "a.md", top: 120, maxTop: 1000, height: 500 };
  const second: Pane = { id: "right", path: "b.md", top: 260, maxTop: 1000, height: 400 };
  const adapter = new FakeAdapter();
  adapter.pair = [first, second];
  const store = new PairStore();
  store.set("a.md", "b.md");
  const session = new SyncSessionCoordinator(adapter, store, () => modifier);
  return { first, second, adapter, store, session };
}

function modifierEvent(
  type: "keydown" | "keyup",
  key: "alt" | "mod" | "shift",
  down: boolean
): ModifierEventLike {
  return {
    type,
    altKey: key === "alt" && down,
    metaKey: key === "mod" && down,
    ctrlKey: false,
    shiftKey: key === "shift" && down
  };
}

interface TestWheelEvent extends WheelEventLike {
  prevented: boolean;
}

function wheelEvent(options: {
  key?: "alt" | "mod" | "ctrl" | "shift";
  deltaX?: number;
  deltaY?: number;
  deltaMode?: number;
} = {}): TestWheelEvent {
  const key = options.key;
  return {
    altKey: key === "alt",
    metaKey: key === "mod",
    ctrlKey: key === "ctrl",
    shiftKey: key === "shift",
    deltaX: options.deltaX ?? 0,
    deltaY: options.deltaY ?? 20,
    deltaMode: options.deltaMode ?? 0,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    }
  };
}

describe("sync session coordinator", () => {
  it("starts on an eligible pair without moving either pane", () => {
    const { session, adapter, first, second } = createSession();

    session.refresh();

    expect(session.hasActiveSession()).toBe(true);
    expect(adapter.scrolls).toEqual([]);
    expect(first.top).toBe(120);
    expect(second.top).toBe(260);
  });

  it("suspends and resumes from the current pixel positions without alignment", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    adapter.pair = null;
    session.refresh();
    first.top = 350;
    second.top = 500;
    adapter.pair = [first, second];

    session.refresh();
    first.top = 365;
    adapter.emitScroll(first);

    expect(adapter.scrolls).toEqual([["right", 15, 515]]);
  });

  it("restarts when the same panes display another stored pair", () => {
    const { session, adapter, first, second, store } = createSession();
    session.refresh();
    store.set("c.md", "d.md");
    first.path = "c.md";
    second.path = "d.md";
    first.top = 300;
    second.top = 450;

    session.refresh();
    second.top = 475;
    adapter.emitScroll(second);

    expect(adapter.scrolls).toEqual([["left", 25, 325]]);
  });

  it("removes listeners when destroyed or unpaired", () => {
    const { session, adapter } = createSession();
    session.refresh();

    session.forgetPair("b.md", "a.md");

    expect(session.hasActiveSession()).toBe(false);
    expect(adapter.scrollListeners.size).toBe(0);
    expect(adapter.wheelListeners.size).toBe(0);
  });

  it("applies actual pixel deltas in both directions", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    first.top = 175;
    adapter.emitScroll(first);
    adapter.emitScroll(second);
    second.top = 300;
    adapter.emitScroll(second);

    expect(adapter.scrolls).toEqual([
      ["right", 55, 315],
      ["left", -15, 160]
    ]);
  });

  it("records a clamped target position as the next baseline", () => {
    const { session, adapter, first, second } = createSession();
    second.top = 990;
    session.refresh();
    first.top = 170;
    adapter.emitScroll(first);
    adapter.emitScroll(second);
    second.top = 980;
    adapter.emitScroll(second);

    expect(adapter.scrolls).toEqual([
      ["right", 50, 1000],
      ["left", -20, 150]
    ]);
  });

  it("does not swallow a genuine user move after an expected programmatic position", () => {
    const { session, adapter, first } = createSession();
    session.refresh();
    adapter.expectedProgrammatic.set(first, 150);
    first.top = 180;

    adapter.emitScroll(first);

    expect(adapter.scrolls).toEqual([["right", 60, 320]]);
  });

  it.each([
    ["alt", "alt"],
    ["mod", "mod"],
    ["shift", "shift"]
  ] as const)("intercepts %s and scrolls only the current pane", (modifier, key) => {
    const { session, adapter, first, second } = createSession(modifier);
    session.refresh();
    const event = wheelEvent({ key, deltaY: 30 });

    session.onWheel(first, event);
    adapter.emitScroll(first);

    expect(event.prevented).toBe(true);
    expect(first.top).toBe(150);
    expect(second.top).toBe(260);
    expect(adapter.scrolls).toEqual([["left", 30, 150]]);
  });

  it("accepts Ctrl as the configurable Mod gesture", () => {
    const { session, first, second } = createSession("mod");
    session.refresh();
    const event = wheelEvent({ key: "ctrl", deltaY: 25 });

    session.onWheel(first, event);

    expect(event.prevented).toBe(true);
    expect(first.top).toBe(145);
    expect(second.top).toBe(260);
  });

  it("uses Shift-converted horizontal deltas as vertical independent scrolling", () => {
    const { session, first, second } = createSession("shift");
    session.refresh();
    const event = wheelEvent({ key: "shift", deltaX: 35, deltaY: 0 });

    session.onWheel(first, event);

    expect(event.prevented).toBe(true);
    expect(first.top).toBe(155);
    expect(second.top).toBe(260);
  });

  it("does not swallow pure horizontal gestures for other modifiers", () => {
    const { session, first } = createSession("alt");
    session.refresh();
    const event = wheelEvent({ key: "alt", deltaX: 35, deltaY: 0 });

    session.onWheel(first, event);

    expect(event.prevented).toBe(false);
    expect(first.top).toBe(120);
  });

  it("resets independent state after a lost keyup without moving either pane", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    session.onWheel(first, wheelEvent({ key: "alt", deltaY: 80 }));
    adapter.emitScroll(first);

    session.resetIndependentScroll();
    first.top += 15;
    adapter.emitScroll(first);

    expect(first.top).toBe(215);
    expect(second.top).toBe(275);
  });

  it("leaves both panes in place on release and excludes independent movement from the next delta", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    session.onModifierKeyChange(modifierEvent("keydown", "alt", true));
    session.onWheel(first, wheelEvent({ key: "alt", deltaY: 80 }));
    adapter.emitScroll(first);

    session.onModifierKeyChange(modifierEvent("keyup", "alt", false));

    expect(first.top).toBe(200);
    expect(second.top).toBe(260);
    first.top = 215;
    adapter.emitScroll(first);
    expect(second.top).toBe(275);
  });

  it("does not intercept outside an active session or when disabled", () => {
    const inactive = createSession();
    const inactiveEvent = wheelEvent({ key: "alt" });
    inactive.session.onWheel(inactive.first, inactiveEvent);

    const disabled = createSession("disabled");
    disabled.session.refresh();
    const disabledEvent = wheelEvent({ key: "alt" });
    disabled.session.onWheel(disabled.first, disabledEvent);

    expect(inactiveEvent.prevented).toBe(false);
    expect(disabledEvent.prevented).toBe(false);
    expect(inactive.adapter.scrolls).toEqual([]);
    expect(disabled.adapter.scrolls).toEqual([]);
  });

  it("returns to ordinary synchronization if the modifier is absent from a wheel event", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    session.onWheel(first, wheelEvent({ key: "alt", deltaY: 50 }));
    adapter.emitScroll(first);
    const ordinaryEvent = wheelEvent({ deltaY: 10 });

    session.onWheel(first, ordinaryEvent);
    first.top += 10;
    adapter.emitScroll(first);

    expect(ordinaryEvent.prevented).toBe(false);
    expect(second.top).toBe(270);
  });
});

describe("wheel delta normalization", () => {
  it("keeps pixel deltas unchanged", () => {
    expect(normalizeWheelDelta({ deltaX: 0, deltaY: 12.5, deltaMode: 0, shiftKey: false }, 600)).toBe(12.5);
  });

  it("converts line and page deltas to pixels", () => {
    expect(normalizeWheelDelta({ deltaX: 0, deltaY: 3, deltaMode: 1, shiftKey: false }, 600)).toBe(48);
    expect(normalizeWheelDelta({ deltaX: 0, deltaY: -1, deltaMode: 2, shiftKey: false }, 600)).toBe(-600);
  });

  it("uses Shift-converted horizontal input when vertical delta is absent", () => {
    expect(normalizeWheelDelta({ deltaX: 25, deltaY: 0, deltaMode: 0, shiftKey: true }, 600)).toBe(25);
    expect(normalizeWheelDelta({ deltaX: 25, deltaY: 0, deltaMode: 0, shiftKey: false }, 600)).toBe(0);
  });
});
