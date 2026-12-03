import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import {
  BlockStyles,
  StarterKit,
  nextBlockIndent,
  type BlockStylesOptions
} from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";

const kit = (options: Partial<BlockStylesOptions> = {}): LexionExtension[] => [
  StarterKit.configure({ trailingNode: false }),
  BlockStyles.configure(options)
];

const editorAt = (html: string, text: string, extensions = kit()): LexionEditor => {
  const editor = new LexionEditor({ extensions });
  fromHTML(editor, html);
  let target = 1;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text?.includes(text)) {
      target = pos + node.text.indexOf(text);
    }
  });
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, target))
  );
  return editor;
};

describe("nextBlockIndent", () => {
  test("steps in the step's unit, down to none", () => {
    expect(nextBlockIndent(null, "40px", 1)).toBe("40px");
    expect(nextBlockIndent("40px", "40px", 1)).toBe("80px");
    expect(nextBlockIndent("80px", "40px", -1)).toBe("40px");
    expect(nextBlockIndent("40px", "40px", -1)).toBeNull();
    expect(nextBlockIndent("30px", "40px", -1)).toBeNull();
    expect(nextBlockIndent(null, "40px", -1)).toBeNull();
    expect(nextBlockIndent("0.5em", "1.5em", 1)).toBe("2em");
  });

  test("another unit becomes one step on indent and none on outdent", () => {
    expect(nextBlockIndent("2em", "40px", 1)).toBe("40px");
    expect(nextBlockIndent("2em", "40px", -1)).toBeNull();
  });

  test("an invalid step changes nothing", () => {
    expect(nextBlockIndent("10px", "0px", 1)).toBe("10px");
    expect(nextBlockIndent("10px", "big", 1)).toBe("10px");
  });
});

describe("indent / outdent", () => {
  test("move paragraphs and headings by 40px", () => {
    const editor = editorAt("<p>a</p>", "a");
    expect(editor.execute("indent")).toBe(true);
    expect(editor.execute("indent")).toBe(true);
    expect(toHTML(editor)).toBe(`<p style="margin-left: 80px;">a</p>`);
    expect(editor.execute("outdent")).toBe(true);
    expect(editor.execute("outdent")).toBe(true);
    expect(toHTML(editor)).toBe("<p>a</p>");
    expect(editor.execute("outdent")).toBe(false);
  });

  test("every selected block moves", () => {
    const editor = editorAt(`<p>a</p><h2 style="margin-left: 40px">b</h2>`, "a");
    editor.dispatchTransaction(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, 1, editor.state.doc.content.size - 1)
      )
    );
    expect(editor.execute("indent")).toBe(true);
    expect(toHTML(editor)).toBe(
      `<p style="margin-left: 40px;">a</p><h2 style="margin-left: 80px;">b</h2>`
    );
  });

  test("the step is configurable", () => {
    const editor = editorAt("<p>a</p>", "a", kit({ indentStep: "1.5em" }));
    expect(editor.execute("indent")).toBe(true);
    expect(toHTML(editor)).toBe(`<p style="margin-left: 1.5em;">a</p>`);
  });

  test("nest and un-nest list items instead", () => {
    const editor = editorAt("<ul><li><p>a</p></li><li><p>b</p></li></ul>", "b");
    expect(editor.execute("indent")).toBe(true);
    expect(toHTML(editor)).toBe("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>");
    expect(editor.execute("outdent")).toBe(true);
    expect(toHTML(editor)).toBe("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
  });

  test("the first item cannot be nested, and gets no margin either", () => {
    const editor = editorAt("<ul><li><p>a</p></li></ul>", "a");
    expect(editor.execute("indent")).toBe(false);
    expect(toHTML(editor)).toBe("<ul><li><p>a</p></li></ul>");
  });

  test("outdent of a top-level item lifts it out of the list", () => {
    const editor = editorAt("<ul><li><p>a</p></li></ul>", "a");
    expect(editor.execute("outdent")).toBe(true);
    expect(toHTML(editor)).toBe("<p>a</p>");
  });

  test("blocks in a code block use the closest allowed ancestor", () => {
    const editor = editorAt("<blockquote><pre><code>x</code></pre></blockquote>", "x");
    expect(editor.execute("indent")).toBe(true);
    expect(toHTML(editor)).toContain(`<blockquote style="margin-left: 40px;">`);
  });

  test("with indent turned off only lists move", () => {
    const editor = editorAt("<p>a</p>", "a", kit({ indent: false }));
    expect(editor.execute("indent")).toBe(false);
  });

  test("can() reports without changing anything", () => {
    const editor = editorAt("<p>a</p>", "a");
    expect(editor.can().outdent()).toBe(false);
    expect(editor.can().indent()).toBe(true);
    expect(toHTML(editor)).toBe("<p>a</p>");
  });
});
