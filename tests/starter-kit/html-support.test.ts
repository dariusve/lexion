import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, composeSchema, type LexionExtension } from "@lexion-rte/core";
import {
  BlockStyles,
  Color,
  HtmlSupport,
  ListStyles,
  StarterKit,
  TextAlign,
  TextStyle,
  type HtmlSupportOptions
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, toHTML } from "@lexion-rte/tools";
import { generateJSON } from "@lexion-rte/tools/server";

const allowAll = [{ name: /.*/, attributes: true, classes: true, styles: true }] as const;

const kit = (options: Partial<HtmlSupportOptions> = {}): LexionExtension[] => [
  StarterKit.configure({ trailingNode: false }),
  TextStyle,
  Color,
  HtmlSupport.configure({ allow: allowAll, ...options })
];

const roundTrip = (html: string, extensions = kit()): string =>
  generateHTML(generateJSON(html, extensions), extensions);

interface Tree {
  readonly type: string;
  readonly attrs?: Record<string, unknown>;
  readonly marks?: readonly { type: string; attrs?: Record<string, unknown> }[];
  readonly content?: readonly Tree[];
}
const parse = (html: string, extensions = kit()): Tree =>
  generateJSON(html, extensions) as unknown as Tree;

describe("HtmlSupport rules", () => {
  test("keeps nothing until allowed", () => {
    expect(roundTrip(`<p class="a" data-x="1" style="color:red">x</p>`, kit({ allow: [] }))).toBe(
      "<p>x</p>"
    );
  });

  test("keeps allowed attributes, classes and styles, in JSON too", () => {
    const html = `<p class="findings lead" data-section="findings" style="text-indent: 2em">x</p>`;
    expect(roundTrip(html)).toBe(
      `<p data-section="findings" class="findings lead" style="text-indent: 2em">x</p>`
    );
    expect(parse(html).content?.[0]?.attrs?.["htmlAttributes"]).toEqual({
      attributes: { "data-section": "findings" },
      classes: ["findings", "lead"],
      styles: { "text-indent": "2em" }
    });
  });

  test("rules match by element name and pattern", () => {
    const extensions = kit({
      allow: [
        { name: "p", classes: ["keep", /^ok-/] },
        { name: /^h[1-6]$/, attributes: [/^data-/] }
      ]
    });
    expect(roundTrip(`<p class="keep ok-1 drop" data-x="1">a</p>`, extensions)).toBe(
      `<p class="keep ok-1">a</p>`
    );
    expect(roundTrip(`<h2 class="keep" data-x="1">b</h2>`, extensions)).toBe(
      `<h2 data-x="1">b</h2>`
    );
  });

  test("disallow wins over allow", () => {
    const extensions = kit({
      disallow: [{ classes: [/^internal-/] }, { name: "p", attributes: ["data-secret"] }]
    });
    expect(
      roundTrip(`<p class="internal-x public" data-secret="1" data-ok="2">x</p>`, extensions)
    ).toBe(`<p data-ok="2" class="public">x</p>`);
  });

  test("event handlers and URL attributes are always dropped", () => {
    const html = `<p onclick="alert(1)" onmouseover="x" href="javascript:x" src="x" srcdoc="x" formaction="x" background="x" xlink:href="x" contenteditable="true" title="ok">x</p>`;
    expect(roundTrip(html)).toBe(`<p title="ok">x</p>`);
  });

  test("styles must be safe and on the allowlist", () => {
    expect(
      roundTrip(
        `<p style="background-image:url(x); width: expression(1); position: fixed; display: flex; color: var(--x); margin-left: 10px; border: 1px solid red">x</p>`
      )
    ).toBe(`<p style="margin-left: 10px; border: 1px solid red">x</p>`);
    const extensions = kit({ styleAllowlist: { position: ["static"] } });
    expect(roundTrip(`<p style="position: static">x</p>`, extensions)).toBe(
      `<p style="position: static">x</p>`
    );
  });

  test("bad names and long values are dropped", () => {
    const long = "x".repeat(1001);
    expect(roundTrip(`<p class="1bad ok" data-long="${long}">x</p>`)).toBe(`<p class="ok">x</p>`);
  });

  test("stored values are checked again when written", () => {
    const extensions = kit({ disallow: [{ attributes: ["data-no"] }] });
    expect(
      generateHTML(
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              attrs: {
                htmlAttributes: {
                  attributes: { onclick: "x", "data-no": "1", "data-yes": "2", "bad name": "x" },
                  classes: ["ok", "</p>", 3],
                  styles: { color: "red;x", "background-image": "url(x)", "font-weight": "bold" }
                }
              },
              content: [{ type: "text", text: "x" }]
            }
          ]
        },
        extensions
      )
    ).toBe(`<p data-yes="2" class="ok" style="font-weight: bold">x</p>`);
  });
});

describe("HtmlSupport with other extensions", () => {
  const full = (): LexionExtension[] => [
    StarterKit.configure({ trailingNode: false }),
    TextAlign,
    BlockStyles,
    ListStyles,
    HtmlSupport.configure({ allow: allowAll })
  ];

  test("what another extension writes is not stored twice", () => {
    const json = parse(
      `<ol start="3" reversed style="list-style-type: lower-latin; color: red"><li>a</li></ol><p style="text-align: center; line-height: 2; letter-spacing: 1px">b</p>`,
      full()
    );
    expect(json.content?.[0]?.attrs?.["htmlAttributes"]).toEqual({ styles: { color: "red" } });
    expect(json.content?.[1]?.attrs?.["htmlAttributes"]).toEqual({
      styles: { "letter-spacing": "1px" }
    });
  });

  test("a style removed by a command does not come back", () => {
    const editor = new LexionEditor({ extensions: full() });
    fromHTML(editor, `<p style="text-align: center; margin-left: 40px">x</p>`);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.atStart(editor.state.doc))
    );
    expect(editor.execute("unsetTextAlign")).toBe(true);
    expect(editor.execute("setBlockIndent", null)).toBe(true);
    expect(toHTML(editor)).toBe("<p>x</p>");
  });

  test("the extension's own value wins when both are set", () => {
    const extensions = full();
    expect(
      generateHTML(
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              attrs: {
                textAlign: "right",
                htmlAttributes: { styles: { "text-align": "left", color: "red" } }
              },
              content: [{ type: "text", text: "x" }]
            }
          ]
        },
        extensions
      )
    ).toBe(`<p style="text-align: right; color: red">x</p>`);
  });
});

describe("htmlSpan", () => {
  test("keeps spans with allowed extra HTML", () => {
    const html = `<p><span class="term" title="Synthetic term">x</span></p>`;
    expect(roundTrip(html)).toBe(`<p><span title="Synthetic term" class="term">x</span></p>`);
  });

  test("text styles stay with TextStyle", () => {
    const json = parse(
      `<p><span class="term" style="color: red; letter-spacing: 1px">x</span></p>`
    );
    const marks = json.content?.[0]?.content?.[0]?.marks ?? [];
    expect(marks.map((mark) => mark.type).sort()).toEqual(["htmlSpan", "textStyle"]);
    expect(marks.find((mark) => mark.type === "htmlSpan")?.attrs).toEqual({
      htmlAttributes: { classes: ["term"], styles: { "letter-spacing": "1px" } }
    });
  });

  test("plain spans and spans with only dropped HTML are not marks", () => {
    expect(roundTrip(`<p><span>x</span><span onclick="y">z</span></p>`)).toBe("<p>xz</p>");
  });

  test("can be turned off", () => {
    expect(roundTrip(`<p><span class="term">x</span></p>`, kit({ span: false }))).toBe("<p>x</p>");
    expect(composeSchema(kit({ span: false })).marks["htmlSpan"]).toBeUndefined();
  });
});

describe("html_div", () => {
  test("off by default: the div is dropped and its content kept", () => {
    expect(roundTrip(`<div class="box"><p>x</p></div>`)).toBe("<p>x</p>");
  });

  test("keeps <div> blocks with their extra HTML", () => {
    const extensions = kit({ div: true });
    for (const html of [
      `<div class="report-block"><p>Inside a div.</p></div>`,
      `<div><div class="inner"><h2>t</h2></div><p>x</p></div>`
    ]) {
      expect(roundTrip(html, extensions)).toBe(html);
    }
    // Text directly in a div gets a paragraph.
    expect(roundTrip(`<div>loose</div>`, extensions)).toBe("<div><p>loose</p></div>");
  });
});
