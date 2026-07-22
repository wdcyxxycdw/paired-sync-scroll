import { pairKey, PairStore } from "./pair-store";
import type { IndependentScrollModifier } from "./models";

const DOM_DELTA_PIXEL = 0;
const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;
const LINE_DELTA_PIXELS = 16;

export interface ModifierEventLike {
  type?: string;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

export interface WheelEventLike extends ModifierEventLike {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  preventDefault(): void;
}

export interface SyncPaneAdapter<Pane extends object> {
  findEligiblePair(): { first: Pane; second: Pane } | null;
  path(pane: Pane): string;
  scrollTop(pane: Pane): number;
  viewportHeight(pane: Pane): number;
  scrollByPixels(pane: Pane, delta: number): number;
  clearProgrammaticScroll(pane: Pane): void;
  consumeProgrammaticScroll(pane: Pane): boolean;
  addScrollListener(pane: Pane, listener: () => void): () => void;
  addWheelListener(pane: Pane, listener: (event: WheelEvent) => void): () => void;
}

interface ActiveSession<Pane extends object> {
  first: Pane;
  second: Pane;
  firstTop: number;
  secondTop: number;
  pairKey: string;
  stopListeners: Array<() => void>;
}

export class SyncSessionCoordinator<Pane extends object> {
  private active: ActiveSession<Pane> | null = null;
  private independentPane: Pane | null = null;
  private modifierDown = false;
  private activeOrderedPaths: [string, string] | null = null;

  constructor(
    private readonly adapter: SyncPaneAdapter<Pane>,
    private readonly pairStore: PairStore,
    private readonly getModifier: () => IndependentScrollModifier
  ) {}

  refresh(): void {
    const pair = this.adapter.findEligiblePair();
    if (!pair || !this.pairStore.has(this.adapter.path(pair.first), this.adapter.path(pair.second))) {
      this.stopActiveSession();
      return;
    }

    const firstPath = this.adapter.path(pair.first);
    const secondPath = this.adapter.path(pair.second);
    const currentPairKey = pairKey(firstPath, secondPath);
    if (
      this.active?.first === pair.first
      && this.active.second === pair.second
      && this.active.pairKey === currentPairKey
      && this.activeOrderedPaths?.[0] === firstPath
      && this.activeOrderedPaths[1] === secondPath
    ) {
      return;
    }

    this.stopActiveSession();
    const active: ActiveSession<Pane> = {
      first: pair.first,
      second: pair.second,
      firstTop: this.adapter.scrollTop(pair.first),
      secondTop: this.adapter.scrollTop(pair.second),
      pairKey: currentPairKey,
      stopListeners: []
    };
    active.stopListeners.push(
      this.adapter.addScrollListener(active.first, () => this.syncFrom(active.first)),
      this.adapter.addScrollListener(active.second, () => this.syncFrom(active.second)),
      this.adapter.addWheelListener(active.first, (event) => this.onWheel(active.first, event)),
      this.adapter.addWheelListener(active.second, (event) => this.onWheel(active.second, event))
    );
    this.active = active;
    this.activeOrderedPaths = [firstPath, secondPath];
  }

  hasActiveSession(): boolean {
    return this.active !== null;
  }

  forgetPair(firstPath: string, secondPath: string): void {
    if (this.active?.pairKey === pairKey(firstPath, secondPath)) {
      this.stopActiveSession();
    }
  }

  onModifierKeyChange(event: ModifierEventLike): void {
    if (!this.active || this.getModifier() === "disabled") {
      return;
    }

    const matches = this.matchesModifier(event);
    if (event.type === "keydown" && matches) {
      this.modifierDown = true;
      return;
    }

    if (event.type === "keyup" && this.modifierDown && !matches) {
      this.resetIndependentScroll();
    }
  }

  resetIndependentScroll(): void {
    this.modifierDown = false;
    this.independentPane = null;
    this.refreshBaselines();
  }

  onWheel(pane: Pane, event: WheelEventLike): void {
    const active = this.active;
    if (!active || (pane !== active.first && pane !== active.second)) {
      return;
    }

    if (!this.matchesModifier(event)) {
      if (this.independentPane) {
        this.resetIndependentScroll();
      }
      this.adapter.clearProgrammaticScroll(pane);
      return;
    }

    const delta = normalizeWheelDelta(event, this.adapter.viewportHeight(pane));
    if (delta === 0) {
      return;
    }

    event.preventDefault();
    this.adapter.clearProgrammaticScroll(pane);
    this.modifierDown = true;
    this.independentPane = pane;
    const actualTop = this.adapter.scrollByPixels(pane, delta);
    this.setBaseline(pane, actualTop);
  }

  destroy(): void {
    this.stopActiveSession();
  }

  syncFrom(source: Pane): void {
    const active = this.active;
    if (!active || (source !== active.first && source !== active.second)) {
      return;
    }

    const currentTop = this.adapter.scrollTop(source);
    const previousTop = this.getBaseline(source);
    this.setBaseline(source, currentTop);
    if (this.adapter.consumeProgrammaticScroll(source) || this.independentPane === source) {
      return;
    }

    const delta = currentTop - previousTop;
    if (delta === 0) {
      return;
    }

    const target = source === active.first ? active.second : active.first;
    const actualTargetTop = this.adapter.scrollByPixels(target, delta);
    this.setBaseline(target, actualTargetTop);
  }

  private getBaseline(pane: Pane): number {
    if (!this.active) {
      return this.adapter.scrollTop(pane);
    }
    return pane === this.active.first ? this.active.firstTop : this.active.secondTop;
  }

  private setBaseline(pane: Pane, value: number): void {
    if (!this.active) {
      return;
    }
    if (pane === this.active.first) {
      this.active.firstTop = value;
    } else if (pane === this.active.second) {
      this.active.secondTop = value;
    }
  }

  private refreshBaselines(): void {
    if (!this.active) {
      return;
    }
    this.active.firstTop = this.adapter.scrollTop(this.active.first);
    this.active.secondTop = this.adapter.scrollTop(this.active.second);
  }

  private matchesModifier(event: ModifierEventLike): boolean {
    switch (this.getModifier()) {
      case "alt":
        return event.altKey;
      case "mod":
        return event.metaKey || event.ctrlKey;
      case "shift":
        return event.shiftKey;
      case "disabled":
        return false;
    }
  }

  private stopActiveSession(): void {
    this.active?.stopListeners.forEach((stop) => stop());
    this.active = null;
    this.activeOrderedPaths = null;
    this.independentPane = null;
    this.modifierDown = false;
  }
}

export function normalizeWheelDelta(
  event: Pick<WheelEventLike, "deltaX" | "deltaY" | "deltaMode" | "shiftKey">,
  viewportHeight: number
): number {
  const inputDelta = event.deltaY !== 0
    ? event.deltaY
    : event.shiftKey
      ? event.deltaX
      : 0;
  switch (event.deltaMode) {
    case DOM_DELTA_LINE:
      return inputDelta * LINE_DELTA_PIXELS;
    case DOM_DELTA_PAGE:
      return inputDelta * viewportHeight;
    case DOM_DELTA_PIXEL:
    default:
      return inputDelta;
  }
}
