import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DOMParser as SchemaDOMParser, type Node as DocNode } from "prosemirror-model";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  HtmlKit,
  HtmlSupport,
  StarterKit,
  cleanPastedHTML,
  detectPasteSource,
  htmlKitPasteStyles,
  readClassStyles
} from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const fixture = (name: string): string =>
  readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/paste", name),
    "utf8"
  );

const desktop = fixture("desktop-spreadsheet.html");
const web = fixture("web-spreadsheet.html");

const clean = (html: string, options?: Parameters<typeof cleanPastedHTML>[2]) =>
  cleanPastedHTML(html, document, options);

/** Parses cleaned HTML into the schema of `extensions`. */
const parse = (html: string, extensions: LexionExtension[] = [HtmlKit]): DocNode => {
  const editor = new LexionEditor({ extensions });
  const container = document.createElement("div");
  container.innerHTML = html;
  const doc = SchemaDOMParser.fromSchema(editor.schema).parse(container);
  editor.destroy();
  return doc;
};

/** Each cell of the first table: text, mark names and cell attributes. */
const cells = (doc: DocNode) => {
  const result: { text: string; marks: string[]; attrs: Record<string, unknown> }[] = [];
  doc.descendants((node) => {
    if (node.type.spec["tableRole"] === "cell" || node.type.spec["tableRole"] === "header_cell") {
      const marks = new Set<string>();
      node.descendants((child) => {
        for (const mark of child.marks) {
          marks.add(
            mark.type.name === "textStyle"
              ? `textStyle:${String(mark.attrs["color"])}`
              : mark.type.name
          );
        }
      });
      result.push({ text: node.textContent, marks: [...marks].sort(), attrs: node.attrs });
      return false;
    }
    return true;
  });
  return result;
};

describe("detectPasteSource", () => {
  test("recognizes spreadsheets, word processors and the rest", () => {
    expect(detectPasteSource(desktop)).toBe("excel");
    expect(detectPasteSource(web)).toBe("googleSheets");
    expect(detectPasteSource('<p class="MsoNormal">x</p>')).toBe("word");
    expect(detectPasteSource('<b id="docs-internal-guid-1"><p>x</p></b>')).toBe("googleDocs");
    expect(detectPasteSource("<p>x</p>")).toBe("other");
  });
});

describe("readClassStyles", () => {
  test("collects class rules from <style> blocks, ignoring other selectors", () => {
    const rules = readClassStyles(desktop);
    expect(rules.get("xl65")).toContain("font-weight:700");
    expect(rules.get("xl67")).toContain("color:#C00000");
    expect(rules.has("td")).toBe(false);
    expect(readClassStyles("<style>p.note, .tip { color: red }</style>").get("tip")).toBe(
      "color: red"
    );
  });
});

describe("spreadsheet paste cleanup", () => {
  test("desktop spreadsheet: class formatting inlined, Office attributes and styles gone", () => {
    const html = clean(desktop);
    expect(html).not.toMatch(/x:num|x:fmla|class=|mso-|<style|<meta|<col[^>]*mso/i);
    expect(html).toMatch(/font-weight:\s*700/);
    expect(html).toMatch(/background:\s*#D9E1F2/);

    const result = cells(parse(html));
    expect(result.map((cell) => cell.text)).toEqual([
      "Region",
      "Revenue",
      "North",
      "1,234.50",
      "South",
      "987.00"
    ]);
    // Bold, and the class's font family as a text style.
    expect(result[0]?.marks).toEqual(["strong", "textStyle:null"]);
    expect(result[0]?.attrs["backgroundColor"]).toBe("#D9E1F2");
    expect(result[2]?.attrs["borderStyle"]).toBe("solid");
    expect(result[2]?.attrs["borderWidth"]).toBe("0.5pt");
    expect(result[2]?.attrs["borderColor"]).toBe("black");
    expect(result[3]?.marks).toContainEqual(
      expect.stringMatching(/^textStyle:(#C00000|rgb\(192, 0, 0\))$/i)
    );
    expect(result[3]?.attrs["textAlign"]).toBe("right");
  });

  test("web spreadsheet: wrapper, data attributes and zero width gone; formatting kept", () => {
    const html = clean(web);
    expect(html).not.toMatch(
      /google-sheets-html-origin|data-sheets|width:\s*0px|table-layout|overflow/i
    );

    const result = cells(parse(html));
    expect(result.map((cell) => cell.text)).toEqual(["Item", "Qty", "Pens", "12"]);
    expect(result[0]?.marks).toEqual(["strong"]);
    expect(result[0]?.attrs["backgroundColor"]).toBe("#d9ead3");
    expect(result[2]?.marks).toEqual(["em"]);
    expect(result[3]?.marks).toEqual([
      expect.stringMatching(/^textStyle:(#cc0000|rgb\(204, 0, 0\))$/)
    ]);
  });

  test("spreadsheet: false leaves spreadsheet markup to the other steps", () => {
    const html = clean(web, { spreadsheet: false });
    expect(html).toContain("data-sheets-value");
  });
});

describe("style allowlist and sanitize hook", () => {
  const styled =
    '<p style="color: red; position: absolute; font-weight: bold; background: url(x.png); margin-left: 40px">' +
    '<span style="font-size: 12pt; z-index: 9; text-decoration: underline">x</span></p>';

  test("styles keeps only allowed, safe declarations", () => {
    expect(clean(styled, { styles: htmlKitPasteStyles })).toBe(
      '<p style="color: red; font-weight: bold; margin-left: 40px">' +
        '<span style="font-size: 12pt; text-decoration: underline">x</span></p>'
    );
    expect(clean('<p style="position: fixed">x</p>', { styles: { color: true } })).toBe("<p>x</p>");
  });

  test("without styles the declarations are left to the schema", () => {
    expect(clean(styled)).toContain("position: absolute");
  });

  test("sanitize runs on the parsed content, after the built-in steps and before styles", () => {
    const sanitize = vi.fn((root: HTMLElement) => {
      for (const element of Array.from(root.querySelectorAll("[data-private]"))) {
        element.remove();
      }
      root.querySelector("p")?.setAttribute("style", "color: blue; position: fixed");
    });
    const html = clean('<!-- c --><p>keep</p><p data-private="1">secret</p>', {
      sanitize,
      styles: { color: true }
    });
    expect(html).toBe('<p style="color: blue">keep</p>');
    expect(sanitize).toHaveBeenCalledWith(expect.any(HTMLElement), {
      source: "other",
      html: '<!-- c --><p>keep</p><p data-private="1">secret</p>'
    });
    expect((sanitize.mock.calls[0]?.[0] as HTMLElement).innerHTML).not.toContain("<!--");
  });
});

describe("paste in the editor", () => {
  const controllers: LexionViewController[] = [];
  afterEach(() => {
    for (const controller of controllers.splice(0)) {
      controller.editor.destroy();
      controller.destroy();
    }
    document.body.innerHTML = "";
  });

  const mount = (extensions: LexionExtension[]): LexionEditor => {
    const doc: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };
    const editor = new LexionEditor({ doc, extensions });
    const element = document.createElement("div");
    document.body.appendChild(element);
    controllers.push(new LexionViewController({ element, editor }));
    return editor;
  };

  test("HtmlKit pastes a spreadsheet as a styled table", () => {
    const editor = mount([HtmlKit]);
    expect(editor.commands.insertContent(desktop, { asPaste: true })).toBe(true);
    const result = cells(editor.doc);
    expect(result).toHaveLength(6);
    expect(result[0]?.marks).toContain("strong");
    expect(result[0]?.attrs["backgroundColor"]).toBe("#D9E1F2");
  });

  // The middle paragraph is pasted whole (the first and last merge into the current one).
  const paragraphs = (style: string): string => `<p>a</p><p style="${style}">b</p><p>c</p>`;

  test("HtmlKit's allowlist limits what HtmlSupport keeps from paste", () => {
    const editor = mount([
      HtmlKit,
      HtmlSupport.configure({ allow: [{ name: /.*/, styles: true }] })
    ]);
    editor.commands.insertContent(paragraphs("color: red; letter-spacing: 2px"), { asPaste: true });
    expect(editor.getHTML()).not.toContain("letter-spacing");

    // Without the kit's allowlist, HtmlSupport keeps it.
    const plain = mount([
      StarterKit,
      HtmlSupport.configure({ allow: [{ name: /.*/, styles: true }] })
    ]);
    plain.commands.insertContent(paragraphs("letter-spacing: 2px"), { asPaste: true });
    expect(plain.getHTML()).toContain("letter-spacing: 2px");
  });
});
