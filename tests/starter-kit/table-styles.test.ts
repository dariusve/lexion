import { afterEach, describe, expect, test } from "vitest";

import { LexionEditor, composeSchema, type LexionExtension } from "@lexion-rte/core";
import {
  StarterKit,
  Table,
  TableCell,
  TableHeader,
  TableKit,
  TableRow,
  TextAlign,
  createTableNodeSpecs,
  readTableStyles,
  tableNodeSpecs,
  writeTableStyles
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML, toHTML } from "@lexion-rte/tools";
import { compareHTML, formatHTMLDifferences } from "@lexion-rte/tools/compare";
import { generateJSON } from "@lexion-rte/tools/server";
import { LexionViewController } from "@lexion-rte/web";

const allOptions = {
  styles: true,
  scope: true,
  headerRowsInThead: true,
  bareCellParagraphs: true
} as const;
const styled: LexionExtension[] = [StarterKit, TableKit.configure(allOptions)];
const plain: LexionExtension[] = [StarterKit, Table, TableRow, TableHeader, TableCell];

const roundTrip = (html: string, extensions = styled): string =>
  generateHTML(generateJSON(html, extensions), extensions);

const expectEquivalent = (actual: string, expected: string): void => {
  const result = compareHTML(expected, actual);
  expect(result.equal, `${formatHTMLDifferences(result)}\n${actual}`).toBe(true);
};

interface Tree {
  readonly attrs?: Record<string, unknown>;
  readonly content?: readonly Tree[];
}

const parse = (html: string, extensions = styled): Tree =>
  generateJSON(html, extensions) as unknown as Tree;

const cellAttrs = (html: string, extensions = styled): Record<string, unknown> =>
  parse(`<table><tbody><tr>${html}</tr></tbody></table>`, extensions).content?.[0]?.content?.[0]
    ?.content?.[0]?.attrs ?? {};

describe("readTableStyles", () => {
  test("reads cell styles", () => {
    expect(
      readTableStyles(
        "background-color:hsl(60, 75%, 60%);border:1px dashed red;padding:4px 8px;" +
          "text-align:CENTER;vertical-align:top;width:40%;height:30px",
        true
      )
    ).toEqual({
      backgroundColor: "hsl(60, 75%, 60%)",
      borderColor: "red",
      borderStyle: "dashed",
      borderWidth: "1px",
      width: "40%",
      height: "30px",
      padding: { top: "4px", right: "8px", bottom: "4px", left: "8px" },
      textAlign: "center",
      verticalAlign: "top"
    });
  });

  test("keeps per-side borders and applies declarations in order", () => {
    expect(
      readTableStyles(
        "border:1px solid red;border-bottom:3px double #333333;border-left-color:blue",
        true
      )
    ).toMatchObject({
      borderWidth: { top: "1px", right: "1px", bottom: "3px", left: "1px" },
      borderStyle: { top: "solid", right: "solid", bottom: "double", left: "solid" },
      borderColor: { top: "red", right: "red", bottom: "#333333", left: "blue" }
    });
    expect(readTableStyles("border-color:red blue;border-style:solid", false)).toMatchObject({
      borderColor: { top: "red", right: "blue", bottom: "red", left: "blue" },
      borderStyle: "solid",
      borderWidth: null
    });
    expect(readTableStyles("border-top-width:2px;padding-left:3px", true)).toMatchObject({
      borderWidth: { top: "2px" },
      padding: { left: "3px" }
    });
  });

  test("fills left-out border parts with their initial values, as CSS does", () => {
    expect(readTableStyles("border: solid", false)).toMatchObject({
      borderWidth: "medium",
      borderStyle: "solid",
      borderColor: "currentcolor"
    });
  });

  test("ignores unsafe, invalid and unknown declarations", () => {
    const empty = readTableStyles("", true);
    for (const style of [
      "background-color: url(x)",
      "background-color: expression(alert(1))",
      "background-color: red; background-color: 12px",
      "border: 1px wavy red",
      "border: 1px solid red blue",
      "border-color: red 1px",
      "border-top-style: red",
      "padding: -1px",
      "padding: 1px 2px 3px 4px 5px",
      "padding-top: -2px",
      "width: -10px",
      "width: calc(100% - 1px)",
      "text-align: middle",
      "vertical-align: center",
      "color: red; position: fixed",
      "border: var(--x)",
      "background: red url(x)"
    ]) {
      expect(readTableStyles(style, true), style).toEqual({
        ...empty,
        // A later invalid value keeps the earlier valid one, as in CSS.
        ...(style.startsWith("background-color: red;") ? { backgroundColor: "red" } : {})
      });
    }
    expect(readTableStyles(null, true)).toEqual(empty);
  });

  test("tables have no cell-only attributes", () => {
    expect(
      readTableStyles("padding:4px;text-align:center;vertical-align:top", false)
    ).toMatchObject({ padding: null, textAlign: null, verticalAlign: null });
  });

  test("background with only a color is a background color", () => {
    expect(readTableStyles("background:#eee", true).backgroundColor).toBe("#eee");
    expect(readTableStyles("width:auto;height:AUTO", true)).toMatchObject({
      width: "auto",
      height: "AUTO"
    });
  });
});

describe("writeTableStyles", () => {
  test("writes border as one shorthand when all sides match", () => {
    expect(writeTableStyles({ borderWidth: "2px", borderStyle: "solid", borderColor: "red" })).toBe(
      "border: 2px solid red"
    );
  });

  test("writes per-side shorthands when every side is complete but they differ", () => {
    expect(
      writeTableStyles({
        borderWidth: { top: "1px", right: "1px", bottom: "3px", left: "1px" },
        borderStyle: "solid",
        borderColor: "red"
      })
    ).toBe(
      "border-top: 1px solid red; border-right: 1px solid red; border-bottom: 3px solid red; border-left: 1px solid red"
    );
  });

  test("writes parts separately when some are missing", () => {
    expect(writeTableStyles({ borderColor: "red", borderStyle: "dashed" })).toBe(
      "border-style: dashed; border-color: red"
    );
    expect(
      writeTableStyles({
        borderColor: { top: "red", right: "blue", bottom: "red", left: "blue" },
        borderWidth: { top: "1px", bottom: "2px", left: "3px", right: "4px" },
        borderStyle: { left: "solid" }
      })
    ).toBe("border-width: 1px 4px 2px 3px; border-left-style: solid; border-color: red blue");
    expect(
      writeTableStyles({ borderColor: { top: "red", right: "red", bottom: "blue", left: "red" } })
    ).toBe("border-color: red red blue");
  });

  test("writes padding and the other properties", () => {
    expect(
      writeTableStyles({
        backgroundColor: "#eee",
        padding: { top: "1px", right: "2px", bottom: "1px", left: "2px" },
        textAlign: "right",
        verticalAlign: "middle",
        width: "50%",
        height: "20px"
      })
    ).toBe(
      "background-color: #eee; padding: 1px 2px; text-align: right; vertical-align: middle; width: 50%; height: 20px"
    );
    expect(writeTableStyles({ padding: { left: "3px" } })).toBe("padding-left: 3px");
    expect(writeTableStyles({ padding: "4px" })).toBe("padding: 4px");
    expect(writeTableStyles({})).toBe("");
  });

  test("drops unsafe or invalid values, wherever they come from", () => {
    expect(
      writeTableStyles({
        backgroundColor: "red; background: url(x)",
        borderColor: { top: "url(x)", left: "red" },
        borderStyle: 42 as unknown as string,
        borderWidth: null,
        padding: ["1px"] as unknown as string,
        textAlign: "middle",
        verticalAlign: "javascript:alert(1)",
        width: "expression(1)",
        height: "-1px"
      })
    ).toBe("border-left-color: red");
  });
});

describe("table content options", () => {
  test("without options the schema is unchanged", () => {
    expect(createTableNodeSpecs()).toBe(tableNodeSpecs);
    expect(createTableNodeSpecs({ styles: false })).toBe(tableNodeSpecs);
    const before = composeSchema(plain);
    const after = composeSchema([StarterKit, TableKit]);
    expect(Object.keys(after.nodes.table_cell!.spec.attrs ?? {})).toEqual(
      Object.keys(before.nodes.table_cell!.spec.attrs ?? {})
    );
    expect(after.nodes.table!.spec.attrs).toBeUndefined();
    expect(
      roundTrip(
        '<table style="border:1px solid red"><tr><td style="padding:4px">x</td></tr></table>',
        plain
      )
    ).toBe("<table><tbody><tr><td><p>x</p></td></tr></tbody></table>");
  });

  test("styles round-trip on tables and cells", () => {
    const html =
      '<table style="background-color:hsl(0, 0%, 90%);border:2px solid hsl(0, 0%, 0%)"><tbody><tr>' +
      '<td style="background-color:hsl(60, 75%, 60%);border-color:hsl(0, 75%, 60%);border-style:dashed;padding:4px;text-align:center;vertical-align:top;width:40%">a</td>' +
      '<td style="border-bottom:3px double #333333;border-left:1px solid red;border-right:1px solid red;border-top:1px solid red;height:30px;text-align:right">b</td>' +
      "</tr></tbody></table>";
    expectEquivalent(roundTrip(html), html);
  });

  test("style attributes are in the JSON", () => {
    expect(cellAttrs('<td style="background-color:red;padding:2px">x</td>')).toMatchObject({
      backgroundColor: "red",
      padding: "2px",
      borderColor: null
    });
    const json = parse('<table style="width:50%"><tr><td>x</td></tr></table>');
    expect(json.content?.[0]?.attrs).toMatchObject({ width: "50%", backgroundColor: null });
  });

  test("scope is kept when valid", () => {
    expect(cellAttrs('<th scope="col">x</th>').scope).toBe("col");
    expect(cellAttrs('<th scope="ROW">x</th>').scope).toBe("row");
    expect(cellAttrs('<th scope="bogus">x</th>').scope).toBeNull();
    expect(cellAttrs("<th>x</th>").scope).toBeNull();
    expect(roundTrip('<table><tr><th scope="col">x</th></tr></table>')).toBe(
      '<table><thead><tr><th scope="col">x</th></tr></thead></table>'
    );
    expect(cellAttrs('<th scope="col">x</th>', plain).scope).toBeUndefined();
  });

  test("header rows go in <thead>", () => {
    expect(
      roundTrip(
        "<table><thead><tr><th>h1</th><th>h2</th></tr></thead><tbody><tr><th>r</th><td>c</td></tr></tbody></table>"
      )
    ).toBe(
      "<table><thead><tr><th>h1</th><th>h2</th></tr></thead><tbody><tr><th>r</th><td>c</td></tr></tbody></table>"
    );
    expect(roundTrip("<table><tbody><tr><td>a</td></tr><tr><th>b</th></tr></tbody></table>")).toBe(
      "<table><tbody><tr><td>a</td></tr><tr><th>b</th></tr></tbody></table>"
    );
  });

  test("a cell with one plain paragraph is written without <p>", () => {
    expect(
      roundTrip(
        '<table><tr><td>a <strong>b</strong></td><td><p>one</p><p>two</p></td><td><p style="text-align:center">c</p></td><td></td></tr></table>',
        [StarterKit, TextAlign, TableKit.configure({ bareCellParagraphs: true })]
      )
    ).toBe(
      '<table><tbody><tr><td>a <strong>b</strong></td><td><p>one</p><p>two</p></td><td><p style="text-align: center">c</p></td><td></td></tr></tbody></table>'
    );
  });

  test("options can be set on each node instead of TableKit", () => {
    const extensions = [
      StarterKit,
      Table.configure({ headerRowsInThead: true }),
      TableRow,
      TableHeader.configure({ bareCellParagraphs: true }),
      TableCell
    ];
    expect(roundTrip("<table><tr><th>h</th></tr><tr><td>c</td></tr></table>", extensions)).toBe(
      "<table><thead><tr><th>h</th></tr></thead><tbody><tr><td><p>c</p></td></tr></tbody></table>"
    );
  });

  test("the editor writes the same HTML as the server", () => {
    const html =
      '<table style="border:1px solid red"><thead><tr><th scope="col">h</th></tr></thead><tbody><tr><td style="padding:2px">c</td></tr></tbody></table>';
    const editor = new LexionEditor({ extensions: styled });
    fromHTML(editor, html);
    expectEquivalent(toHTML(editor), `${html}<p></p>`);
    expectEquivalent(roundTrip(html), html);
    editor.destroy();
  });
});

describe("table style editing", () => {
  const controllers: LexionViewController[] = [];
  afterEach(() => {
    for (const controller of controllers.splice(0)) {
      controller.destroy();
    }
    document.body.innerHTML = "";
  });

  const mount = (html: string, extensions: LexionExtension[]) => {
    const editor = new LexionEditor({ extensions });
    fromHTML(editor, html);
    const element = document.createElement("div");
    document.body.appendChild(element);
    const controller = new LexionViewController({ element, editor });
    controllers.push(controller);
    return { editor, view: controller.view, element };
  };

  test("the editing view shows table styles, except width", () => {
    const { editor, element } = mount(
      '<table style="background-color:red;border:1px solid blue;width:50%"><tr><td>x</td></tr></table>',
      styled
    );
    const table = element.querySelector("table")!;
    expect(table.style.backgroundColor).toBe("red");
    expect(table.style.borderTopStyle).toBe("solid");
    expect(table.style.width).not.toBe("50%");

    editor.setJSON({
      type: "doc",
      content: [
        {
          type: "table",
          attrs: { backgroundColor: "green" },
          content: [
            {
              type: "table_row",
              content: [{ type: "table_cell", content: [{ type: "paragraph" }] }]
            }
          ]
        }
      ]
    });
    const updated = element.querySelector("table")!;
    expect(updated.style.backgroundColor).toBe("green");
    expect(updated.style.borderTopStyle).toBe("");
  });

  test("setCellAttribute changes a cell style", () => {
    const { editor } = mount("<table><tr><td>x</td></tr></table>", styled);
    expect(editor.commands.setCellAttribute("backgroundColor", "yellow")).toBe(true);
    expect(toHTML(editor)).toContain('<td style="background-color: yellow;">x</td>');
  });

  test("without styles the default table view is used", () => {
    const { element } = mount(
      '<table style="background-color:red"><tr><td>x</td></tr></table>',
      plain
    );
    expect(element.querySelector("table")!.style.backgroundColor).toBe("");
  });
});
