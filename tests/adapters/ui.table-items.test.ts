import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import { StarterKit, TableKit } from "@lexion-rte/starter-kit";
import { fromHTML } from "@lexion-rte/tools";
import {
  createCellPropertiesToolbarItem,
  createInsertTableToolbarItem,
  createLexionToolbar,
  createTableContextToolbarItems,
  createTablePropertiesToolbarItem,
  lexionTableGridClassNames,
  lexionToolbarAppearance,
  tableMenuShouldShow,
  type LexionToolbar,
  type LexionToolbarItemInput
} from "@lexion-rte/ui";

const tableHTML =
  '<p>before</p><figure class="table" style="width: 50%"><table style="border-style: solid"><tbody><tr><td>a</td><td>b</td></tr><tr><td style="padding: 2px">c</td><td>d</td></tr></tbody></table></figure>';

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const setup = (
  items: readonly LexionToolbarItemInput[],
  extensions: LexionExtension[] = [
    StarterKit.configure({ trailingNode: false }),
    TableKit.configure({ styles: true, figure: true })
  ]
): { editor: LexionEditor; host: HTMLElement; toolbar: LexionToolbar } => {
  const editor = new LexionEditor({ extensions });
  fromHTML(editor, tableHTML);
  const host = document.createElement("div");
  document.body.appendChild(host);
  const toolbar = createLexionToolbar({ element: host, editor, items });
  cleanups.push(() => {
    toolbar.destroy();
    editor.destroy();
  });
  return { editor, host, toolbar };
};

const textPos = (editor: LexionEditor, text: string): number => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text === text) found = pos;
  });
  return found;
};
const cursorIn = (editor: LexionEditor, text: string): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, textPos(editor, text)))
  );
};
const nodeAttrs = (editor: LexionEditor, type: string, index = 0): Record<string, unknown> => {
  const found: Record<string, unknown>[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === type) found.push(node.attrs);
  });
  return found[index] ?? {};
};
const tables = (editor: LexionEditor): { rows: number; cols: number; header: boolean }[] => {
  const found: { rows: number; cols: number; header: boolean }[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "table") {
      found.push({
        rows: node.childCount,
        cols: node.firstChild?.childCount ?? 0,
        header: node.firstChild?.firstChild?.type.name === "table_header"
      });
    }
  });
  return found;
};

const button = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.itemIdAttribute}="${id}"]`
  );
  if (!element) throw new Error(`Missing toolbar button: ${id}`);
  return element;
};
const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
const control = (name: string): HTMLInputElement | HTMLSelectElement => {
  const element = dialog()?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`);
  if (!element) throw new Error(`Missing field: ${name}`);
  return element;
};
const submit = (): void => {
  dialog()
    ?.querySelector("form")
    ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
};
const key = (element: Element, name: string): void => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
};

describe("insert table grid", () => {
  test("inserts the size chosen with the keyboard, with a header row by default", () => {
    const { editor, host, toolbar } = setup([createInsertTableToolbarItem()]);
    cursorIn(editor, "before");
    button(host, "insert-table").click();
    const cells = dialog()?.querySelectorAll<HTMLButtonElement>(
      `.${lexionTableGridClassNames.cell}`
    );
    expect(cells).toHaveLength(100);
    const first = cells?.[0];
    expect(document.activeElement).toBe(first);
    expect(first?.getAttribute("aria-label")).toBe("1 × 1 table");
    key(first as Element, "ArrowRight");
    key(document.activeElement as Element, "ArrowRight");
    key(document.activeElement as Element, "ArrowDown");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("2 × 3 table");
    expect(
      dialog()?.querySelectorAll(`.${lexionTableGridClassNames.cellHighlighted}`)
    ).toHaveLength(6);
    (document.activeElement as HTMLButtonElement).click();
    expect(toolbar.openPopoverId).toBeNull();
    expect(tables(editor)).toContainEqual({ rows: 2, cols: 3, header: true });
  });

  test("withHeaderRow: false inserts plain rows; the grid size is configurable", () => {
    const { editor, host } = setup([
      createInsertTableToolbarItem({ withHeaderRow: false, rows: 4, cols: 5 })
    ]);
    cursorIn(editor, "before");
    button(host, "insert-table").click();
    const cells = dialog()?.querySelectorAll<HTMLButtonElement>(
      `.${lexionTableGridClassNames.cell}`
    );
    expect(cells).toHaveLength(20);
    cells?.[cells.length - 1]?.click();
    expect(tables(editor)).toContainEqual({ rows: 4, cols: 5, header: false });
  });

  test("is disabled inside a table", () => {
    const { editor, host } = setup([createInsertTableToolbarItem()]);
    cursorIn(editor, "a");
    expect(button(host, "insert-table").disabled).toBe(true);
    cursorIn(editor, "before");
    expect(button(host, "insert-table").disabled).toBe(false);
  });
});

describe("table properties panel", () => {
  test("is prefilled and applies only changed values", () => {
    const { editor, host, toolbar } = setup([createTablePropertiesToolbarItem()]);
    cursorIn(editor, "a");
    button(host, "table-properties").click();
    expect(dialog()?.getAttribute("aria-label")).toBe("Table properties");
    expect(control("borderStyle").value).toBe("solid");
    expect(control("width").value).toBe("50%");
    expect(document.activeElement).toBe(control("borderStyle"));

    control("borderColor").value = "hsl(0, 0%, 60%)";
    control("alignment").value = "blockRight";
    submit();
    expect(toolbar.openPopoverId).toBeNull();
    expect(nodeAttrs(editor, "table")).toMatchObject({
      borderStyle: "solid",
      borderColor: "hsl(0, 0%, 60%)"
    });
    expect(nodeAttrs(editor, "table_figure")).toMatchObject({
      width: "50%",
      alignment: "blockRight"
    });
  });

  test("swatches fill a color field in CKEditor's table format", () => {
    const { editor, host } = setup([createTablePropertiesToolbarItem()]);
    cursorIn(editor, "a");
    button(host, "table-properties").click();
    dialog()
      ?.querySelector<HTMLButtonElement>('button[aria-label="Background color: Grey"]')
      ?.click();
    expect(control("backgroundColor").value).toBe("hsl(0, 0%, 60%)");
    submit();
    expect(nodeAttrs(editor, "table")["backgroundColor"]).toBe("hsl(0, 0%, 60%)");
  });

  test("an emptied field removes the value", () => {
    const { editor, host } = setup([createTablePropertiesToolbarItem()]);
    cursorIn(editor, "a");
    button(host, "table-properties").click();
    control("borderStyle").value = "";
    control("width").value = "";
    submit();
    expect(nodeAttrs(editor, "table")["borderStyle"]).toBeNull();
    expect(nodeAttrs(editor, "table_figure")["width"]).toBeNull();
  });

  test("refuses invalid values, marks the fields and changes nothing", () => {
    const { editor, host, toolbar } = setup([createTablePropertiesToolbarItem()]);
    cursorIn(editor, "a");
    const before = editor.state.doc;
    button(host, "table-properties").click();
    control("borderWidth").value = "expression(alert(1))";
    control("backgroundColor").value = "url(x)";
    submit();
    expect(toolbar.openPopoverId).toBe("table-properties");
    expect(control("borderWidth").getAttribute("aria-invalid")).toBe("true");
    expect(control("backgroundColor").getAttribute("aria-invalid")).toBe("true");
    expect(control("borderStyle").hasAttribute("aria-invalid")).toBe(false);
    const alert = dialog()?.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe("Check these values: Border width, Background color.");
    expect(document.activeElement).toBe(control("borderWidth"));
    expect(editor.state.doc).toBe(before);
  });

  test("without a figure, width and height are table styles and alignment is not offered", () => {
    const { editor, host } = setup(
      [createTablePropertiesToolbarItem()],
      [StarterKit.configure({ trailingNode: false }), TableKit.configure({ styles: true })]
    );
    cursorIn(editor, "a");
    button(host, "table-properties").click();
    expect(dialog()?.querySelector('[name="alignment"]')).toBeNull();
    control("width").value = "400px";
    submit();
    expect(nodeAttrs(editor, "table")["width"]).toBe("400px");
  });

  test("is disabled outside a table and without the styles option", () => {
    const { editor, host } = setup([createTablePropertiesToolbarItem()]);
    cursorIn(editor, "before");
    expect(button(host, "table-properties").disabled).toBe(true);

    const plain = setup(
      [createTablePropertiesToolbarItem({ id: "plain-properties" })],
      [StarterKit, TableKit]
    );
    cursorIn(plain.editor, "a");
    expect(button(plain.host, "plain-properties").disabled).toBe(true);
  });
});

describe("cell properties panel", () => {
  test("is prefilled from the cell and sets cell styles", () => {
    const { editor, host } = setup([createCellPropertiesToolbarItem()]);
    cursorIn(editor, "c");
    button(host, "cell-properties").click();
    expect(dialog()?.getAttribute("aria-label")).toBe("Cell properties");
    expect(control("padding").value).toBe("2px");
    control("verticalAlign").value = "middle";
    control("textAlign").value = "center";
    submit();
    expect(nodeAttrs(editor, "table_cell", 2)).toMatchObject({
      padding: "2px",
      verticalAlign: "middle",
      textAlign: "center"
    });
    expect(nodeAttrs(editor, "table_cell", 0)["verticalAlign"]).toBeNull();
  });
});

describe("table context toolbar", () => {
  test("has the column, row and merge menus, properties, caption and delete", () => {
    const { editor, host } = setup(createTableContextToolbarItems());
    cursorIn(editor, "a");
    for (const id of [
      "table-column",
      "table-row",
      "table-merge",
      "table-properties",
      "cell-properties",
      "table-caption",
      "delete-table"
    ]) {
      expect(button(host, id).disabled, id).toBe(false);
    }
    const merge = host.querySelector<HTMLButtonElement>(
      `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}="merge-cells"]`
    );
    expect(merge?.disabled).toBe(true);

    button(host, "table-row").click();
    host
      .querySelector<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}="add-row-after"]`
      )
      ?.click();
    expect(tables(editor)[0]?.rows).toBe(3);

    button(host, "table-caption").click();
    let captions = 0;
    editor.state.doc.descendants((node) => {
      if (node.type.name === "table_caption") captions += 1;
    });
    expect(captions).toBe(1);
  });

  test("tableMenuShouldShow is true in a table of an editable view", () => {
    const { editor } = setup([]);
    cursorIn(editor, "a");
    expect(tableMenuShouldShow({ view: { editable: true }, state: editor.state })).toBe(true);
    expect(tableMenuShouldShow({ view: { editable: false }, state: editor.state })).toBe(false);
    cursorIn(editor, "before");
    expect(tableMenuShouldShow({ view: { editable: true }, state: editor.state })).toBe(false);
  });
});
