import { describe, expect, test } from "vitest";
import { Schema, type NodeSpec } from "prosemirror-model";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { StarterKit, TableKit } from "@lexion-rte/starter-kit";
import { renderHTML, toHTML } from "@lexion-rte/tools";
import { createServerDocument } from "@lexion-rte/tools/server";

/** A small table schema whose specs carry `lexionHTML` hints. */
const schemaWith = (tableDOM: NonNullable<NodeSpec["toDOM"]>, paragraphAttrs = false): Schema =>
  new Schema({
    nodes: {
      doc: { content: "block+" },
      text: { group: "inline" },
      paragraph: {
        group: "block",
        content: "inline*",
        toDOM: () => (paragraphAttrs ? ["p", { class: "x" }, 0] : ["p", 0])
      },
      table: {
        group: "block",
        content: "row+",
        tableRole: "table",
        lexionHTML: { headerRowsInThead: true },
        toDOM: tableDOM
      },
      row: { content: "(cell | header)+", tableRole: "row", toDOM: () => ["tr", 0] },
      cell: {
        content: "block+",
        tableRole: "cell",
        lexionHTML: { unwrapSingleParagraph: true },
        toDOM: () => ["td", 0]
      },
      header: {
        content: "block+",
        tableRole: "header_cell",
        lexionHTML: { unwrapSingleParagraph: true },
        toDOM: () => ["th", 0]
      }
    }
  });

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const row = (...cells: Array<[string, string]>) => ({
  type: "row",
  content: cells.map(([type, text]) => ({ type, content: [p(text)] }))
});
const tableDoc = (...rows: ReturnType<typeof row>[]): JSONDocument => ({
  type: "doc",
  content: [{ type: "table", content: rows }]
});

/** Both writers: the DOM-free one and the DOMSerializer one. */
const writers = (schema: Schema, json: JSONDocument): [string, string] => {
  const node = schema.nodeFromJSON(json);
  const editor = new LexionEditor({ schema, doc: json });
  try {
    return [renderHTML(node), toHTML(editor, { document: createServerDocument() })];
  } finally {
    editor.destroy();
  }
};

const inTbody = () => ["table", ["tbody", 0]] as const;

describe("lexionHTML hints", () => {
  test("only header rows: <thead> and no <tbody>", () => {
    const html = writers(schemaWith(inTbody), tableDoc(row(["header", "a"]), row(["header", "b"])));
    expect(html).toEqual([
      "<table><thead><tr><th>a</th></tr><tr><th>b</th></tr></thead></table>",
      "<table><thead><tr><th>a</th></tr><tr><th>b</th></tr></thead></table>"
    ]);
  });

  test("no header rows: no <thead>", () => {
    const html = writers(schemaWith(inTbody), tableDoc(row(["cell", "a"], ["header", "b"])));
    expect(html[0]).toBe("<table><tbody><tr><td>a</td><th>b</th></tr></tbody></table>");
    expect(html[1]).toBe(html[0]);
  });

  test("a content hole directly in the table cannot get a <thead>", () => {
    const html = writers(
      schemaWith(() => ["table", 0]),
      tableDoc(row(["header", "a"]), row(["cell", "b"]))
    );
    expect(html[0]).toBe("<table><tr><th>a</th></tr><tr><td>b</td></tr></table>");
    expect(html[1]).toBe(html[0]);
  });

  test("a paragraph that renders attributes keeps its <p>", () => {
    const html = writers(schemaWith(inTbody, true), tableDoc(row(["cell", "a"])));
    expect(html[0]).toBe('<table><tbody><tr><td><p class="x">a</p></td></tr></tbody></table>');
    expect(html[1]).toBe(html[0]);
  });

  test("without hints toHTML uses the plain serializer", () => {
    const editor = new LexionEditor({ extensions: [StarterKit, TableKit] });
    editor.setJSON({
      type: "doc",
      content: [
        {
          type: "table",
          content: [{ type: "table_row", content: [{ type: "table_header", content: [p("h")] }] }]
        }
      ]
    });
    expect(toHTML(editor)).toBe("<table><tbody><tr><th><p>h</p></th></tr></tbody></table><p></p>");
    editor.destroy();
  });
});
