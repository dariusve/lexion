import { afterEach, describe, expect, test } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";

import { LexionEditor, composeSchema, type LexionExtension } from "@lexion-rte/core";
import {
  CellSelection,
  StarterKit,
  TableKit,
  createTableNodeSpecs,
  tableNodeSpecs
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, toHTML } from "@lexion-rte/tools";
import { compareHTML, formatHTMLDifferences } from "@lexion-rte/tools/compare";
import { generateJSON } from "@lexion-rte/tools/server";
import { LexionViewController } from "@lexion-rte/web";

const figureKit: LexionExtension[] = [
  StarterKit.configure({ trailingNode: false }),
  TableKit.configure({ figure: true, columnWidths: true, bareCellParagraphs: true })
];

const roundTrip = (html: string, extensions = figureKit): string =>
  generateHTML(generateJSON(html, extensions), extensions);

const expectEquivalent = (actual: string, expected: string): void => {
  const result = compareHTML(expected, actual);
  expect(result.equal, `${formatHTMLDifferences(result)}\n${actual}`).toBe(true);
};

interface Tree {
  readonly type: string;
  readonly attrs?: Record<string, unknown>;
  readonly content?: readonly Tree[];
}
const parse = (html: string, extensions = figureKit): Tree =>
  generateJSON(html, extensions) as unknown as Tree;

const table = "<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>";

describe("table figures", () => {
  test("round-trip width, height, alignment and caption", () => {
    for (const alignment of [
      "table-style-align-left",
      "table-style-align-right",
      "table-style-align-center",
      "table-style-block-align-left",
      "table-style-block-align-right"
    ]) {
      const html = `<figure class="table ${alignment}" style="height:120px;width:60%;">${table}<figcaption>Table <strong>1</strong>.</figcaption></figure>`;
      expectEquivalent(roundTrip(html), html);
    }
  });

  test("figure attributes are in the JSON", () => {
    const json = parse(
      `<figure class="table table-style-block-align-right" style="width:50%">${table}</figure>`
    );
    expect(json.content?.[0]).toMatchObject({
      type: "table_figure",
      attrs: { width: "50%", height: null, alignment: "blockRight" }
    });
    expect(json.content?.[0]?.content?.map((node) => node.type)).toEqual(["table"]);
  });

  test("reads legacy float as alignment and ignores invalid sizes", () => {
    expect(
      parse(`<figure class="table" style="float:right;width:url(x);height:-1px">${table}</figure>`)
        .content?.[0]?.attrs
    ).toEqual({ width: null, height: null, alignment: "right" });
    expect(roundTrip(`<figure class="table" style="float:left">${table}</figure>`)).toBe(
      `<figure class="table table-style-align-left">${table}</figure>`
    );
  });

  test("writes only valid attributes", () => {
    const html = generateHTML(
      {
        type: "doc",
        content: [
          {
            type: "table_figure",
            attrs: { width: "10px; color: red", height: "auto", alignment: "middle" },
            content: [
              {
                type: "table",
                content: [
                  {
                    type: "table_row",
                    content: [{ type: "table_cell", content: [{ type: "paragraph" }] }]
                  }
                ]
              }
            ]
          }
        ]
      },
      figureKit
    );
    expect(html).toBe(
      '<figure class="table" style="height: auto"><table><tbody><tr><td></td></tr></tbody></table></figure>'
    );
  });

  test("a table without a figure stays without one", () => {
    expect(roundTrip(table)).toBe(table);
    expect(parse(table).content?.[0]?.type).toBe("table");
  });

  test("a figcaption outside a table figure is not a table caption", () => {
    expect(roundTrip("<figure><figcaption>x</figcaption></figure>")).toBe("<p>x</p>");
  });

  test("without the figure option, figures are not kept", () => {
    const extensions = [StarterKit.configure({ trailingNode: false }), TableKit];
    expect(composeSchema(extensions).nodes["table_figure"]).toBeUndefined();
    expect(
      roundTrip(`<figure class="table">${table}<figcaption>c</figcaption></figure>`, extensions)
    ).toBe("<table><tbody><tr><td><p>a</p></td><td><p>b</p></td></tr></tbody></table><p>c</p>");
  });
});

describe("column widths", () => {
  test("round-trip <colgroup> widths with the resized class", () => {
    const html = `<figure class="table" style="width:100%;"><table class="ck-table-resized"><colgroup><col style="width:30%;"><col style="width:70%;"></colgroup><tbody><tr><td>a</td><td>b</td></tr></tbody></table></figure>`;
    expectEquivalent(roundTrip(html), html);
    expect(parse(html).content?.[0]?.content?.[0]?.attrs).toEqual({ columnWidths: ["30%", "70%"] });
  });

  test("reads span, the width attribute and px widths", () => {
    const widths = (colgroup: string) =>
      parse(`<table>${colgroup}<tbody><tr><td>a</td></tr></tbody></table>`).content?.[0]?.attrs?.[
        "columnWidths"
      ];
    expect(
      widths('<colgroup><col span="2" style="width:100px"><col width="50px"></colgroup>')
    ).toEqual(["100px", "100px", "50px"]);
    expect(widths('<colgroup><col style="width:30%"><col></colgroup>')).toBeNull();
    expect(widths('<colgroup><col style="width:url(x)"></colgroup>')).toBeNull();
    expect(widths('<colgroup><col style="width:-5px"></colgroup>')).toBeNull();
    expect(widths("")).toBeNull();
  });

  test("writes only valid widths", () => {
    const json = {
      type: "doc",
      content: [
        {
          type: "table",
          attrs: { columnWidths: ["10%", "expression(1)"] },
          content: [
            {
              type: "table_row",
              content: [{ type: "table_cell", content: [{ type: "paragraph" }] }]
            }
          ]
        }
      ]
    };
    expect(generateHTML(json, figureKit)).toBe("<table><tbody><tr><td></td></tr></tbody></table>");
  });

  test("columnWidths alone changes the table spec only", () => {
    const specs = createTableNodeSpecs({ columnWidths: true });
    expect(specs).not.toBe(tableNodeSpecs);
    expect(Object.keys(specs.table.attrs ?? {})).toEqual(["columnWidths"]);
    expect(Object.keys(specs.table_cell.attrs ?? {})).toEqual(
      Object.keys(tableNodeSpecs.table_cell.attrs ?? {})
    );
  });
});

describe("figure commands", () => {
  const controllers: LexionViewController[] = [];
  afterEach(() => {
    for (const controller of controllers.splice(0)) {
      controller.destroy();
    }
    document.body.innerHTML = "";
  });

  const editorWith = (html: string, extensions = figureKit): LexionEditor => {
    const editor = new LexionEditor({ extensions });
    fromHTML(editor, html);
    return editor;
  };

  /** Puts the cursor in the first cell (or at the first text position). */
  const cursorAtStart = (editor: LexionEditor): void => {
    const tr = editor.state.tr.setSelection(TextSelection.atStart(editor.state.doc));
    editor.dispatchTransaction(tr);
  };

  test("insertTable puts new tables in a figure", () => {
    const editor = editorWith("<p>x</p>");
    expect(editor.commands.insertTable({ rows: 1, cols: 2, withHeaderRow: false })).toBe(true);
    expect(toHTML(editor)).toBe(
      '<figure class="table"><table><tbody><tr><td></td><td></td></tr></tbody></table></figure><p>x</p>'
    );
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.node(-1).type.name).toBe("table_cell");
    editor.destroy();
  });

  test("deleteTable removes the figure and its caption", () => {
    const editor = editorWith(
      `<p>before</p><figure class="table">${table}<figcaption>c</figcaption></figure><p>after</p>`
    );
    const cellPos = editor.state.doc.child(0).nodeSize + 5;
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, cellPos))
    );
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.commands.deleteTable()).toBe(true);
    expect(toHTML(editor)).toBe("<p>before</p><p>after</p>");
    editor.destroy();
  });

  test("deleting with every cell selected removes the figure", () => {
    const editor = editorWith(`<figure class="table">${table}</figure><p>after</p>`);
    const element = document.createElement("div");
    document.body.appendChild(element);
    const controller = new LexionViewController({ element, editor });
    controllers.push(controller);
    const tableNode = editor.state.doc.child(0).child(0);
    const tableStart = 2;
    const first = tableStart + 1;
    const last = tableStart + 1 + tableNode.child(0).child(0).nodeSize;
    editor.dispatchTransaction(
      editor.state.tr.setSelection(CellSelection.create(editor.state.doc, first, last))
    );
    controller.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace" }));
    expect(toHTML(editor)).toBe("<p>after</p>");
  });

  test("deleteTable without a figure deletes the table", () => {
    const editor = editorWith(`${table}<p>after</p>`);
    cursorAtStart(editor);
    expect(editor.commands.deleteTable()).toBe(true);
    expect(toHTML(editor)).toBe("<p>after</p>");
    editor.destroy();
  });

  test("toggleTableCaption wraps a bare table, adds and removes captions", () => {
    const editor = editorWith(table);
    cursorAtStart(editor);
    expect(editor.commands.toggleTableCaption()).toBe(true);
    expect(toHTML(editor)).toBe(`<figure class="table">${table}<figcaption></figcaption></figure>`);
    expect(editor.state.selection.$from.parent.type.name).toBe("table_caption");

    editor.dispatchTransaction(editor.state.tr.insertText("Caption"));
    expect(toHTML(editor)).toContain("<figcaption>Caption</figcaption>");
    // From inside the caption: removes it.
    expect(editor.commands.toggleTableCaption()).toBe(true);
    expect(toHTML(editor)).toBe(`<figure class="table">${table}</figure>`);

    // From a cell of a figure without caption: adds one.
    cursorAtStart(editor);
    expect(editor.commands.toggleTableCaption()).toBe(true);
    expect(toHTML(editor)).toContain("<figcaption></figcaption>");
    editor.destroy();
  });

  test("toggleTableCaption outside a table returns false", () => {
    const editor = editorWith("<p>x</p>");
    cursorAtStart(editor);
    expect(editor.can().toggleTableCaption()).toBe(false);
    editor.destroy();
  });

  test("setTableFigureAttribute wraps, sets and clears", () => {
    const editor = editorWith(table);
    cursorAtStart(editor);
    expect(editor.commands.setTableFigureAttribute("alignment", "blockLeft")).toBe(true);
    expect(toHTML(editor)).toBe(
      `<figure class="table table-style-block-align-left">${table}</figure>`
    );
    cursorAtStart(editor);
    expect(editor.commands.setTableFigureAttribute("width", "50%")).toBe(true);
    expect(editor.commands.setTableFigureAttribute("alignment", null)).toBe(true);
    expectEquivalent(toHTML(editor), `<figure class="table" style="width: 50%">${table}</figure>`);
    expect(editor.can().setTableFigureAttribute("width", "url(x)")).toBe(false);
    expect(editor.can().setTableFigureAttribute("alignment", "middle")).toBe(false);
    expect(editor.can().setTableFigureAttribute("colour" as "width", "red")).toBe(false);
    editor.destroy();
  });

  test("figure commands work with the figure or the table selected", () => {
    const editor = editorWith(`<figure class="table">${table}</figure>`);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0))
    );
    expect(editor.commands.setTableFigureAttribute("height", "40px")).toBe(true);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 1))
    );
    expect(editor.commands.toggleTableCaption()).toBe(true);
    expectEquivalent(
      toHTML(editor),
      `<figure class="table" style="height: 40px">${table}<figcaption></figcaption></figure>`
    );
    editor.destroy();
  });

  test("a selected bare table can be wrapped", () => {
    const editor = editorWith(`${table}<p>x</p>`);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0))
    );
    expect(editor.commands.setTableFigureAttribute("width", "20%")).toBe(true);
    expectEquivalent(
      toHTML(editor),
      `<figure class="table" style="width: 20%">${table}</figure><p>x</p>`
    );
    editor.destroy();
  });

  test("the editing view applies column widths", () => {
    const editor = editorWith(
      '<table><colgroup><col style="width:30%"><col style="width:70%"></colgroup><tbody><tr><td>a</td><td>b</td></tr></tbody></table>'
    );
    const element = document.createElement("div");
    document.body.appendChild(element);
    controllers.push(new LexionViewController({ element, editor }));
    const cols = Array.from(element.querySelectorAll("col")).map((col) => col.style.width);
    expect(cols).toEqual(["30%", "70%"]);
  });
});
