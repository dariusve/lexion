import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor } from "@lexion-rte/core";
import { StarterKit, TableKit } from "@lexion-rte/starter-kit";
import { fromHTML } from "@lexion-rte/tools";
import {
  createInsertTableToolbarItem,
  createLexionToolbar,
  createTablePropertiesToolbarItem,
  injectLexionToolbarStyles,
  lexionColorPickerStyles,
  lexionTableGridStyles,
  lexionToolbarAppearance,
  lexionToolbarBaseStyles,
  lexionToolbarStyles
} from "@lexion-rte/ui";

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

let current: LexionEditor | null = null;

const setup = (): HTMLElement => {
  const editor = new LexionEditor({
    extensions: [
      StarterKit.configure({ trailingNode: false }),
      TableKit.configure({ styles: true })
    ]
  });
  fromHTML(editor, "<p>before</p><table><tbody><tr><td>cell</td></tr></tbody></table>");
  current = editor;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const toolbar = createLexionToolbar({
    element: host,
    editor,
    items: [createInsertTableToolbarItem(), createTablePropertiesToolbarItem()]
  });
  cleanups.push(() => {
    toolbar.destroy();
    editor.destroy();
  });
  return host;
};

/** Puts the cursor in `text` (the paragraph for "insert-table", the cell for properties). */
const open = (host: HTMLElement, id: string): void => {
  const editor = current as LexionEditor;
  const text = id === "insert-table" ? "before" : "cell";
  let position = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === text) position = pos;
  });
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, position))
  );
  const button = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.itemIdAttribute}="${id}"]`
  );
  expect(button?.disabled).toBe(false);
  button?.click();
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  // Close it again, so the next click opens it.
  button?.click();
};

const styleIds = (root: ParentNode = document.head): string[] =>
  Array.from(root.querySelectorAll("style")).map((style) => style.id);

describe("picker styles", () => {
  // First: until `injectLexionToolbarStyles()` runs for this document, nothing is injected.
  test("pickers add no styles to a page that ships the CSS itself", () => {
    const host = setup();
    open(host, "insert-table");
    open(host, "table-properties");
    expect(styleIds()).toEqual([]);
  });

  test("the injected stylesheet has the base styles; pickers add theirs once, when used", () => {
    expect(lexionToolbarStyles.startsWith(lexionToolbarBaseStyles)).toBe(true);
    expect(lexionToolbarStyles).toContain(lexionTableGridStyles);
    expect(lexionToolbarBaseStyles).not.toContain(lexionTableGridStyles);
    expect(lexionToolbarBaseStyles).not.toContain(lexionColorPickerStyles);

    const style = injectLexionToolbarStyles();
    expect(style.textContent).toBe(lexionToolbarBaseStyles);
    const host = setup();
    expect(styleIds()).toEqual(["lexion-toolbar-ui-styles"]);

    open(host, "insert-table");
    open(host, "insert-table");
    expect(styleIds()).toEqual(["lexion-toolbar-ui-styles", "lexion-toolbar-ui-styles-table"]);
    expect(document.getElementById("lexion-toolbar-ui-styles-table")?.textContent).toBe(
      lexionTableGridStyles
    );

    // Table properties also use the color picker's swatches.
    open(host, "table-properties");
    expect(styleIds()).toEqual([
      "lexion-toolbar-ui-styles",
      "lexion-toolbar-ui-styles-table",
      "lexion-toolbar-ui-styles-color-picker"
    ]);
  });

  test("picker styles go where the toolbar styles were injected", () => {
    const target = document.createElement("div");
    document.body.appendChild(target);
    injectLexionToolbarStyles({ target });
    const host = setup();
    open(host, "insert-table");
    expect(styleIds(target)).toEqual([
      "lexion-toolbar-ui-styles",
      "lexion-toolbar-ui-styles-table"
    ]);
  });
});
