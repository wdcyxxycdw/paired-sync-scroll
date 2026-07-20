export interface Rectangle {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface PaneLayoutInfo {
  path: string | null;
  livePreview: boolean;
  visible?: boolean;
  rect: Rectangle;
}

export function selectEligiblePanePair<Pane>(
  panes: readonly Pane[],
  getInfo: (pane: Pane) => PaneLayoutInfo
): { first: Pane; second: Pane } | null {
  const visiblePanes = panes.filter((pane) => getInfo(pane).visible !== false);
  if (visiblePanes.length !== 2) {
    return null;
  }

  const firstPane = visiblePanes[0];
  const secondPane = visiblePanes[1];
  if (!firstPane || !secondPane) {
    return null;
  }

  const firstInfo = getInfo(firstPane);
  const secondInfo = getInfo(secondPane);
  if (
    !firstInfo.path ||
    !secondInfo.path ||
    firstInfo.visible === false ||
    secondInfo.visible === false ||
    !firstInfo.livePreview ||
    !secondInfo.livePreview ||
    !areHorizontallyAdjacent(firstInfo.rect, secondInfo.rect)
  ) {
    return null;
  }

  return firstInfo.rect.left <= secondInfo.rect.left
    ? { first: firstPane, second: secondPane }
    : { first: secondPane, second: firstPane };
}

export function areHorizontallyAdjacent(first: Rectangle, second: Rectangle): boolean {
  const verticalOverlap = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
  const horizontallySeparated = first.right <= second.left || second.right <= first.left;
  return verticalOverlap > 0 && horizontallySeparated;
}
