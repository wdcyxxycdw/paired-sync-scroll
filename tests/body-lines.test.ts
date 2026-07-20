import { describe, expect, it } from "vitest";

import {
  editorLineToLogicalLine,
  getBodyLineCount,
  getBodyStartEditorLine,
  logicalLineToEditorLine
} from "../src/core/body-lines";

describe("logical body lines", () => {
  it("starts at the first line after frontmatter", () => {
    const text = "---\ntitle: Example\ntags:\n  - test\n---\nfirst\n\nthird";

    expect(getBodyStartEditorLine(text)).toBe(5);
    expect(editorLineToLogicalLine(text, 4)).toBeNull();
    expect(editorLineToLogicalLine(text, 5)).toBe(1);
    expect(editorLineToLogicalLine(text, 6)).toBe(2);
    expect(logicalLineToEditorLine(text, 3)).toBe(7);
    expect(getBodyLineCount(text)).toBe(3);
  });

  it("treats a document without frontmatter as body from editor line zero", () => {
    const text = "first\n\nthird";

    expect(getBodyStartEditorLine(text)).toBe(0);
    expect(editorLineToLogicalLine(text, 0)).toBe(1);
    expect(editorLineToLogicalLine(text, 1)).toBe(2);
    expect(getBodyLineCount(text)).toBe(3);
  });

  it("does not treat an unclosed delimiter as frontmatter", () => {
    const text = "---\nnot closed\nbody";

    expect(getBodyStartEditorLine(text)).toBe(0);
    expect(editorLineToLogicalLine(text, 0)).toBe(1);
  });

  it("clamps logical line lookup and reports no line for a frontmatter-only note", () => {
    expect(logicalLineToEditorLine("one\ntwo", 99)).toBe(1);
    expect(logicalLineToEditorLine("---\na: b\n---", 1)).toBeNull();
    expect(getBodyLineCount("---\na: b\n---")).toBe(0);
  });
});
