import { describe, expect, test, vi } from "vitest";
import { Schema } from "prosemirror-model";

import { LexionEditor } from "@lexion-rte/core";
import { Image, StarterKit, Subscript, Superscript, TableKit } from "@lexion-rte/starter-kit";
import { fromHTML, type ContentLossReport } from "@lexion-rte/tools";
import { checkHTML, generateJSON, parseHTML, setHTML } from "@lexion-rte/tools/server";

const dataImage = "data:image/png;base64,iVBORw0KGgo=";

/** A schema whose paragraphs drop `<aside>` with its text (`ignore: true`). */
const ignoringSchema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "text*",
      parseDOM: [{ tag: "p" }, { tag: "aside", ignore: true }],
      toDOM: () => ["p", 0]
    },
    text: {}
  }
});

describe("checkHTML", () => {
  test("reports nothing when the schema keeps everything", () => {
    const report = checkHTML(
      `<h1>Title</h1><p><b>bold</b> <i>it</i> <a href="https://x.test">link</a></p>` +
        `<ul><li>one</li></ul><div><p>wrapped</p></div>` +
        `<script>alert(1)</script><style>p { color: red }</style>`,
      [StarterKit]
    );
    expect(report.lost).toBe(false);
    for (const category of [
      report.text,
      report.images,
      report.tables,
      report.styles,
      report.elements
    ]) {
      expect(category).toEqual({ count: 0, example: null });
    }
  });

  test("reports lost text with the first missing words", () => {
    const report = checkHTML(
      `<p>Keep this.</p><aside>Dropped note here</aside><p>And this.</p>`,
      ignoringSchema
    );
    expect(report.lost).toBe(true);
    expect(report.text.count).toBe("Droppednotehere".length);
    expect(report.text.example).toBe("Dropped note here");
  });

  test("reports images that did not become image nodes", () => {
    const report = checkHTML(`<p><img src="a.png"><img src="${dataImage}"><img src=""></p>`, [
      StarterKit
    ]);
    // Base64 is off by default: the data URL is dropped; the empty src is not counted.
    expect(report.images.count).toBe(1);
    expect(report.images.example).toBe(dataImage);

    const allowed = checkHTML(`<p><img src="${dataImage}"></p>`, [
      StarterKit.configure({ image: { allowBase64: true } })
    ]);
    expect(allowed.images.count).toBe(0);
  });

  test("reports tables without a table node, with their text as the example", () => {
    const html = `<table><tbody><tr><td>Liver</td><td>Normal</td></tr></tbody></table>`;
    const report = checkHTML(html, [StarterKit]);
    expect(report.tables).toEqual({ count: 1, example: "Liver Normal" });
    // The text itself is kept, as paragraphs.
    expect(report.text.count).toBe(0);

    expect(checkHTML(html, [StarterKit, TableKit]).tables.count).toBe(0);
  });

  test("reports style declarations whose property is nowhere in the result", () => {
    const report = checkHTML(
      `<p style="text-align: center; mso-line-height-rule: exactly; -webkit-hyphens: auto">a</p>` +
        `<p><span style="font-size: 12pt">b</span></p>`,
      [StarterKit]
    );
    // Office and vendor properties are ignored.
    expect(report.styles.count).toBe(2);
    expect(report.styles.example).toBe("text-align: center");
  });

  test("counts a shorthand and its longhands as one property", () => {
    const report = checkHTML(
      `<table style="border: 1px solid red"><tbody><tr><td style="border-color: blue">a</td></tr></tbody></table>`,
      [StarterKit, TableKit.configure({ styles: true })]
    );
    expect(report.styles.count).toBe(0);
  });

  test("reports elements whose tag is nowhere in the result, ignoring wrappers and equivalents", () => {
    const report = checkHTML(
      `<figure class="image"><img src="a.png"><figcaption>Cap</figcaption></figure>` +
        `<p>H<sub>2</sub>O <b>b</b> <strike>s</strike></p><div><span><font>w</font></span></div>`,
      [StarterKit]
    );
    expect(report.elements.count).toBe(3);
    expect(report.elements.example).toBe("<figure>");

    const kept = checkHTML(`<p>H<sub>2</sub>O <b>b</b> <strike>s</strike></p>`, [
      StarterKit,
      Subscript,
      Superscript
    ]);
    expect(kept.elements.count).toBe(0);
  });

  test("shortens long examples", () => {
    const src = `data:image/png;base64,${"A".repeat(200)}`;
    const report = checkHTML(`<p><img src="${src}"></p>`, [StarterKit]);
    expect(report.images.example?.length).toBe(60);
    expect(report.images.example?.endsWith("…")).toBe(true);
  });
});

describe("onContentLoss", () => {
  const lossyHTML = `<p style="text-align: right">x</p><table><tbody><tr><td>t</td></tr></tbody></table>`;

  test("fromHTML calls it after setting the document, only when content was lost", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const reports: ContentLossReport[] = [];
    fromHTML(editor, lossyHTML, {
      onContentLoss: (report) => {
        // The document is already set.
        expect(editor.doc.textContent).toBe("xt");
        reports.push(report);
      }
    });
    expect(reports).toHaveLength(1);
    expect(reports[0]?.tables.count).toBe(1);
    expect(reports[0]?.styles.count).toBe(1);

    const onContentLoss = vi.fn();
    fromHTML(editor, "<p>fine</p>", { onContentLoss });
    expect(onContentLoss).not.toHaveBeenCalled();
    editor.destroy();
  });

  test("the server functions take it too", () => {
    const seen: string[] = [];
    const onContentLoss = (report: ContentLossReport) => {
      seen.push(report.tables.example ?? "");
    };
    generateJSON(lossyHTML, [StarterKit], { onContentLoss });
    parseHTML(new LexionEditor({ extensions: [StarterKit] }).schema, lossyHTML, {
      onContentLoss
    });
    const editor = new LexionEditor({ extensions: [StarterKit] });
    setHTML(editor, lossyHTML, { onContentLoss });
    expect(seen).toEqual(["t", "t", "t"]);
    editor.destroy();
  });

  test("Image without figures loses the figure and its caption element, not the caption text", () => {
    const report = checkHTML(
      `<figure class="image"><img src="a.png"><figcaption>Caption</figcaption></figure>`,
      [StarterKit.configure({ image: false }), Image]
    );
    expect(report.text.count).toBe(0);
    expect(report.elements.example).toBe("<figure>");
  });
});
