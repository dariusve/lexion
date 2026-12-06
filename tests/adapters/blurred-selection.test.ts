import { afterEach, describe, expect, test } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { BlurredSelection, CellSelection, StarterKit, TableKit } from "@lexion-rte/starter-kit";
import {
  createLexionToolbar,
  createLinkToolbarItem,
  lexionToolbarAppearance
} from "@lexion-rte/ui";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";

const doc: JSONDocument = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "hello world" }] },
    { type: "horizontal_rule" },
    { type: "paragraph", content: [{ type: "text", text: "end" }] }
  ]
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const mount = (
  extensions: readonly LexionExtension[] = [BlurredSelection],
  content: JSONDocument = doc
): { editor: LexionEditor; web: LexionWebEditor; element: HTMLElement; dom: HTMLElement } => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const editor = new LexionEditor({
    doc: content,
    extensions: [StarterKit.configure({ trailingNode: false }), ...extensions]
  });
  const web = createLexionWebEditor({ element, editor });
  cleanups.push(() => {
    web.destroy();
    editor.destroy();
  });
  return { editor, web, element, dom: element.querySelector<HTMLElement>(".ProseMirror")! };
};

const select = (editor: LexionEditor, from: number, to = from): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))
  );
};

const focus = (dom: HTMLElement) => dom.dispatchEvent(new FocusEvent("focus"));
const blur = (dom: HTMLElement) => dom.dispatchEvent(new FocusEvent("blur"));
const highlighted = (dom: HTMLElement): string =>
  Array.from(dom.querySelectorAll(".lexion-blurred-selection"))
    .map((element) => element.textContent)
    .join("|");

describe("BlurredSelection", () => {
  test("highlights the selected text while the editor is blurred", () => {
    const { editor, dom } = mount();
    focus(dom);
    select(editor, 7, 12); // "world"
    expect(highlighted(dom)).toBe("");

    blur(dom);
    expect(highlighted(dom)).toBe("world");
    // The selection itself is unchanged.
    expect(editor.state.selection.from).toBe(7);
    expect(editor.state.selection.to).toBe(12);

    focus(dom);
    expect(highlighted(dom)).toBe("");
  });

  test("nothing for a cursor, a selected node, or before the first blur", () => {
    const { editor, dom } = mount();
    select(editor, 7, 12);
    expect(highlighted(dom)).toBe("");

    focus(dom);
    select(editor, 3);
    blur(dom);
    expect(highlighted(dom)).toBe("");

    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 13))
    );
    expect(dom.querySelector(".lexion-blurred-selection")).toBeNull();
  });

  test("highlights selected table cells", () => {
    const table: JSONDocument = {
      type: "doc",
      content: [
        {
          type: "table",
          content: [1, 2].map((row) => ({
            type: "table_row",
            content: ["a", "b"].map((col) => ({
              type: "table_cell",
              content: [{ type: "paragraph", content: [{ type: "text", text: `${col}${row}` }] }]
            }))
          }))
        }
      ]
    };
    const { editor, dom } = mount([TableKit, BlurredSelection], table);
    focus(dom);
    // The first cell starts at 2; select from it to the second cell of row one.
    const first = 2;
    const second = first + editor.doc.child(0).child(0).child(0).nodeSize;
    editor.dispatchTransaction(
      editor.state.tr.setSelection(CellSelection.create(editor.state.doc, first, second))
    );
    blur(dom);
    const cells = Array.from(dom.querySelectorAll("td.lexion-blurred-selection")).map(
      (cell) => cell.textContent
    );
    expect(cells).toEqual(["a1", "b1"]);
  });

  test("focus changes are not undo steps; className is configurable", () => {
    const { editor, dom } = mount([BlurredSelection.configure({ className: "kept" })]);
    focus(dom);
    select(editor, 1, 6);
    blur(dom);
    expect(dom.querySelector(".kept")?.textContent).toBe("hello");
    expect(editor.can("undo")).toBe(false);
  });

  test("the web stylesheet styles it", () => {
    mount();
    const styles = document.getElementById("lexion-web-editor-styles")?.textContent ?? "";
    expect(styles).toContain(".lexion-blurred-selection");
    expect(styles).toContain("--lexion-blurred-selection-color");
  });
});

describe("toolbar popovers keep the selection", () => {
  test("a link popover applies to the selection made before its input took focus", () => {
    const { editor, web, dom } = mount();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const toolbar = createLexionToolbar({
      element: host,
      editor: web,
      items: [createLinkToolbarItem()]
    });
    cleanups.push(() => toolbar.destroy());

    focus(dom);
    select(editor, 7, 12);
    host
      .querySelector<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.itemIdAttribute}="link"]`
      )!
      .click();
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input[name="href"]')!;
    // The popover's field has focus now; the editor shows what will be linked.
    blur(dom);
    expect(highlighted(dom)).toBe("world");

    input.value = "example.com";
    document
      .querySelector('[role="dialog"] form')!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));

    const linked: string[] = [];
    editor.doc.descendants((node) => {
      if (node.isText && node.marks.some((mark) => mark.type.name === "link")) {
        linked.push(node.text ?? "");
      }
    });
    expect(linked).toEqual(["world"]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
