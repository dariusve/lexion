import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument, type JSONValue } from "@lexion-rte/core";
import { starterKitCommandNames as cmd, starterKitExtension } from "@lexion-rte/starter-kit";

const block = (type: string, text: string, attrs?: Record<string, JSONValue>): JSONValue => ({
  type,
  ...(attrs ? { attrs } : {}),
  content: [{ type: "text", text }]
});

const createEditor = (...blocks: JSONValue[]): LexionEditor =>
  new LexionEditor({
    doc: { type: "doc", content: blocks } as JSONDocument,
    extensions: [starterKitExtension]
  });

const select = (editor: LexionEditor, from: number, to = from): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))
  );
};

/** `[type, level]` for each top-level block, ignoring the trailing paragraph. */
const blocks = (editor: LexionEditor): (string | number)[][] => {
  const result: (string | number)[][] = [];
  editor.doc.forEach((node) => {
    if (node.textContent.length > 0) {
      result.push(
        node.type.name === "heading"
          ? [node.type.name, node.attrs["level"] as number]
          : [node.type.name]
      );
    }
  });
  return result;
};

describe("toggleHeading", () => {
  test("paragraph → H2", () => {
    const editor = createEditor(block("paragraph", "one"));
    select(editor, 2);
    expect(editor.execute(cmd.toggleHeading, 2)).toBe(true);
    expect(blocks(editor)).toEqual([["heading", 2]]);
    editor.destroy();
  });

  test("H2 → paragraph", () => {
    const editor = createEditor(block("heading", "one", { level: 2 }));
    select(editor, 2);
    expect(editor.execute(cmd.toggleHeading, 2)).toBe(true);
    expect(blocks(editor)).toEqual([["paragraph"]]);
    editor.destroy();
  });

  test("H1 → H2", () => {
    const editor = createEditor(block("heading", "one", { level: 1 }));
    select(editor, 2);
    expect(editor.execute(cmd.toggleHeading, 2)).toBe(true);
    expect(blocks(editor)).toEqual([["heading", 2]]);
    editor.destroy();
  });

  test("a mixed selection becomes the heading; an all-H2 selection becomes paragraphs", () => {
    const editor = createEditor(block("heading", "one", { level: 2 }), block("paragraph", "two"));
    // From inside "one" (pos 1..4) to inside "two" (pos 6..9).
    select(editor, 2, 8);

    expect(editor.execute(cmd.toggleHeading, 2)).toBe(true);
    expect(blocks(editor)).toEqual([
      ["heading", 2],
      ["heading", 2]
    ]);

    expect(editor.execute(cmd.toggleHeading, 2)).toBe(true);
    expect(blocks(editor)).toEqual([["paragraph"], ["paragraph"]]);
    editor.destroy();
  });
});

describe("toggleCodeBlock", () => {
  test("toggles a code block back to a paragraph", () => {
    const editor = createEditor(block("paragraph", "one"));
    select(editor, 2);
    expect(editor.execute(cmd.toggleCodeBlock)).toBe(true);
    expect(blocks(editor)).toEqual([["code_block"]]);
    expect(editor.execute(cmd.toggleCodeBlock)).toBe(true);
    expect(blocks(editor)).toEqual([["paragraph"]]);
    editor.destroy();
  });

  test("a selection starting in a code block and ending in a paragraph becomes code", () => {
    const editor = createEditor(block("code_block", "one"), block("paragraph", "two"));
    select(editor, 2, 8);
    expect(editor.execute(cmd.toggleCodeBlock)).toBe(true);
    expect(blocks(editor)).toEqual([["code_block"], ["code_block"]]);
    editor.destroy();
  });
});

describe("unsetLink", () => {
  const linkedDoc = (): LexionEditor =>
    createEditor({
      type: "paragraph",
      content: [
        { type: "text", text: "go " },
        {
          type: "text",
          text: "to the site",
          marks: [{ type: "link", attrs: { href: "https://example.com", title: null } }]
        },
        { type: "text", text: " now" }
      ]
    });

  const linkedText = (editor: LexionEditor): string => {
    let text = "";
    editor.doc.descendants((node) => {
      if (node.isText && node.marks.some((mark) => mark.type.name === "link")) {
        text += node.text ?? "";
      }
    });
    return text;
  };

  test("with the cursor inside a link removes the whole link", () => {
    const editor = linkedDoc();
    // "go " is 1..4, the link spans 4..15; put the cursor in the middle.
    select(editor, 8);
    expect(editor.execute(cmd.unsetLink)).toBe(true);
    expect(linkedText(editor)).toBe("");
    expect(editor.doc.textContent).toBe("go to the site now");
    editor.destroy();
  });

  test("with the cursor at either edge of a link removes it", () => {
    for (const position of [4, 15]) {
      const editor = linkedDoc();
      select(editor, position);
      expect(editor.execute(cmd.unsetLink)).toBe(true);
      expect(linkedText(editor)).toBe("");
      editor.destroy();
    }
  });

  test("with the cursor in plain text returns false and does not dispatch", () => {
    const editor = linkedDoc();
    select(editor, 2);
    const before = editor.state;
    expect(editor.execute(cmd.unsetLink)).toBe(false);
    expect(editor.state).toBe(before);
    editor.destroy();
  });

  test("a non-empty selection without a link returns false", () => {
    const editor = linkedDoc();
    select(editor, 16, 19);
    const before = editor.state;
    expect(editor.execute(cmd.unsetLink)).toBe(false);
    expect(editor.state).toBe(before);
    editor.destroy();
  });

  test("a selection across part of a link removes it from the selection", () => {
    const editor = linkedDoc();
    select(editor, 2, 8);
    expect(editor.execute(cmd.unsetLink)).toBe(true);
    expect(linkedText(editor)).toBe("he site");
    editor.destroy();
  });
});
