import { afterEach, describe, expect, test } from "vitest";
import {
  DOMParser as SchemaDOMParser,
  DOMSerializer,
  type Node as DocNode
} from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import {
  LexionEditor,
  type JSONDocument,
  type JSONObject,
  type LexionExtension
} from "@lexion-rte/core";
import {
  CellSelection,
  FontSize,
  StarterKit,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  TaskList,
  TextStyle,
  createTable
} from "@lexion-rte/starter-kit";
import {
  createLexionToolbar,
  createTableToolbarItems,
  lexionToolbarAppearance
} from "@lexion-rte/ui";
import { LexionViewController, lexionWebEditorStyles } from "@lexion-rte/web";

const tableKit: LexionExtension[] = [StarterKit, Table, TableRow, TableHeader, TableCell];

const paragraph = (text = "") => ({
  type: "paragraph",
  ...(text ? { content: [{ type: "text", text }] } : {})
});

const cell = (text: string, type = "table_cell") => ({ type, content: [paragraph(text)] });

/** A table whose cells are named by the strings (first row as headers when `header`). */
const tableDoc = (rows: string[][], header = false): JSONDocument => ({
  type: "doc",
  content: [
    {
      type: "table",
      content: rows.map((row, index) => ({
        type: "table_row",
        content: row.map((text) =>
          cell(text, header && index === 0 ? "table_header" : "table_cell")
        )
      }))
    },
    paragraph()
  ]
});

const findTable = (doc: DocNode): DocNode | null => {
  let found: DocNode | null = null;
  doc.descendants((node) => {
    if (found) {
      return false;
    }
    if (node.type.name === "table") {
      found = node;
      return false;
    }
    return true;
  });
  return found;
};

/** Cell texts row by row, `th:` prefixed for header cells. */
const grid = (editor: LexionEditor): string[][] => {
  const table = findTable(editor.doc);
  if (!table) {
    return [];
  }
  const rows: string[][] = [];
  table.forEach((row) => {
    const cells: string[] = [];
    row.forEach((tableCell) => {
      const prefix = tableCell.type.name === "table_header" ? "th:" : "";
      cells.push(`${prefix}${tableCell.textContent}`);
    });
    rows.push(cells);
  });
  return rows;
};

/** Position of the text inside the cell at `row`, `col`. */
const cellTextPos = (editor: LexionEditor, row: number, col: number): number => {
  let result = -1;
  let rowIndex = -1;
  editor.doc.descendants((node, pos) => {
    if (result >= 0) {
      return false;
    }
    if (node.type.name === "table_row") {
      rowIndex += 1;
      if (rowIndex === row) {
        let offset = pos + 1;
        for (let index = 0; index < col; index += 1) {
          offset += node.child(index).nodeSize;
        }
        result = offset + 2; // into the cell, then into its paragraph
      }
      return false;
    }
    return true;
  });
  return result;
};

const placeIn = (editor: LexionEditor, row: number, col: number): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.doc, cellTextPos(editor, row, col)))
  );
};

const selectCells = (editor: LexionEditor, from: [number, number], to: [number, number]) => {
  const anchor = editor.doc.resolve(cellTextPos(editor, ...from) - 2);
  const head = editor.doc.resolve(cellTextPos(editor, ...to) - 2);
  editor.dispatchTransaction(editor.state.tr.setSelection(new CellSelection(anchor, head)));
};

const selectionCellText = (editor: LexionEditor): string =>
  editor.state.selection.$from.node(-1).textContent;

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const mount = (doc: JSONDocument, extensions: LexionExtension[] = tableKit) => {
  const editor = new LexionEditor({ doc, extensions });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
};

const press = (view: EditorView, key: string, init: KeyboardEventInit = {}): void => {
  view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })
  );
};

describe("Table schema", () => {
  test("round-trips table JSON with header cells and cell attributes", () => {
    const doc = tableDoc(
      [
        ["a", "b"],
        ["c", "d"]
      ],
      true
    );
    const editor = new LexionEditor({ doc, extensions: tableKit });
    const json = editor.getJSON() as unknown as {
      content: Array<{ content: Array<{ content: Array<{ attrs: unknown }> }> }>;
    };
    const firstCell = json.content[0]!.content[0]!.content[0]!;
    expect(firstCell.attrs).toEqual({ colspan: 1, rowspan: 1, colwidth: null });
    expect(grid(editor)).toEqual([
      ["th:a", "th:b"],
      ["c", "d"]
    ]);
  });

  test("parses and serializes HTML tables, including colspan and widths", () => {
    const editor = new LexionEditor({ extensions: tableKit });
    const element = document.createElement("div");
    element.innerHTML =
      '<table><tr><th>h1</th><th>h2</th></tr><tr><td colspan="2" data-colwidth="100,50">x</td></tr></table>';
    const doc = SchemaDOMParser.fromSchema(editor.schema).parse(element);
    const table = findTable(doc)!;
    const wide = table.child(1).child(0);
    expect(wide.attrs).toEqual({ colspan: 2, rowspan: 1, colwidth: [100, 50] });

    const html = DOMSerializer.fromSchema(editor.schema).serializeNode(table) as HTMLElement;
    expect(html.querySelectorAll("th")).toHaveLength(2);
    expect(html.querySelector("td")?.getAttribute("colspan")).toBe("2");
    expect(html.querySelector("td")?.getAttribute("data-colwidth")).toBe("100,50");
  });

  test("HTMLAttributes are rendered on each part", () => {
    const editor = new LexionEditor({
      extensions: [
        StarterKit,
        Table.configure({ HTMLAttributes: { class: "t" } }),
        TableRow.configure({ HTMLAttributes: { class: "r" } }),
        TableHeader,
        TableCell.configure({ HTMLAttributes: { class: "c" } })
      ]
    });
    const table = createTable(editor.schema, { rows: 1, cols: 1, withHeaderRow: false });
    const html = (DOMSerializer.fromSchema(editor.schema).serializeNode(table) as HTMLElement)
      .outerHTML;
    expect(html).toBe(
      '<table class="t"><tbody><tr class="r"><td class="c"><p></p></td></tr></tbody></table>'
    );
  });

  test("tables are not part of StarterKit", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    expect(editor.schema.nodes["table"]).toBeUndefined();
  });
});

describe("Table commands", () => {
  test("insertTable inserts a table with a header row and puts the cursor in it", () => {
    const editor = new LexionEditor({
      doc: { type: "doc", content: [paragraph("before")] },
      extensions: tableKit
    });
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 7)));
    expect(editor.commands.insertTable({ rows: 2, cols: 3 })).toBe(true);
    expect(grid(editor)).toEqual([
      ["th:", "th:", "th:"],
      ["", "", ""]
    ]);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("table_header");
    expect(editor.doc.firstChild?.textContent).toBe("before");
  });

  test("insertTable without a header row, defaults and invalid sizes", () => {
    const editor = new LexionEditor({
      doc: { type: "doc", content: [paragraph()] },
      extensions: tableKit
    });
    expect(editor.commands.insertTable({ rows: 0, cols: -1, withHeaderRow: false })).toBe(true);
    expect(grid(editor)).toEqual([
      ["", "", ""],
      ["", "", ""],
      ["", "", ""]
    ]);
    // Not inside an existing table.
    expect(editor.can().insertTable()).toBe(false);
  });

  // Regression: `replaceSelectionWith` copied the table with the cursor's marks, so the
  // `node === table` lookup failed and `can()` / the command returned false.
  describe("insertTable returns true and can() agrees wherever the cursor is", () => {
    const text = (value: string, marks?: JSONObject[]): JSONObject => ({
      type: "text",
      text: value,
      ...(marks ? { marks } : {})
    });
    const styledKit: LexionExtension[] = [...tableKit, TextStyle, FontSize];
    const cases: ReadonlyArray<
      readonly [string, JSONDocument, (doc: DocNode) => TextSelection | null]
    > = [
      ["empty document", { type: "doc", content: [paragraph()] }, () => null],
      [
        "start of text",
        { type: "doc", content: [paragraph("hello")] },
        (doc) => TextSelection.create(doc, 1)
      ],
      [
        "middle of text",
        { type: "doc", content: [paragraph("hello")] },
        (doc) => TextSelection.create(doc, 3)
      ],
      [
        "end of text",
        { type: "doc", content: [paragraph("hello")] },
        (doc) => TextSelection.create(doc, 6)
      ],
      [
        "text range",
        { type: "doc", content: [paragraph("hello world")] },
        (doc) => TextSelection.create(doc, 2, 8)
      ],
      [
        "bold text",
        {
          type: "doc",
          content: [{ type: "paragraph", content: [text("bold", [{ type: "strong" }])] }]
        },
        (doc) => TextSelection.create(doc, 3)
      ],
      [
        "text with a font size",
        {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [text("big", [{ type: "textStyle", attrs: { fontSize: "14pt" } }])]
            }
          ]
        },
        (doc) => TextSelection.create(doc, 4)
      ],
      [
        "heading",
        {
          type: "doc",
          content: [{ type: "heading", attrs: { level: 1 }, content: [text("Title")] }]
        },
        (doc) => TextSelection.create(doc, 3)
      ],
      [
        "list item",
        {
          type: "doc",
          content: [
            { type: "bullet_list", content: [{ type: "list_item", content: [paragraph("item")] }] }
          ]
        },
        (doc) => TextSelection.create(doc, 4)
      ],
      [
        "blockquote",
        { type: "doc", content: [{ type: "blockquote", content: [paragraph("quote")] }] },
        (doc) => TextSelection.create(doc, 3)
      ]
    ];

    test.each(cases)("%s", (_name, doc, select) => {
      const editor = new LexionEditor({ doc, extensions: styledKit });
      const selection = select(editor.doc);
      if (selection) {
        editor.dispatchTransaction(editor.state.tr.setSelection(selection));
      }
      expect(editor.can().insertTable({ rows: 2, cols: 2, withHeaderRow: false })).toBe(true);
      expect(editor.can("insertTable", { rows: 2, cols: 2, withHeaderRow: false })).toBe(true);
      expect(editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: false })).toBe(true);

      let tables = 0;
      editor.doc.descendants((node) => {
        if (node.type.name === "table") {
          tables += 1;
        }
      });
      expect(tables).toBe(1);
      // Cursor in the first cell, which carries no marks.
      expect(editor.state.selection.$from.node(-1).type.name).toBe("table_cell");
      const firstCell = editor.state.selection.$from.node(-1);
      expect(firstCell.textContent).toBe("");
      // Now inside the new table: no nested insert.
      expect(editor.can().insertTable()).toBe(false);
    });

    test("stored marks at an empty cursor", () => {
      const editor = new LexionEditor({
        doc: { type: "doc", content: [paragraph()] },
        extensions: styledKit
      });
      editor.dispatchTransaction(
        editor.state.tr.addStoredMark(editor.schema.marks["strong"]!.create())
      );
      expect(editor.can().insertTable()).toBe(true);
      expect(editor.commands.insertTable()).toBe(true);
      expect(editor.state.selection.$from.node(-1).type.name).toBe("table_header");
    });
  });

  test("add and delete rows and columns", () => {
    const editor = new LexionEditor({
      doc: tableDoc([
        ["a", "b"],
        ["c", "d"]
      ]),
      extensions: tableKit
    });
    placeIn(editor, 0, 0);
    editor.commands.addRowAfter();
    editor.commands.addColumnBefore();
    expect(grid(editor)).toEqual([
      ["", "a", "b"],
      ["", "", ""],
      ["", "c", "d"]
    ]);

    placeIn(editor, 2, 2);
    editor.commands.deleteColumn();
    placeIn(editor, 2, 1);
    editor.commands.deleteRow();
    expect(grid(editor)).toEqual([
      ["", "a"],
      ["", ""]
    ]);
  });

  test("merge and split cells", () => {
    const editor = new LexionEditor({
      doc: tableDoc([
        ["a", "b"],
        ["c", "d"]
      ]),
      extensions: tableKit
    });
    placeIn(editor, 0, 0);
    expect(editor.can().mergeCells()).toBe(false);

    selectCells(editor, [0, 0], [0, 1]);
    expect(editor.commands.mergeCells()).toBe(true);
    const merged = findTable(editor.doc)!.child(0).child(0);
    expect(merged.attrs["colspan"]).toBe(2);
    expect(merged.textContent).toBe("ab");

    placeIn(editor, 0, 0);
    expect(editor.commands.mergeOrSplit()).toBe(true);
    expect(findTable(editor.doc)!.child(0).childCount).toBe(2);
  });

  test("toggle header row, column and cell; set a cell attribute", () => {
    const editor = new LexionEditor({
      doc: tableDoc([
        ["a", "b"],
        ["c", "d"]
      ]),
      extensions: tableKit
    });
    placeIn(editor, 1, 1);
    editor.commands.toggleHeaderRow();
    expect(grid(editor)).toEqual([
      ["th:a", "th:b"],
      ["c", "d"]
    ]);
    editor.commands.toggleHeaderColumn();
    expect(grid(editor)).toEqual([
      ["th:a", "th:b"],
      ["th:c", "d"]
    ]);
    editor.commands.toggleHeaderCell();
    expect(grid(editor)[1]).toEqual(["th:c", "th:d"]);

    expect(editor.commands.setCellAttribute("colwidth", [80])).toBe(true);
    expect(findTable(editor.doc)!.child(1).child(1).attrs["colwidth"]).toEqual([80]);
  });

  test("deleteTable, and commands outside a table", () => {
    const editor = new LexionEditor({ doc: tableDoc([["a"]]), extensions: tableKit });
    placeIn(editor, 0, 0);
    expect(editor.commands.deleteTable()).toBe(true);
    expect(findTable(editor.doc)).toBeNull();
    for (const check of [
      () => editor.can().deleteTable(),
      () => editor.can().addRowAfter(),
      () => editor.can().deleteColumn(),
      () => editor.can().goToNextCell(),
      () => editor.can().fixTables()
    ]) {
      expect(check()).toBe(false);
    }
  });

  test("fixTables repairs rows of different widths", () => {
    const editor = new LexionEditor({
      doc: tableDoc([["a", "b"], ["c"]]),
      extensions: tableKit
    });
    expect(editor.commands.fixTables()).toBe(true);
    expect(grid(editor)).toEqual([
      ["a", "b"],
      ["c", ""]
    ]);
  });

  test("goToNextCell / goToPreviousCell", () => {
    const editor = new LexionEditor({ doc: tableDoc([["a", "b"]]), extensions: tableKit });
    placeIn(editor, 0, 0);
    expect(editor.commands.goToNextCell()).toBe(true);
    expect(selectionCellText(editor)).toBe("b");
    expect(editor.commands.goToPreviousCell()).toBe(true);
    expect(selectionCellText(editor)).toBe("a");
  });
});

describe("Table keyboard", () => {
  test("Tab moves to the next cell and adds a row after the last one", () => {
    const { editor, view } = mount(tableDoc([["a", "b"]]));
    placeIn(editor, 0, 0);
    press(view, "Tab");
    expect(selectionCellText(editor)).toBe("b");
    press(view, "Tab");
    expect(grid(editor)).toEqual([
      ["a", "b"],
      ["", ""]
    ]);
    const $from = editor.state.selection.$from;
    expect($from.node(-2).type.name).toBe("table_row");
    expect($from.index(-3)).toBe(1); // second row
    expect($from.index(-2)).toBe(0); // first cell

    press(view, "Tab", { shiftKey: true });
    expect(selectionCellText(editor)).toBe("b");
  });

  test("Backspace with every cell selected deletes the table", () => {
    const { editor, view } = mount(
      tableDoc([
        ["a", "b"],
        ["c", "d"]
      ])
    );
    selectCells(editor, [0, 0], [1, 0]);
    press(view, "Backspace");
    // Only part of the table: cells are cleared, the table stays.
    expect(grid(editor)).toEqual([
      ["", "b"],
      ["", "d"]
    ]);

    selectCells(editor, [0, 0], [1, 1]);
    press(view, "Backspace");
    expect(findTable(editor.doc)).toBeNull();
  });

  test("Tab outside a table keeps its other meanings (task items)", () => {
    const { editor, view } = mount(
      {
        type: "doc",
        content: [
          {
            type: "task_list",
            content: [
              { type: "task_item", content: [paragraph("one")] },
              { type: "task_item", content: [paragraph("two")] }
            ]
          }
        ]
      },
      [...tableKit, TaskList, TaskItem]
    );
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 10)));
    press(view, "Tab");
    let nested = false;
    editor.doc.descendants((node) => {
      if (node.type.name === "task_item" && node.childCount > 1) {
        nested = true;
      }
    });
    expect(nested).toBe(true);
  });
});

describe("Table view", () => {
  test("resizable tables render through the column-resizing view with a colgroup", () => {
    const { view } = mount(tableDoc([["a", "b"]]));
    expect(view.dom.querySelector(".tableWrapper > table > colgroup")).not.toBeNull();
  });

  test("resizable: false renders the plain table", () => {
    const { view } = mount(tableDoc([["a", "b"]]), [
      StarterKit,
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell
    ]);
    expect(view.dom.querySelector(".tableWrapper")).toBeNull();
    expect(view.dom.querySelectorAll("td")).toHaveLength(2);
  });

  test("the web stylesheet styles tables", () => {
    expect(lexionWebEditorStyles).toContain(".ProseMirror table");
    expect(lexionWebEditorStyles).toContain(".column-resize-handle");
    expect(lexionWebEditorStyles).toContain(".selectedCell");
  });
});

describe("createTableToolbarItems", () => {
  test("a Table dropdown whose options follow the selection", () => {
    const editor = new LexionEditor({
      doc: { type: "doc", content: [paragraph("x")] },
      extensions: tableKit
    });
    const host = document.createElement("div");
    const toolbar = createLexionToolbar({
      element: host,
      editor,
      items: createTableToolbarItems()
    });
    const option = (id: string): HTMLButtonElement =>
      host.querySelector<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}="${id}"]`
      )!;

    expect(option("insert-table").disabled).toBe(false);
    expect(option("add-row-after").disabled).toBe(true);
    expect(option("delete-table").disabled).toBe(true);

    editor.commands.insertTable();
    expect(option("insert-table").disabled).toBe(true);
    expect(option("add-row-after").disabled).toBe(false);
    expect(option("merge-cells").disabled).toBe(true);
    expect(option("delete-table").disabled).toBe(false);

    toolbar.destroy();
    editor.destroy();
  });

  test("labels can be turned off", () => {
    const [item] = createTableToolbarItems({ withLabels: false, state: "disabled" });
    expect(item?.label).toBeUndefined();
    expect(item?.title).toBe("Table");
    expect(item?.items?.[0]?.args).toEqual([{ rows: 3, cols: 3, withHeaderRow: true }]);
    expect(item?.items?.every((option) => option.state === "disabled")).toBe(true);
  });
});
