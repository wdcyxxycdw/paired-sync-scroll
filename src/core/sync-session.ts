import { applyAnchorCandidate, mapLogicalLine } from "./anchor-mapping";
import { pairKey, PairStore } from "./pair-store";
import type { CalibrationModifier, LineAnchor } from "./models";
import type { CalibrationUndo } from "./calibration-undo";

export interface ModifierEventLike {
  type?: string;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

export interface SyncPaneAdapter<Pane extends object> {
  findEligiblePair(): { first: Pane; second: Pane } | null;
  path(pane: Pane): string;
  isFocused(pane: Pane): boolean;
  topLogicalLine(pane: Pane): number;
  bodyLineCount(pane: Pane): number;
  scrollLogicalLineToTop(pane: Pane, line: number): void;
  clearProgrammaticScroll(pane: Pane): void;
  consumeProgrammaticScroll(pane: Pane): boolean;
  addScrollListener(pane: Pane, listener: () => void): () => void;
  addWheelListener(pane: Pane, listener: (event: WheelEvent) => void): () => void;
  flashLogicalLines(pane: Pane, lines: readonly number[]): void;
}

interface ActiveSession<Pane extends object> {
  first: Pane;
  second: Pane;
  pairKey: string;
  paused: boolean;
  stopListeners: Array<() => void>;
}

interface CalibrationState<Pane extends object> {
  pane: Pane;
  startLine: number;
}

export class SyncSessionCoordinator<Pane extends object> {
  private active: ActiveSession<Pane> | null = null;
  private calibrating: CalibrationState<Pane> | null = null;
  private modifierDown = false;
  private pausedPairKey: string | null = null;
  private activeOrderedPaths: [string, string] | null = null;

  constructor(
    private readonly adapter: SyncPaneAdapter<Pane>,
    private readonly pairStore: PairStore,
    private readonly undo: CalibrationUndo,
    private readonly getModifier: () => CalibrationModifier,
    private readonly persist: () => Promise<void>,
    private readonly notice: (message: string) => void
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
      this.active?.first === pair.first &&
      this.active.second === pair.second &&
      this.active.pairKey === currentPairKey &&
      this.activeOrderedPaths?.[0] === firstPath &&
      this.activeOrderedPaths[1] === secondPath
    ) {
      return;
    }

    this.stopActiveSession();
    const active: ActiveSession<Pane> = {
      first: pair.first,
      second: pair.second,
      pairKey: currentPairKey,
      paused: this.pausedPairKey === currentPairKey,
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
    this.alignFromFocusedPane();
  }

  hasActiveSession(): boolean {
    return this.active !== null;
  }

  isPaused(): boolean {
    return this.active?.paused ?? false;
  }

  togglePause(): boolean | null {
    if (!this.active) {
      return null;
    }
    this.active.paused = !this.active.paused;
    this.pausedPairKey = this.active.paused
      ? pairKey(this.adapter.path(this.active.first), this.adapter.path(this.active.second))
      : null;
    if (!this.active.paused) {
      this.alignFromFocusedPane();
    }
    return this.active.paused;
  }

  forgetPair(firstPath: string, secondPath: string): void {
    const forgottenKey = pairKey(firstPath, secondPath);
    if (this.pausedPairKey === forgottenKey) {
      this.pausedPairKey = null;
    }
    if (this.active?.pairKey === forgottenKey) {
      this.stopActiveSession();
    }
  }

  async undoLatestCalibration(): Promise<boolean> {
    if (!this.active) {
      return false;
    }
    const firstPath = this.adapter.path(this.active.first);
    const secondPath = this.adapter.path(this.active.second);
    const anchors = this.undo.take(pairKey(firstPath, secondPath));
    const record = this.pairStore.get(firstPath, secondPath);
    if (!anchors || !record) {
      return false;
    }
    this.pairStore.updateAnchors(record.files[0], record.files[1], anchors);
    await this.persist();
    this.alignFromFocusedPane();
    return true;
  }

  async onModifierKeyChange(event: ModifierEventLike): Promise<void> {
    if (!this.active || this.getModifier() === "disabled") {
      return;
    }

    const matches = this.matchesModifier(event);
    if (event.type === "keydown" && matches) {
      this.modifierDown = true;
      return;
    }

    if (event.type === "keyup" && this.modifierDown && !matches) {
      this.modifierDown = false;
      await this.finishCalibration();
    }
  }

  onWheel(pane: Pane, event: ModifierEventLike): void {
    if (!this.active || this.active.paused || !this.matchesModifier(event)) {
      return;
    }
    this.adapter.clearProgrammaticScroll(pane);
    this.calibrating ??= {
      pane,
      startLine: this.adapter.topLogicalLine(pane)
    };
  }

  destroy(): void {
    this.stopActiveSession();
    this.pausedPairKey = null;
  }

  syncFrom(source: Pane, ignoreProgrammatic = false): void {
    const active = this.active;
    if (
      !active ||
      active.paused ||
      this.calibrating?.pane === source ||
      (source !== active.first && source !== active.second) ||
      (!ignoreProgrammatic && this.adapter.consumeProgrammaticScroll(source))
    ) {
      return;
    }

    const target = source === active.first ? active.second : active.first;
    const record = this.pairStore.get(this.adapter.path(source), this.adapter.path(target));
    if (!record) {
      return;
    }

    const direction = record.files[0] === this.adapter.path(source) ? "a-to-b" : "b-to-a";
    const mapping = mapLogicalLine(
      record.anchors,
      direction,
      this.adapter.topLogicalLine(source),
      this.adapter.bodyLineCount(target)
    );
    this.adapter.scrollLogicalLineToTop(target, mapping.line);
  }

  private async finishCalibration(): Promise<void> {
    const active = this.active;
    const calibration = this.calibrating;
    this.calibrating = null;
    if (!active || active.paused || !calibration) {
      return;
    }

    const moved = calibration.pane;
    if (this.adapter.topLogicalLine(moved) === calibration.startLine) {
      return;
    }
    const other = moved === active.first ? active.second : active.first;
    this.adapter.consumeProgrammaticScroll(moved);
    this.adapter.consumeProgrammaticScroll(other);
    const movedPath = this.adapter.path(moved);
    const otherPath = this.adapter.path(other);
    const record = this.pairStore.get(movedPath, otherPath);
    if (!record) {
      return;
    }

    const movedIsA = record.files[0] === movedPath;
    const candidate: LineAnchor = movedIsA
      ? {
          aLine: this.adapter.topLogicalLine(moved),
          bLine: this.adapter.topLogicalLine(other)
        }
      : {
          aLine: this.adapter.topLogicalLine(other),
          bLine: this.adapter.topLogicalLine(moved)
        };
    const result = applyAnchorCandidate(record.anchors, candidate);
    if (!result.accepted) {
      const direction = movedIsA ? "a-to-b" : "b-to-a";
      const mapped = mapLogicalLine(
        record.anchors,
        direction,
        this.adapter.topLogicalLine(moved),
        this.adapter.bodyLineCount(other)
      );
      this.adapter.scrollLogicalLineToTop(other, mapped.line);
      this.adapter.flashLogicalLines(
        moved,
        result.conflicts.map((anchor) => movedIsA ? anchor.aLine : anchor.bLine)
      );
      this.adapter.flashLogicalLines(
        other,
        result.conflicts.map((anchor) => movedIsA ? anchor.bLine : anchor.aLine)
      );
      this.notice("Calibration was not saved because it conflicts with neighboring anchors.");
      return;
    }

    this.undo.save(pairKey(movedPath, otherPath), record.anchors);
    this.pairStore.updateAnchors(record.files[0], record.files[1], result.anchors);
    await this.persist();
  }

  private alignFromFocusedPane(): void {
    if (!this.active || this.active.paused) {
      return;
    }
    const source = this.adapter.isFocused(this.active.second)
      ? this.active.second
      : this.active.first;
    this.syncFrom(source, true);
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
    this.calibrating = null;
    this.modifierDown = false;
  }
}
