import { describe, expect, test } from "vitest";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import { HtmlKit, StarterKit } from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";
import { generateHTML, generateJSON } from "@lexion-rte/tools/server";

const roundTrip = (html: string, extensions: readonly LexionExtension[] = [HtmlKit]): string => {
  const editor = new LexionEditor({ extensions });
  try {
    fromHTML(editor, html);
    return toHTML(editor);
  } finally {
    editor.destroy();
  }
};

const dataImage = "data:image/png;base64,iVBORw0KGgo=";

describe("HtmlKit", () => {
  test("keeps image figures, dimensions and base64 images", () => {
    const html = roundTrip(
      `<figure class="image"><img src="a.png" width="200" height="100"><figcaption>Cap</figcaption></figure>` +
        `<p><img src="${dataImage}"></p>`
    );
    expect(html).toContain('<figure class="image">');
    expect(html).toContain('width="200"');
    expect(html).toContain("<figcaption>Cap</figcaption>");
    expect(html).toContain(dataImage);
  });

  test("keeps table styles, header rows, column widths and table figures", () => {
    const html = roundTrip(
      `<figure class="table"><table style="border-style: solid; border-color: red">` +
        `<colgroup><col style="width: 30%"><col style="width: 70%"></colgroup>` +
        `<thead><tr><th>H</th><th>H2</th></tr></thead>` +
        `<tbody><tr><td style="background-color: yellow">a</td><td>b</td></tr></tbody></table></figure>`
    );
    expect(html).toContain('<figure class="table">');
    expect(html).toContain("border-color: red");
    expect(html).toContain("<thead>");
    expect(html).toContain("width: 30%");
    expect(html).toContain("background-color: yellow");
  });

  test("keeps text styles, pt sizes, alignment, line height and list styles", () => {
    const html = roundTrip(
      `<p style="text-align: center; line-height: 1.5">` +
        `<span style="font-size: 12pt; color: red; background-color: yellow; font-family: Arial">x</span>` +
        `<sub>2</sub><mark>m</mark></p>` +
        `<ol style="list-style-type: lower-roman" start="3"><li><p>i</p></li></ol>`
    );
    expect(html).toContain("font-size: 12pt");
    expect(html).toContain("color: red");
    expect(html).toContain("background-color: yellow");
    expect(html).toContain("font-family: Arial");
    expect(html).toContain("text-align: center");
    expect(html).toContain("line-height: 1.5");
    expect(html).toContain("<sub>2</sub>");
    expect(html).toContain("<mark>m</mark>");
    expect(html).toContain("lower-roman");
    expect(html).toContain('start="3"');
  });

  test("does not add a trailing paragraph after a final table", () => {
    const html = roundTrip(`<table><tbody><tr><td><p>a</p></td></tr></tbody></table>`);
    expect(html.endsWith("<p></p>")).toBe(false);
  });

  test("the plain StarterKit drops what HtmlKit keeps", () => {
    const html = roundTrip(
      `<p><img src="${dataImage}"><span style="font-size: 12pt">x</span></p>`,
      [StarterKit]
    );
    expect(html).not.toContain(dataImage);
    expect(html).not.toContain("12pt");
  });

  test("configure merges over the defaults and false leaves a part out", () => {
    const kit = HtmlKit.configure({
      starterKit: { image: { allowBase64: false } },
      fontSize: false,
      tableKit: false
    });
    const html = roundTrip(
      `<figure class="image"><img src="a.png"><figcaption>c</figcaption></figure>` +
        `<p><img src="${dataImage}"><span style="font-size: 12pt; color: red">x</span></p>`,
      [kit]
    );
    // Other image defaults stay on.
    expect(html).toContain('<figure class="image">');
    expect(html).not.toContain(dataImage);
    expect(html).not.toContain("12pt");
    expect(html).toContain("color: red");

    const editor = new LexionEditor({ extensions: [kit] });
    expect(editor.schema.nodes["table"]).toBeUndefined();
    editor.destroy();
  });

  test("the server path gives the same HTML as the editor", () => {
    const source =
      `<figure class="image"><img src="a.png" width="10" height="20"><figcaption>c</figcaption></figure>` +
      `<p style="text-align: right"><span style="font-size: 9pt">s</span></p>` +
      `<table style="border-color: blue"><tbody><tr><td>a</td></tr></tbody></table>`;
    const server = generateHTML(generateJSON(source, [HtmlKit]), [HtmlKit]);
    expect(server).toContain('<figure class="image">');
    expect(server).toContain("font-size: 9pt");
    expect(server).toContain("border-color: blue");
    expect(roundTrip(source)).toContain("font-size: 9pt");
  });
});

describe("ordered list start", () => {
  test("a start that is not an integer becomes 1", () => {
    const html = roundTrip(`<ol start="abc"><li><p>x</p></li></ol>`, [StarterKit]);
    expect(html).not.toContain("NaN");
    expect(html).toContain("<ol>");
  });

  test("integer starts are kept, including 0 and negatives", () => {
    expect(roundTrip(`<ol start="0"><li><p>x</p></li></ol>`, [StarterKit])).toContain('start="0"');
    expect(roundTrip(`<ol start="-2"><li><p>x</p></li></ol>`, [StarterKit])).toContain(
      'start="-2"'
    );
    expect(roundTrip(`<ol start=" 7 "><li><p>x</p></li></ol>`, [StarterKit])).toContain(
      'start="7"'
    );
  });
});
