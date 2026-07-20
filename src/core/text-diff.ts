import type { BodyLineEdit } from "./anchor-mapping";
import { getBodyStartEditorLine } from "./body-lines";

export function calculateBodyLineEdit(before: string, after: string): BodyLineEdit | null {
  const beforeBody = bodyLines(before);
  const afterBody = bodyLines(after);
  let prefix = 0;
  while (
    prefix < beforeBody.length &&
    prefix < afterBody.length &&
    beforeBody[prefix] === afterBody[prefix]
  ) {
    prefix += 1;
  }

  if (prefix === beforeBody.length && prefix === afterBody.length) {
    return null;
  }

  let beforeSuffix = beforeBody.length - 1;
  let afterSuffix = afterBody.length - 1;
  while (
    beforeSuffix >= prefix &&
    afterSuffix >= prefix &&
    beforeBody[beforeSuffix] === afterBody[afterSuffix]
  ) {
    beforeSuffix -= 1;
    afterSuffix -= 1;
  }

  return {
    fromLine: prefix + 1,
    removedLineCount: Math.max(0, beforeSuffix - prefix + 1),
    insertedLineCount: Math.max(0, afterSuffix - prefix + 1)
  };
}

function bodyLines(text: string): string[] {
  const lines = text.length === 0 ? [""] : text.split(/\r?\n/);
  return lines.slice(getBodyStartEditorLine(text));
}
