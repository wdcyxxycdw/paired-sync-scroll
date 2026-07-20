export function getBodyStartEditorLine(text: string): number {
  const lines = splitLines(text);
  if (lines[0] !== "---") {
    return 0;
  }

  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index] === "---" || lines[index] === "...") {
      return index + 1;
    }
  }

  return 0;
}

export function getBodyLineCount(text: string): number {
  const lines = splitLines(text);
  const bodyStart = getBodyStartEditorLine(text);
  return Math.max(0, lines.length - bodyStart);
}

export function editorLineToLogicalLine(text: string, editorLine: number): number | null {
  const bodyStart = getBodyStartEditorLine(text);
  const bodyCount = getBodyLineCount(text);
  if (editorLine < bodyStart || editorLine >= bodyStart + bodyCount) {
    return null;
  }
  return editorLine - bodyStart + 1;
}

export function logicalLineToEditorLine(text: string, logicalLine: number): number | null {
  const bodyStart = getBodyStartEditorLine(text);
  const bodyCount = getBodyLineCount(text);
  if (bodyCount === 0) {
    return null;
  }

  const clamped = Math.max(1, Math.min(bodyCount, Math.floor(logicalLine)));
  return bodyStart + clamped - 1;
}

function splitLines(text: string): string[] {
  if (text.length === 0) {
    return [""];
  }
  return text.split(/\r?\n/);
}
