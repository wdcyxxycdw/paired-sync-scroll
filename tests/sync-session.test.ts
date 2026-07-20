import { describe, expect, it, vi } from "vitest";

import { SyncSessionCoordinator } from "../src/core/sync-session";
import { PairStore } from "../src/core/pair-store";
import { CalibrationUndo } from "../src/core/calibration-undo";
import type { CalibrationModifier, LineAnchor } from "../src/core/models";

interface Pane {
  id: string;
  path: string;
  line: number;
  lineCount: number;
  focused?: boolean;
}

class FakeAdapter {
  pair: [Pane, Pane] | null = null;
  scrollListeners = new Map<Pane, () => void>();
  wheelListeners = new Map<Pane, (event: WheelEvent) => void>();
  programmatic = new Set<Pane>();
  scrolls: Array<[string, number]> = [];
  flashes: Array<[string, number[]]> = [];

  findEligiblePair(): { first: Pane; second: Pane } | null {
    return this.pair ? { first: this.pair[0], second: this.pair[1] } : null;
  }

  path(pane: Pane): string {
    return pane.path;
  }

  isFocused(pane: Pane): boolean {
    return pane.focused === true;
  }

  topLogicalLine(pane: Pane): number {
    return pane.line;
  }

  bodyLineCount(pane: Pane): number {
    return pane.lineCount;
  }

  scrollLogicalLineToTop(pane: Pane, line: number): void {
    pane.line = line;
    this.scrolls.push([pane.id, line]);
    this.programmatic.add(pane);
  }

  clearProgrammaticScroll(pane: Pane): void {
    this.programmatic.delete(pane);
  }

  consumeProgrammaticScroll(pane: Pane): boolean {
    return this.programmatic.delete(pane);
  }

  addScrollListener(pane: Pane, listener: () => void): () => void {
    this.scrollListeners.set(pane, listener);
    return () => this.scrollListeners.delete(pane);
  }

  addWheelListener(pane: Pane, listener: (event: WheelEvent) => void): () => void {
    this.wheelListeners.set(pane, listener);
    return () => this.wheelListeners.delete(pane);
  }

  flashLogicalLines(pane: Pane, lines: readonly number[]): void {
    this.flashes.push([pane.id, [...lines]]);
  }

  emitScroll(pane: Pane): void {
    this.scrollListeners.get(pane)?.();
  }
}

function createSession(options: {
  anchors?: LineAnchor[];
  modifier?: CalibrationModifier;
  notice?: (message: string) => void;
} = {}) {
  const first: Pane = { id: "left", path: "a.md", line: 120, lineCount: 500, focused: true };
  const second: Pane = { id: "right", path: "b.md", line: 135, lineCount: 500 };
  const adapter = new FakeAdapter();
  adapter.pair = [first, second];
  const store = new PairStore();
  store.set("a.md", "b.md", options.anchors ?? [{ aLine: 120, bLine: 135 }]);
  const persist = vi.fn(async () => undefined);
  const notice = options.notice ?? vi.fn();
  const session = new SyncSessionCoordinator(
    adapter,
    store,
    new CalibrationUndo(),
    () => options.modifier ?? "alt",
    persist,
    notice
  );
  return { first, second, adapter, store, persist, notice, session };
}

describe("sync session coordinator", () => {
  it("starts on an eligible stored pair and aligns from the focused pane", () => {
    const { session, adapter } = createSession();

    session.refresh();

    expect(adapter.scrolls).toEqual([["right", 135]]);
    expect(session.hasActiveSession()).toBe(true);
  });

  it("suspends when layout becomes ineligible and resumes from current focus", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    adapter.scrolls.length = 0;
    adapter.pair = null;
    session.refresh();
    first.focused = false;
    second.focused = true;
    second.line = 200;
    adapter.pair = [first, second];

    session.refresh();

    expect(adapter.scrolls).toEqual([["left", 185]]);
  });

  it("restarts the session when the same pane objects open a different stored pair", () => {
    const { session, adapter, first, second, store } = createSession();
    session.refresh();
    adapter.scrolls.length = 0;
    store.set("c.md", "d.md", [{ aLine: 10, bLine: 20 }]);
    first.path = "c.md";
    first.line = 30;
    second.path = "d.md";

    session.refresh();

    expect(adapter.scrolls).toEqual([["right", 40]]);
  });

  it("restarts when the same panes swap the paired files", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    adapter.scrolls.length = 0;
    first.path = "b.md";
    first.line = 200;
    second.path = "a.md";
    second.line = 185;

    session.refresh();

    expect(adapter.scrolls).toEqual([["right", 185]]);
  });

  it("removes pane listeners when destroyed", () => {
    const { session, adapter, first } = createSession();
    session.refresh();
    adapter.scrolls.length = 0;

    session.destroy();
    first.line = 200;
    adapter.emitScroll(first);

    expect(adapter.scrolls).toEqual([]);
    expect(session.hasActiveSession()).toBe(false);
  });

  it("keeps an explicit pause across temporary layout suspension", () => {
    const { session, adapter } = createSession();
    session.refresh();
    expect(session.togglePause()).toBe(true);
    adapter.pair = null;
    session.refresh();
    adapter.pair = [
      { id: "new-left", path: "a.md", line: 120, lineCount: 500, focused: true },
      { id: "new-right", path: "b.md", line: 135, lineCount: 500 }
    ];

    session.refresh();

    expect(session.isPaused()).toBe(true);
  });

  it("forgets paused state and listeners when a pair is permanently removed", () => {
    const { session, adapter } = createSession();
    session.refresh();
    expect(session.togglePause()).toBe(true);

    session.forgetPair("b.md", "a.md");

    expect(session.hasActiveSession()).toBe(false);
    expect(adapter.scrollListeners.size).toBe(0);
    expect(adapter.wheelListeners.size).toBe(0);

    adapter.pair = null;
    session.refresh();
    adapter.pair = [
      { id: "new-left", path: "a.md", line: 120, lineCount: 500, focused: true },
      { id: "new-right", path: "b.md", line: 135, lineCount: 500 }
    ];
    session.refresh();

    expect(session.isPaused()).toBe(false);
  });

  it("synchronizes user scrolls in both directions and consumes programmatic events", () => {
    const { session, adapter, first, second } = createSession();
    session.refresh();
    adapter.scrolls.length = 0;
    first.line = 200;

    adapter.emitScroll(first);
    adapter.emitScroll(second);

    expect(adapter.scrolls).toEqual([["right", 215]]);
  });

  it("does not suppress a real user scroll that happens after a recent programmatic event", () => {
    const { session, adapter, first } = createSession();
    session.refresh();
    adapter.scrolls.length = 0;
    first.line = 200;
    adapter.programmatic.add(first);

    session.syncFrom(first, true);

    expect(adapter.scrolls).toEqual([["right", 215]]);
  });

  it("pauses and resumes without changing pair data", () => {
    const { session, adapter, first, store } = createSession();
    session.refresh();
    adapter.scrolls.length = 0;

    expect(session.togglePause()).toBe(true);
    first.line = 220;
    adapter.emitScroll(first);
    expect(adapter.scrolls).toEqual([]);

    expect(session.togglePause()).toBe(false);
    expect(adapter.scrolls).toEqual([["right", 235]]);
    expect(store.has("a.md", "b.md")).toBe(true);
  });

  it("creates an anchor on modifier release and can undo it", async () => {
    const { session, first, second, store, persist } = createSession();
    session.refresh();
    second.line = 225;

    await session.onModifierKeyChange({ type: "keydown", altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    session.onWheel(first, { altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    first.line = 200;
    await session.onModifierKeyChange({ type: "keyup", altKey: false, metaKey: false, ctrlKey: false, shiftKey: false });

    expect(store.get("a.md", "b.md")!.anchors).toEqual([
      { aLine: 120, bLine: 135 },
      { aLine: 200, bLine: 225 }
    ]);
    expect(persist).toHaveBeenCalledTimes(1);

    expect(await session.undoLatestCalibration()).toBe(true);
    expect(store.get("a.md", "b.md")!.anchors).toEqual([{ aLine: 120, bLine: 135 }]);
  });

  it("calibrates correctly when the second stable endpoint is the moved pane", async () => {
    const { session, first, second, store } = createSession();
    session.refresh();
    first.focused = false;
    second.focused = true;
    first.line = 200;

    await session.onModifierKeyChange({ type: "keydown", altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    session.onWheel(second, { altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    second.line = 225;
    await session.onModifierKeyChange({ type: "keyup", altKey: false, metaKey: false, ctrlKey: false, shiftKey: false });

    expect(store.get("a.md", "b.md")!.anchors).toEqual([
      { aLine: 120, bLine: 135 },
      { aLine: 200, bLine: 225 }
    ]);
  });

  it("rejects an invalid calibration, restores old mapping, and flashes conflicts", async () => {
    const notice = vi.fn();
    const { session, adapter, first, second, store } = createSession({ notice });
    session.refresh();
    adapter.scrolls.length = 0;
    second.line = 180;

    await session.onModifierKeyChange({ type: "keydown", altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    session.onWheel(first, { altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    first.line = 200;
    await session.onModifierKeyChange({ type: "keyup", altKey: false, metaKey: false, ctrlKey: false, shiftKey: false });

    expect(store.get("a.md", "b.md")!.anchors).toEqual([{ aLine: 120, bLine: 135 }]);
    expect(adapter.scrolls).toEqual([["right", 215]]);
    expect(adapter.flashes).toEqual([
      ["left", [120, 200]],
      ["right", [135, 180]]
    ]);
    expect(notice).toHaveBeenCalledOnce();
  });

  it("does not save a calibration when the wheel gesture did not move the top line", async () => {
    const { session, first, store, persist } = createSession();
    session.refresh();

    await session.onModifierKeyChange({ type: "keydown", altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    session.onWheel(first, { altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    await session.onModifierKeyChange({ type: "keyup", altKey: false, metaKey: false, ctrlKey: false, shiftKey: false });

    expect(store.get("a.md", "b.md")!.anchors).toEqual([{ aLine: 120, bLine: 135 }]);
    expect(persist).not.toHaveBeenCalled();
  });

  it("does not intercept calibration outside an active unpaused session", async () => {
    const { session, adapter, first, store } = createSession();
    await session.onModifierKeyChange({ type: "keydown", altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    session.onWheel(first, { altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
    await session.onModifierKeyChange({ type: "keyup", altKey: false, metaKey: false, ctrlKey: false, shiftKey: false });

    expect(adapter.scrolls).toEqual([]);
    expect(store.get("a.md", "b.md")!.anchors).toEqual([{ aLine: 120, bLine: 135 }]);
  });
});
