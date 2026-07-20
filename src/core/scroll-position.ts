export function calculateTopAlignmentPixels(
  currentDocumentTopHeight: number,
  targetBlockTop: number,
  scaleY: number
): number {
  const pixels = Math.ceil((targetBlockTop - currentDocumentTopHeight) * scaleY);
  return pixels === 0 ? 0 : pixels;
}
