import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitCommandNames as cmd, starterKitExtension } from "@lexion-rte/starter-kit";

// "go " is 1..4, the link "to the site" spans 4..15, " now" 15..19.
const linkedDoc = (): LexionEditor =>
  new LexionEditor({
    doc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "go " },
            {
              type: "text",
              text: "to the site",
              marks: [{ type: "link", attrs: { href: "https://example.com", title: "Site" } }]
            },
            { type: "text", text: " now" }
          ]
        }
      ]
    } as JSONDocument,
    extensions: [starterKitExtension]
  });

const select = (editor: LexionEditor, from: number, to = from): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))
  );
};

const links = (editor: LexionEditor): { text: string; href: unknown }[] => {
  const found: { text: string; href: unknown }[] = [];
  editor.state.doc.descendants((node) => {
    const link = node.marks.find((mark) => mark.type.name === "link");
    if (node.isText && link) {
      found.push({ text: node.text ?? "", href: link.attrs["href"] });
    }
  });
  return found;
};

describe("setLink", () => {
  test("with the cursor inside a link changes the whole link", () => {
    const editor = linkedDoc();
    select(editor, 8);
    expect(editor.execute(cmd.setLink, { href: "https://other.test" })).toBe(true);
    expect(links(editor)).toEqual([{ text: "to the site", href: "https://other.test" }]);
    expect(editor.doc.textContent).toBe("go to the site now");
    editor.destroy();
  });

  test("with the cursor in plain text returns false", () => {
    const editor = linkedDoc();
    select(editor, 2);
    expect(editor.can(cmd.setLink, { href: "https://other.test" })).toBe(false);
    editor.destroy();
  });

  test("still links a selection and refuses unsafe hrefs", () => {
    const editor = linkedDoc();
    select(editor, 16, 19);
    expect(editor.execute(cmd.setLink, { href: "javascript:alert(1)" })).toBe(false);
    expect(editor.execute(cmd.setLink, { href: "https://now.test" })).toBe(true);
    expect(links(editor)).toContainEqual({ text: "now", href: "https://now.test" });
    editor.destroy();
  });
});

describe("insertLink", () => {
  test("inserts linked text at the cursor", () => {
    const editor = linkedDoc();
    select(editor, 19);
    expect(editor.execute(cmd.insertLink, { href: "https://a.test", text: " here" })).toBe(true);
    expect(editor.doc.textContent).toBe("go to the site now here");
    expect(links(editor)).toContainEqual({ text: " here", href: "https://a.test" });
    // Typing after the inserted link does not extend it.
    editor.dispatchTransaction(editor.state.tr.insertText("!"));
    expect(links(editor)).toContainEqual({ text: " here", href: "https://a.test" });
    editor.destroy();
  });

  test("uses the href as text when none is given", () => {
    const editor = linkedDoc();
    select(editor, 1);
    expect(editor.execute(cmd.insertLink, { href: "https://a.test" })).toBe(true);
    expect(editor.doc.textContent.startsWith("https://a.testgo")).toBe(true);
    editor.destroy();
  });

  test("replaces a selection, and inside a link replaces that link's text", () => {
    const editor = linkedDoc();
    select(editor, 1, 3);
    expect(editor.execute(cmd.insertLink, { href: "https://a.test", text: "GO" })).toBe(true);
    expect(editor.doc.textContent).toBe("GO to the site now");

    select(editor, 8);
    expect(editor.execute(cmd.insertLink, { href: "https://b.test", text: "X" })).toBe(true);
    expect(links(editor)).toContainEqual({ text: "X", href: "https://b.test" });
    editor.destroy();
  });

  test("refuses unsafe hrefs and code blocks", () => {
    const editor = linkedDoc();
    select(editor, 1);
    expect(editor.can(cmd.insertLink, { href: "javascript:alert(1)", text: "x" })).toBe(false);
    const code = new LexionEditor({
      doc: {
        type: "doc",
        content: [{ type: "code_block", content: [{ type: "text", text: "x" }] }]
      } as JSONDocument,
      extensions: [starterKitExtension]
    });
    select(code, 1);
    expect(code.can(cmd.insertLink, { href: "https://a.test" })).toBe(false);
    code.destroy();
    editor.destroy();
  });
});
