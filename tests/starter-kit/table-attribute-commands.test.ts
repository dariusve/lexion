import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import { CellSelection, StarterKit, TableKit } from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";

const styled: LexionExtension[] = [
  StarterKit.configure({ trailingNode: false }),
  TableKit.configure({ styles: true, figure: true })
];

const html =
  '<figure class="table"><table><tbody><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></tbody></table></figure>';

const setup = (extensions = styled): LexionEditor => {
  const editor = new LexionEditor({ extensions });
  fromHTML(editor, html);
  return editor;
};

const tableAttrs = (editor: LexionEditor): Record<string, unknown> => {
  let attrs: Record<string, unknown> = {};
  editor.state.doc.descendants((node) => {
    if (node.type.name === "table") attrs = node.attrs;
  });
  return attrs;
};

const cellAttrs = (editor: LexionEditor, text: string): Record<string, unknown> =>
  editor.state.doc.nodeAt(cellPos(editor, text))?.attrs ?? {};

/** Position of the text of the cell with `text`. */
const textPos = (editor: LexionEditor, text: string): number => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text === text) {
      found = pos;
    }
  });
  return found;
};

const cellPos = (editor: LexionEditor, text: string): number => {
  const $pos = editor.state.doc.resolve(textPos(editor, text));
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.spec["tableRole"] === "cell") {
      return $pos.before(depth);
    }
  }
  throw new Error(`No cell for ${text}`);
};

const cursorIn = (editor: LexionEditor, text: string): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, textPos(editor, text)))
  );
};

describe("setTableAttributes", () => {
  test("sets several table styles in one undo step", () => {
    const editor = setup();
    cursorIn(editor, "a");
    expect(
      editor.execute("setTableAttributes", {
        borderStyle: "solid",
        borderColor: "hsl(0, 0%, 60%)",
        backgroundColor: "hsl(60, 75%, 60%)"
      })
    ).toBe(true);
    expect(tableAttrs(editor)).toMatchObject({
      borderStyle: "solid",
      borderColor: "hsl(0, 0%, 60%)",
      backgroundColor: "hsl(60, 75%, 60%)"
    });
    expect(editor.execute("undo")).toBe(true);
    expect(tableAttrs(editor)).toMatchObject({ borderStyle: null, backgroundColor: null });
    editor.destroy();
  });

  test("null removes a style", () => {
    const editor = setup();
    cursorIn(editor, "a");
    editor.execute("setTableAttributes", { backgroundColor: "red" });
    editor.execute("setTableAttributes", { backgroundColor: null });
    expect(tableAttrs(editor)["backgroundColor"]).toBeNull();
    expect(toHTML(editor)).toContain("<table>");
    editor.destroy();
  });

  test("refuses invalid values and unknown names, changing nothing", () => {
    const editor = setup();
    cursorIn(editor, "a");
    const before = editor.state.doc;
    for (const attributes of [
      { backgroundColor: "url(javascript:alert(1))" },
      { borderStyle: "solid", borderWidth: "expression(alert(1))" },
      { padding: "2px" },
      { onclick: "x" },
      {}
    ]) {
      expect(editor.execute("setTableAttributes", attributes as never)).toBe(false);
    }
    expect(editor.state.doc).toBe(before);
    editor.destroy();
  });

  test("returns false outside a table and without the styles option", () => {
    const editor = setup();
    fromHTML(editor, "<p>x</p>");
    expect(editor.can("setTableAttributes", { backgroundColor: "red" })).toBe(false);
    editor.destroy();

    const plain = setup([StarterKit, TableKit.configure({ figure: true })]);
    cursorIn(plain, "a");
    expect(plain.can("setTableAttributes", { backgroundColor: "red" })).toBe(false);
    plain.destroy();
  });
});

describe("setCellAttributes", () => {
  test("sets styles on the cell at the cursor", () => {
    const editor = setup();
    cursorIn(editor, "b");
    expect(
      editor.execute("setCellAttributes", {
        padding: "4px",
        verticalAlign: "top",
        textAlign: "right"
      })
    ).toBe(true);
    expect(cellAttrs(editor, "b")).toMatchObject({
      padding: "4px",
      verticalAlign: "top",
      textAlign: "right"
    });
    expect(cellAttrs(editor, "a")["padding"]).toBeNull();
    editor.destroy();
  });

  test("sets styles on every selected cell in one step", () => {
    const editor = setup();
    const { doc } = editor.state;
    editor.dispatchTransaction(
      editor.state.tr.setSelection(
        CellSelection.create(doc, cellPos(editor, "a"), cellPos(editor, "c"))
      )
    );
    expect(editor.execute("setCellAttributes", { backgroundColor: "#eee" })).toBe(true);
    expect(cellAttrs(editor, "a")["backgroundColor"]).toBe("#eee");
    expect(cellAttrs(editor, "c")["backgroundColor"]).toBe("#eee");
    expect(cellAttrs(editor, "b")["backgroundColor"]).toBeNull();
    editor.execute("undo");
    expect(cellAttrs(editor, "a")["backgroundColor"]).toBeNull();
    expect(cellAttrs(editor, "c")["backgroundColor"]).toBeNull();
    editor.destroy();
  });

  test("refuses invalid values", () => {
    const editor = setup();
    cursorIn(editor, "a");
    expect(editor.can("setCellAttributes", { verticalAlign: "sideways" })).toBe(false);
    expect(editor.can("setCellAttributes", { padding: "-2px" })).toBe(false);
    expect(editor.can("setCellAttributes", { width: "50%; color: red" })).toBe(false);
    editor.destroy();
  });
});
