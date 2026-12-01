import { afterEach, describe, expect, test } from "vitest";
import { DOMParser as SchemaDOMParser } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { StarterKit, cleanPastedHTML } from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const clean = (html: string, options?: Parameters<typeof cleanPastedHTML>[2]) =>
  cleanPastedHTML(html, document, options);

const wordList = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal{margin:0}</style></head><body>
<!--StartFragment-->
<p class=MsoNormal>Intro<o:p></o:p></p>
<p class=MsoListParagraphCxSpFirst style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span><![endif]>One<o:p></o:p></p>
<p class=MsoListParagraphCxSpMiddle style='margin-left:1.0in;mso-list:l0 level2 lfo1'><span style='mso-list:Ignore'>o<span>&nbsp; </span></span>Nested</p>
<p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span>&nbsp; </span></span><b>Two</b></p>
<p class=MsoNormal><o:p>&nbsp;</o:p></p>
<p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp; </span></span>First</p>
<p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>2.<span>&nbsp; </span></span>Second</p>
<p class=MsoNormal style='color:red;mso-bidi-font-weight:bold'>Outro</p>
<!--EndFragment-->
</body></html>`;

describe("cleanPastedHTML", () => {
  test("Word: real nested lists, no Office markup, no spacer paragraphs", () => {
    expect(clean(wordList).replace(/\s*\n\s*/g, "")).toBe(
      "<p>Intro</p>" +
        "<ul><li><p>One</p><ul><li><p>Nested</p></li></ul></li><li><p><b>Two</b></p></li></ul>" +
        "<ol><li><p>First</p></li><li><p>Second</p></li></ol>" +
        '<p style="color:red">Outro</p>'
    );
  });

  test("Word: lists parse into the starter-kit schema", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const container = document.createElement("div");
    container.innerHTML = clean(wordList);
    const doc = SchemaDOMParser.fromSchema(editor.schema).parse(container);
    const types: string[] = [];
    doc.forEach((node) => types.push(node.type.name));
    expect(types).toEqual(["paragraph", "bullet_list", "ordered_list", "paragraph"]);
    expect(doc.child(1).child(0).childCount).toBe(2); // "One" + nested list
  });

  test("Google Docs: the bold wrapper is removed", () => {
    const html =
      '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1234"><p dir="ltr"><span style="font-weight:700">Bold</span> plain</p></b><br class="Apple-interchange-newline">';
    expect(clean(html)).toBe('<p dir="ltr"><span style="font-weight:700">Bold</span> plain</p>');
  });

  test("any source: comments, scripts, styles and Office XML tags go", () => {
    expect(
      clean(
        "<!-- c --><style>p{}</style><script>alert(1)</script><p>a<o:p>b</o:p></p><title>t</title>"
      )
    ).toBe("<p>ab</p>");
  });

  test("other HTML keeps its structure, classes and empty paragraphs", () => {
    const html = '<p class="note keep"></p><ul><li>x</li></ul>';
    expect(clean(html)).toBe(html);
  });

  test("options turn steps off and add a transform", () => {
    const html = wordList;
    expect(clean(html, { word: false })).toContain("mso-list");
    expect(clean(html, { removeEmptyParagraphs: false })).toMatch(/<p>\s*<\/p>|<p>&nbsp;<\/p>/);
    expect(clean('<b id="docs-internal-guid-1"><p>x</p></b>', { googleDocs: false })).toContain(
      "docs-internal-guid"
    );
    expect(clean("<p>x</p>", { transform: (cleaned) => cleaned.toUpperCase() })).toBe("<P>X</P>");
  });
});

describe("PasteCleanup in the editor", () => {
  const controllers: LexionViewController[] = [];
  afterEach(() => {
    for (const controller of controllers.splice(0)) {
      controller.destroy();
    }
    document.body.innerHTML = "";
  });

  const mount = (extensions = [StarterKit]) => {
    const doc: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };
    const editor = new LexionEditor({ doc, extensions });
    const element = document.createElement("div");
    document.body.appendChild(element);
    const controller = new LexionViewController({ element, editor });
    controllers.push(controller);
    return { editor, view: controller.view };
  };

  const transform = (view: EditorView, html: string): string => {
    let result = html;
    view.someProp("transformPastedHTML", (handler) => {
      result = handler(result, view);
    });
    return result;
  };

  test("is part of StarterKit and runs on pasted HTML", () => {
    const { view } = mount();
    expect(transform(view, '<b id="docs-internal-guid-x"><p>x</p></b>')).toBe("<p>x</p>");
  });

  test("can be turned off", () => {
    const { view } = mount([StarterKit.configure({ pasteCleanup: false })]);
    expect(transform(view, "<!-- c --><p>x</p>")).toBe("<!-- c --><p>x</p>");
  });
});
