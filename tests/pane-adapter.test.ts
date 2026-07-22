import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({ MarkdownView: class {} }));
vi.mock("../src/obsidian/editor-extension", () => ({
  getEditorView: () => null,
  isLivePreviewEditor: () => true
}));

import { ObsidianPaneAdapter } from "../src/obsidian/pane-adapter";

class FakeScroller {
  readonly listeners = new Map<string, EventListener>();
  readonly listenerOptions = new Map<string, AddEventListenerOptions | boolean | undefined>();
  clientHeight = 400;
  private top = 0;

  constructor(private readonly maxTop: number) {}

  get scrollTop(): number {
    return this.top;
  }

  set scrollTop(value: number) {
    this.top = Math.max(0, Math.min(this.maxTop, value));
  }

  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions | boolean
  ): void {
    if (typeof listener === "function") {
      this.listeners.set(type, listener);
      this.listenerOptions.set(type, options);
    }
  }

  removeEventListener(type: string): void {
    this.listeners.delete(type);
    this.listenerOptions.delete(type);
  }
}

function createPane(scroller: FakeScroller) {
  return {
    containerEl: {
      querySelector: () => scroller
    }
  };
}

describe("Obsidian pane adapter pixel scrolling", () => {
  it("reads scroll positions and returns the actual clamped result", () => {
    const scroller = new FakeScroller(300);
    scroller.scrollTop = 250;
    const pane = createPane(scroller);
    const adapter = new ObsidianPaneAdapter({} as never);

    expect(adapter.scrollTop(pane as never)).toBe(250);
    expect(adapter.viewportHeight(pane as never)).toBe(400);
    expect(adapter.scrollByPixels(pane as never, 100)).toBe(300);
    expect(adapter.scrollTop(pane as never)).toBe(300);
  });

  it("suppresses only the expected programmatic position", () => {
    const scroller = new FakeScroller(500);
    scroller.scrollTop = 100;
    const pane = createPane(scroller);
    const adapter = new ObsidianPaneAdapter({} as never);

    adapter.scrollByPixels(pane as never, 40);
    expect(adapter.consumeProgrammaticScroll(pane as never)).toBe(true);
    expect(adapter.consumeProgrammaticScroll(pane as never)).toBe(false);

    adapter.scrollByPixels(pane as never, 40);
    scroller.scrollTop = 200;
    expect(adapter.consumeProgrammaticScroll(pane as never)).toBe(false);
  });

  it("registers a cancelable wheel listener and ignores zero vertical deltas", () => {
    const scroller = new FakeScroller(500);
    const pane = createPane(scroller);
    const adapter = new ObsidianPaneAdapter({} as never);
    const listener = vi.fn();

    const stop = adapter.addWheelListener(pane as never, listener);
    const handler = scroller.listeners.get("wheel")!;
    handler({ deltaX: 0, deltaY: 0 } as WheelEvent);
    handler({ deltaX: 0, deltaY: 12 } as WheelEvent);
    handler({ deltaX: 8, deltaY: 0 } as WheelEvent);

    expect(scroller.listenerOptions.get("wheel")).toEqual({ passive: false });
    expect(listener).toHaveBeenCalledTimes(2);

    stop();
    expect(scroller.listeners.has("wheel")).toBe(false);
  });
});
