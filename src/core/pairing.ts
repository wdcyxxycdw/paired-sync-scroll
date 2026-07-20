import type { LineAnchor } from "./models";

export interface InitialPairOrientation {
  firstPath: string;
  secondPath: string;
  anchor: LineAnchor;
}

export function orientInitialPair(
  leftPath: string,
  leftLine: number,
  rightPath: string,
  rightLine: number
): InitialPairOrientation {
  if (rightLine >= leftLine) {
    return {
      firstPath: leftPath,
      secondPath: rightPath,
      anchor: { aLine: leftLine, bLine: rightLine }
    };
  }
  return {
    firstPath: rightPath,
    secondPath: leftPath,
    anchor: { aLine: rightLine, bLine: leftLine }
  };
}
