import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import {
  isSafeLinkHref,
  starterKitCommandNames as cmd,
  starterKitExtension
} from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";

import { createDoc } from "../helpers/documents.js";

const createEditor = (): LexionEditor => {
  const editor = new LexionEditor({
    doc: createDoc("hello world"),
    extensions: [starterKitExtension]
  });
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 6))
  );
  return editor;
};

const linkHrefs = (editor: LexionEditor): unknown[] => {
  const hrefs: unknown[] = [];
  editor.doc.descendants((node) => {
    node.marks.forEach((mark) => {
      if (mark.type.name === "link") {
        hrefs.push(mark.attrs["href"]);
      }
    });
  });
  return hrefs;
};

const unsafeHrefs = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  " javascript:alert(1)",
  "\u0001javascript:alert(1)",
  "java\tscript:alert(1)",
  "vbscript:msgbox(1)",
  "data:text/html,<script>alert(1)</script>"
];

describe("isSafeLinkHref", () => {
  test.each(unsafeHrefs)("rejects %j", (href) => {
    expect(isSafeLinkHref(href)).toBe(false);
  });

  test.each([
    "https://example.com",
    "HTTP://example.com",
    "  https://example.com  ",
    "mailto:someone@example.com",
    "tel:+123456",
    "/relative/path",
    "relative/path?x=a:b",
    "../up",
    "//example.com/protocol-relative",
    "#section",
    "?query=1"
  ])("accepts %j", (href) => {
    expect(isSafeLinkHref(href)).toBe(true);
  });

  test("rejects empty values and honors a custom allowlist", () => {
    expect(isSafeLinkHref("")).toBe(false);
    expect(isSafeLinkHref("   ")).toBe(false);
    expect(isSafeLinkHref("ftp://example.com")).toBe(false);
    expect(isSafeLinkHref("ftp://example.com", ["ftp:", "https"])).toBe(true);
    expect(isSafeLinkHref("https://example.com", ["ftp"])).toBe(false);
  });
});

describe("link mark safety", () => {
  test.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>"
  ])("setLink rejects %j without dispatching", (href) => {
    const editor = createEditor();
    const before = editor.state;

    expect(editor.execute(cmd.setLink, { href })).toBe(false);
    expect(editor.state).toBe(before);
    expect(linkHrefs(editor)).toEqual([]);
    editor.destroy();
  });

  test.each(["https://example.com", "mailto:someone@example.com", "/docs/page", "#top"])(
    "setLink accepts %j",
    (href) => {
      const editor = createEditor();
      expect(editor.execute(cmd.setLink, { href })).toBe(true);
      expect(linkHrefs(editor)).toEqual([href]);
      editor.destroy();
    }
  );

  test("fromHTML drops unsafe links but keeps their text", () => {
    const editor = new LexionEditor({ extensions: [starterKitExtension] });

    fromHTML(editor, '<p><a href="javascript:x">t</a></p>');

    expect(editor.doc.textContent).toBe("t");
    expect(linkHrefs(editor)).toEqual([]);
    expect(toHTML(editor)).not.toContain("javascript:");
    editor.destroy();
  });

  test("fromHTML keeps safe links", () => {
    const editor = new LexionEditor({ extensions: [starterKitExtension] });

    fromHTML(
      editor,
      '<p><a href="https://example.com" title="Ex">a</a> <a href="mailto:x@example.com">b</a> <a href="/rel">c</a></p>'
    );

    expect(linkHrefs(editor)).toEqual(["https://example.com", "mailto:x@example.com", "/rel"]);
    const html = toHTML(editor);
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('title="Ex"');
    editor.destroy();
  });

  test("toHTML never writes an unsafe href, even from a JSON document", () => {
    const doc: JSONDocument = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "click",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)", title: null } }]
            }
          ]
        }
      ]
    };
    const editor = new LexionEditor({ doc, extensions: [starterKitExtension] });

    const html = toHTML(editor);
    expect(html).toContain(">click</a>");
    expect(html).not.toContain("href");
    expect(html).not.toContain("javascript:");
    editor.destroy();
  });
});
