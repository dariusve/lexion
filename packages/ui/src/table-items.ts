import { getAttributes } from "@lexion-rte/core";
import { CellSelection, writeTableStyles } from "@lexion-rte/starter-kit";

import { lexionToolbarIcons } from "./icons.js";
import {
  createButton,
  createField,
  createForm,
  editorState,
  lexionFormClassNames,
  runAndClose
} from "./popover-items.js";
import { ckeditorColorPalette, lexionColorPickerClassNames } from "./text-style-items.js";
import type {
  LexionToolbarDropdownOptionInput,
  LexionToolbarItemInput,
  LexionToolbarItemState,
  LexionToolbarPopoverContext
} from "./types.js";

type EditorState = NonNullable<ReturnType<typeof editorState>>;

// ---------------------------------------------------------------------------
// Insert table grid
// ---------------------------------------------------------------------------

export const lexionTableGridClassNames = {
  picker: "lexion-table-grid",
  grid: "lexion-table-grid__grid",
  cell: "lexion-table-grid__cell",
  cellHighlighted: "lexion-table-grid__cell--highlighted",
  status: "lexion-table-grid__status"
} as const;

export interface InsertTableLabels {
  readonly title: string;
  /** Accessible name of a grid cell, e.g. "3 × 4 table". */
  readonly size: (rows: number, cols: number) => string;
}

export const defaultInsertTableLabels: InsertTableLabels = {
  title: "Insert table",
  size: (rows, cols) => `${rows} × ${cols} table`
};

export interface InsertTableToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Largest table the grid offers. Default `10` × `10`. */
  readonly rows?: number;
  readonly cols?: number;
  /** Make the first row a header row. Default `true`. */
  readonly withHeaderRow?: boolean;
  readonly labels?: Partial<InsertTableLabels>;
}

/**
 * An "Insert table" button whose popover is a size grid: hover or arrow keys pick the size,
 * click or Enter inserts it (`insertTable({ rows, cols, withHeaderRow })`). Disabled inside a
 * table and without the `Table` extension.
 */
export const createInsertTableToolbarItem = (
  options: InsertTableToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels = { ...defaultInsertTableLabels, ...(options.labels ?? {}) };
  const maxRows = Math.max(1, Math.min(20, Math.floor(options.rows ?? 10)));
  const maxCols = Math.max(1, Math.min(20, Math.floor(options.cols ?? 10)));
  const withHeaderRow = options.withHeaderRow ?? true;
  return {
    id: options.id ?? "insert-table",
    iconClass: lexionToolbarIcons.insertTable,
    title: labels.title,
    ...(options.withLabel === false ? {} : { label: labels.title }),
    state: options.state ?? "enabled",
    command: "insertTable",
    args: [{ rows: 1, cols: 1, withHeaderRow }],
    popover: (context) => {
      const documentNode = context.toolbar.element.ownerDocument;
      const picker = documentNode.createElement("div");
      picker.className = lexionTableGridClassNames.picker;
      const grid = documentNode.createElement("div");
      grid.className = lexionTableGridClassNames.grid;
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", labels.title);
      grid.style.gridTemplateColumns = `repeat(${maxCols}, 16px)`;
      const status = documentNode.createElement("div");
      status.className = lexionTableGridClassNames.status;
      status.setAttribute("aria-hidden", "true");

      const cells: HTMLButtonElement[] = [];
      const highlight = (rows: number, cols: number): void => {
        cells.forEach((cell, index) => {
          const row = Math.floor(index / maxCols) + 1;
          const col = (index % maxCols) + 1;
          cell.classList.toggle(
            lexionTableGridClassNames.cellHighlighted,
            row <= rows && col <= cols
          );
        });
        status.textContent = `${rows} × ${cols}`;
      };
      for (let row = 1; row <= maxRows; row += 1) {
        for (let col = 1; col <= maxCols; col += 1) {
          const cell = documentNode.createElement("button");
          cell.type = "button";
          cell.className = lexionTableGridClassNames.cell;
          cell.tabIndex = row === 1 && col === 1 ? 0 : -1;
          cell.setAttribute("aria-label", labels.size(row, col));
          cell.dataset["rows"] = String(row);
          cell.dataset["cols"] = String(col);
          cell.addEventListener("mouseenter", () => highlight(row, col));
          cell.addEventListener("focus", () => highlight(row, col));
          cell.addEventListener("click", () =>
            runAndClose(context, "insertTable", { rows: row, cols: col, withHeaderRow })
          );
          cells.push(cell);
          grid.appendChild(cell);
        }
      }
      grid.addEventListener("keydown", (event) => {
        const index = cells.indexOf(event.target as HTMLButtonElement);
        if (index < 0) {
          return;
        }
        const row = Math.floor(index / maxCols);
        const col = index % maxCols;
        const moves: Readonly<Record<string, readonly [number, number]>> = {
          ArrowRight: [row, Math.min(maxCols - 1, col + 1)],
          ArrowLeft: [row, Math.max(0, col - 1)],
          ArrowDown: [Math.min(maxRows - 1, row + 1), col],
          ArrowUp: [Math.max(0, row - 1), col],
          Home: [0, 0],
          End: [maxRows - 1, maxCols - 1]
        };
        const target = moves[event.key];
        if (!target) {
          return;
        }
        event.preventDefault();
        const next = target[0] * maxCols + target[1];
        cells.forEach((cell, position) => {
          cell.tabIndex = position === next ? 0 : -1;
        });
        cells[next]?.focus();
      });
      highlight(1, 1);
      picker.append(grid, status);
      return {
        element: picker,
        label: labels.title,
        ...(cells[0] ? { initialFocus: cells[0] } : {})
      };
    }
  };
};

// ---------------------------------------------------------------------------
// Properties panels
// ---------------------------------------------------------------------------

/** CKEditor 5's palette as it writes table colors (`hsl(0, 0%, 60%)`, with spaces). */
export const ckeditorTableColorPalette = ckeditorColorPalette.map((entry) => ({
  ...entry,
  color: entry.color.replace(/,\s*/g, ", ")
}));

export const tableBorderStyles = [
  "none",
  "solid",
  "dotted",
  "dashed",
  "double",
  "groove",
  "ridge",
  "inset",
  "outset"
] as const;

export interface TablePropertiesLabels {
  readonly tableTitle: string;
  readonly cellTitle: string;
  readonly borderStyle: string;
  readonly borderColor: string;
  readonly borderWidth: string;
  readonly backgroundColor: string;
  readonly width: string;
  readonly height: string;
  readonly padding: string;
  readonly alignment: string;
  readonly textAlign: string;
  readonly verticalAlign: string;
  readonly default: string;
  readonly save: string;
  readonly cancel: string;
  readonly invalid: string;
  readonly failed: string;
  readonly options: Readonly<Record<string, string>>;
}

export const defaultTablePropertiesLabels: TablePropertiesLabels = {
  tableTitle: "Table properties",
  cellTitle: "Cell properties",
  borderStyle: "Border style",
  borderColor: "Border color",
  borderWidth: "Border width",
  backgroundColor: "Background color",
  width: "Width",
  height: "Height",
  padding: "Padding",
  alignment: "Table alignment",
  textAlign: "Horizontal text alignment",
  verticalAlign: "Vertical text alignment",
  default: "Default",
  save: "Save",
  cancel: "Cancel",
  invalid: "Check these values:",
  failed: "The properties could not be applied here.",
  options: {
    none: "None",
    solid: "Solid",
    dotted: "Dotted",
    dashed: "Dashed",
    double: "Double",
    groove: "Groove",
    ridge: "Ridge",
    inset: "Inset",
    outset: "Outset",
    center: "Center",
    blockLeft: "Left",
    blockRight: "Right",
    left: "Wrap text, left",
    right: "Wrap text, right",
    justify: "Justify",
    top: "Top",
    middle: "Middle",
    bottom: "Bottom"
  }
};

export interface TablePropertiesToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Swatches offered under color fields. Default `ckeditorTableColorPalette`. */
  readonly colors?: readonly { readonly color: string; readonly label: string }[];
  readonly labels?: Partial<TablePropertiesLabels>;
}

let selectCount = 0;

interface PanelField {
  readonly name: string;
  readonly label: string;
  readonly control: HTMLInputElement | HTMLSelectElement;
  /** Value when the panel opened: only changed fields are applied. */
  readonly initial: string;
  /** Whether a non-empty value is acceptable. */
  readonly isValid: (value: string) => boolean;
  /** Where it is applied: the table / cell style attributes, or the table figure. */
  readonly target: "style" | "figure";
}

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

/** A value is valid when the table style writer would write it. */
const styleValidator =
  (name: string) =>
  (value: string): boolean =>
    writeTableStyles({ [name]: value }) !== "";

const createSelect = (
  documentNode: Document,
  label: string,
  name: string,
  value: string,
  choices: readonly (readonly [value: string, label: string])[]
) => {
  selectCount += 1;
  const id = `lexion-popover-select-${selectCount}`;
  const wrapper = documentNode.createElement("div");
  wrapper.className = lexionFormClassNames.field;
  const labelElement = documentNode.createElement("label");
  labelElement.htmlFor = id;
  labelElement.textContent = label;
  const select = documentNode.createElement("select");
  select.id = id;
  select.name = name;
  select.className = lexionFormClassNames.input;
  for (const [optionValue, optionLabel] of choices) {
    const option = documentNode.createElement("option");
    option.value = optionValue;
    option.textContent = optionLabel;
    select.appendChild(option);
  }
  // An unknown stored value stays selectable, so opening and saving never changes it.
  if (!choices.some(([optionValue]) => optionValue === value)) {
    const option = documentNode.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  }
  select.value = value;
  wrapper.append(labelElement, select);
  return { wrapper, select };
};

/** A color text field with swatches that fill it in. */
const createColorField = (
  documentNode: Document,
  label: string,
  name: string,
  value: string,
  colors: readonly { readonly color: string; readonly label: string }[]
) => {
  const field = createField(documentNode, label, name, value, { placeholder: "#000000" });
  if (colors.length > 0) {
    const swatches = documentNode.createElement("div");
    swatches.className = lexionColorPickerClassNames.grid;
    swatches.setAttribute("role", "group");
    swatches.setAttribute("aria-label", label);
    swatches.style.gridTemplateColumns = `repeat(${Math.min(colors.length, 8)}, 20px)`;
    for (const entry of colors) {
      const swatch = documentNode.createElement("button");
      swatch.type = "button";
      swatch.className = lexionColorPickerClassNames.swatch;
      swatch.setAttribute("aria-label", `${label}: ${entry.label}`);
      swatch.title = entry.label;
      swatch.style.backgroundColor = entry.color;
      swatch.addEventListener("click", () => {
        field.input.value = entry.color;
        field.input.focus();
      });
      swatches.appendChild(swatch);
    }
    field.wrapper.appendChild(swatches);
  }
  return field;
};

const cellAttributesAt = (state: EditorState): Record<string, unknown> => {
  const cell = getAttributes(state, "table_cell");
  return Object.keys(cell).length > 0 ? cell : getAttributes(state, "table_header");
};

/**
 * Builds a properties form: fields prefilled from the selection; on Save, every changed
 * field is validated (invalid ones get `aria-invalid` and are listed in an announced error),
 * then applied in one `setTableAttributes` / `setCellAttributes` call (figure width, height
 * and alignment through `setTableFigureAttribute`).
 */
const propertiesPopover = (
  context: LexionToolbarPopoverContext,
  kind: "table" | "cell",
  options: TablePropertiesToolbarItemOptions,
  labels: TablePropertiesLabels
) => {
  const documentNode = context.toolbar.element.ownerDocument;
  const state = editorState(context.editor);
  const colors = options.colors ?? ckeditorTableColorPalette;
  const hasFigure = state?.schema.nodes["table_figure"] !== undefined && kind === "table";
  const attrs = state
    ? kind === "table"
      ? getAttributes(state, "table")
      : cellAttributesAt(state)
    : {};
  const figureAttrs = state && hasFigure ? getAttributes(state, "table_figure") : {};
  const option = (value: string): readonly [string, string] => [
    value,
    labels.options[value] ?? value
  ];
  const fields: PanelField[] = [];
  const { form, error, actions } = createForm(documentNode);

  const addText = (name: string, label: string, target: "style" | "figure", initial: string) => {
    const field = createField(documentNode, label, name, initial);
    fields.push({
      name,
      label,
      control: field.input,
      initial,
      isValid: styleValidator(name),
      target
    });
    form.appendChild(field.wrapper);
  };
  const addColor = (name: string, label: string) => {
    const initial = textOf(attrs[name]);
    const field = createColorField(documentNode, label, name, initial, colors);
    fields.push({
      name,
      label,
      control: field.input,
      initial,
      isValid: styleValidator(name),
      target: "style"
    });
    form.appendChild(field.wrapper);
  };
  const addSelect = (
    name: string,
    label: string,
    target: "style" | "figure",
    initial: string,
    values: readonly string[]
  ) => {
    const field = createSelect(documentNode, label, name, initial, [
      ["", labels.default],
      ...values.map(option)
    ]);
    fields.push({
      name,
      label,
      control: field.select,
      initial,
      isValid: target === "figure" ? () => true : styleValidator(name),
      target
    });
    form.appendChild(field.wrapper);
  };

  addSelect(
    "borderStyle",
    labels.borderStyle,
    "style",
    textOf(attrs["borderStyle"]),
    tableBorderStyles
  );
  addColor("borderColor", labels.borderColor);
  addText("borderWidth", labels.borderWidth, "style", textOf(attrs["borderWidth"]));
  addColor("backgroundColor", labels.backgroundColor);
  if (hasFigure) {
    addText("width", labels.width, "figure", textOf(figureAttrs["width"]));
    addText("height", labels.height, "figure", textOf(figureAttrs["height"]));
    addSelect("alignment", labels.alignment, "figure", textOf(figureAttrs["alignment"]), [
      "center",
      "blockLeft",
      "blockRight",
      "left",
      "right"
    ]);
  } else {
    addText("width", labels.width, "style", textOf(attrs["width"]));
    addText("height", labels.height, "style", textOf(attrs["height"]));
  }
  if (kind === "cell") {
    addText("padding", labels.padding, "style", textOf(attrs["padding"]));
    addSelect("textAlign", labels.textAlign, "style", textOf(attrs["textAlign"]), [
      "left",
      "center",
      "right",
      "justify"
    ]);
    addSelect("verticalAlign", labels.verticalAlign, "style", textOf(attrs["verticalAlign"]), [
      "top",
      "middle",
      "bottom"
    ]);
  }

  form.append(error, actions);
  actions.append(
    createButton(documentNode, labels.save, "submit", true),
    (() => {
      const cancel = createButton(documentNode, labels.cancel, "button");
      cancel.addEventListener("click", () => context.close());
      return cancel;
    })()
  );

  const showErrors = (invalid: readonly PanelField[], message: string | null): void => {
    for (const field of fields) {
      const bad = invalid.includes(field);
      if (bad) {
        field.control.setAttribute("aria-invalid", "true");
        field.control.setAttribute("aria-describedby", error.id);
      } else {
        field.control.removeAttribute("aria-invalid");
        field.control.removeAttribute("aria-describedby");
      }
    }
    error.textContent = message ?? "";
    error.hidden = message === null;
    invalid[0]?.control.focus();
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const changed = fields.filter((field) => field.control.value.trim() !== field.initial);
    const invalid = changed.filter((field) => {
      const value = field.control.value.trim();
      return value !== "" && !field.isValid(value);
    });
    if (invalid.length > 0) {
      showErrors(invalid, `${labels.invalid} ${invalid.map((field) => field.label).join(", ")}.`);
      return;
    }
    showErrors([], null);
    if (changed.length === 0) {
      context.close();
      return;
    }
    const valueOf = (field: PanelField): string | null => field.control.value.trim() || null;
    const styles = Object.fromEntries(
      changed
        .filter((field) => field.target === "style")
        .map((field) => [field.name, valueOf(field)])
    );
    const editor = context.editor;
    let ok = true;
    if (Object.keys(styles).length > 0) {
      ok =
        editor?.execute(kind === "table" ? "setTableAttributes" : "setCellAttributes", styles) ??
        false;
    }
    for (const field of changed.filter((entry) => entry.target === "figure")) {
      const name = field.name as "width" | "height" | "alignment";
      ok = ok && (editor?.execute("setTableFigureAttribute", name, valueOf(field)) ?? false);
    }
    if (!ok) {
      showErrors([], labels.failed);
      return;
    }
    context.close({ returnFocus: false });
    editor?.focus?.();
  });

  const first = fields[0]?.control;
  return {
    element: form,
    label: kind === "table" ? labels.tableTitle : labels.cellTitle,
    ...(first ? { initialFocus: first } : {})
  };
};

/**
 * A "Table properties" button: border style, color and width, background color, width,
 * height and (with `TableFigure`) alignment of the table at the selection. Needs `TableKit`
 * with `styles: true`; disabled outside a table.
 */
export const createTablePropertiesToolbarItem = (
  options: TablePropertiesToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels = { ...defaultTablePropertiesLabels, ...(options.labels ?? {}) };
  return {
    id: options.id ?? "table-properties",
    iconClass: lexionToolbarIcons.tableProperties,
    title: labels.tableTitle,
    ...(options.withLabel === false ? {} : { label: labels.tableTitle }),
    state: options.state ?? "enabled",
    command: "setTableAttributes",
    args: [{ backgroundColor: null }],
    popover: (context) => propertiesPopover(context, "table", options, labels)
  };
};

/**
 * A "Cell properties" button: border, background, width, height, padding and text
 * alignment of the selected cells. Needs `TableKit` with `styles: true`; disabled outside a
 * table.
 */
export const createCellPropertiesToolbarItem = (
  options: TablePropertiesToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels = { ...defaultTablePropertiesLabels, ...(options.labels ?? {}) };
  return {
    id: options.id ?? "cell-properties",
    iconClass: lexionToolbarIcons.cellProperties,
    title: labels.cellTitle,
    ...(options.withLabel === false ? {} : { label: labels.cellTitle }),
    state: options.state ?? "enabled",
    command: "setCellAttributes",
    args: [{ backgroundColor: null }],
    popover: (context) => propertiesPopover(context, "cell", options, labels)
  };
};

// ---------------------------------------------------------------------------
// Contextual table toolbar
// ---------------------------------------------------------------------------

export interface TableContextToolbarOptions extends TablePropertiesToolbarItemOptions {
  readonly withLabels?: boolean;
  /** Include the caption toggle (needs `TableFigure` / `TableCaption`). Default `true`. */
  readonly caption?: boolean;
  /** Include the properties panels (need `styles: true`). Default `true`. */
  readonly properties?: boolean;
  readonly contextLabels?: Partial<Readonly<Record<TableContextLabelKey, string>>>;
}

type TableContextLabelKey =
  | "column"
  | "row"
  | "merge"
  | "addColumnBefore"
  | "addColumnAfter"
  | "deleteColumn"
  | "headerColumn"
  | "addRowBefore"
  | "addRowAfter"
  | "deleteRow"
  | "headerRow"
  | "mergeCells"
  | "splitCell"
  | "caption"
  | "deleteTable";

const defaultContextLabels: Readonly<Record<TableContextLabelKey, string>> = {
  column: "Column",
  row: "Row",
  merge: "Merge cells",
  addColumnBefore: "Insert column left",
  addColumnAfter: "Insert column right",
  deleteColumn: "Delete column",
  headerColumn: "Header column",
  addRowBefore: "Insert row above",
  addRowAfter: "Insert row below",
  deleteRow: "Delete row",
  headerRow: "Header row",
  mergeCells: "Merge cells",
  splitCell: "Split cell",
  caption: "Toggle caption",
  deleteTable: "Delete table"
};

/**
 * The items of CKEditor 5's table toolbar: Column, Row and Merge menus, table and cell
 * properties, caption toggle and delete. Show them while the cursor is in a table, e.g. in a
 * `BubbleMenu` with `tableMenuShouldShow`. Options the selection does not allow are disabled.
 */
export const createTableContextToolbarItems = (
  options: TableContextToolbarOptions = {}
): readonly LexionToolbarItemInput[] => {
  const state = options.state ?? "enabled";
  const withLabels = options.withLabels ?? false;
  const text = { ...defaultContextLabels, ...(options.contextLabels ?? {}) };
  const option = (
    id: string,
    iconClass: string,
    command: string,
    label: string
  ): LexionToolbarDropdownOptionInput => ({ id, iconClass, command, label, title: label, state });
  const menu = (
    id: string,
    iconClass: string,
    label: string,
    items: readonly LexionToolbarDropdownOptionInput[]
  ): LexionToolbarItemInput => ({
    id,
    iconClass,
    title: label,
    ...(withLabels ? { label } : {}),
    state,
    items
  });
  return [
    menu("table-column", lexionToolbarIcons.addColumnAfter, text.column, [
      option(
        "header-column",
        lexionToolbarIcons.toggleHeaderColumn,
        "toggleHeaderColumn",
        text.headerColumn
      ),
      option(
        "add-column-before",
        lexionToolbarIcons.addColumnBefore,
        "addColumnBefore",
        text.addColumnBefore
      ),
      option(
        "add-column-after",
        lexionToolbarIcons.addColumnAfter,
        "addColumnAfter",
        text.addColumnAfter
      ),
      option("delete-column", lexionToolbarIcons.deleteColumn, "deleteColumn", text.deleteColumn)
    ]),
    menu("table-row", lexionToolbarIcons.addRowAfter, text.row, [
      option("header-row", lexionToolbarIcons.toggleHeaderRow, "toggleHeaderRow", text.headerRow),
      option("add-row-before", lexionToolbarIcons.addRowBefore, "addRowBefore", text.addRowBefore),
      option("add-row-after", lexionToolbarIcons.addRowAfter, "addRowAfter", text.addRowAfter),
      option("delete-row", lexionToolbarIcons.deleteRow, "deleteRow", text.deleteRow)
    ]),
    menu("table-merge", lexionToolbarIcons.mergeCells, text.merge, [
      option("merge-cells", lexionToolbarIcons.mergeCells, "mergeCells", text.mergeCells),
      option("split-cell", lexionToolbarIcons.splitCell, "splitCell", text.splitCell)
    ]),
    ...(options.properties === false
      ? []
      : [
          createTablePropertiesToolbarItem({ ...options, state, withLabel: withLabels }),
          createCellPropertiesToolbarItem({ ...options, state, withLabel: withLabels })
        ]),
    ...(options.caption === false
      ? []
      : [
          {
            id: "table-caption",
            iconClass: lexionToolbarIcons.caption,
            command: "toggleTableCaption",
            title: text.caption,
            ...(withLabels ? { label: text.caption } : {}),
            state
          }
        ]),
    {
      id: "delete-table",
      iconClass: lexionToolbarIcons.deleteTable,
      command: "deleteTable",
      title: text.deleteTable,
      ...(withLabels ? { label: text.deleteTable } : {}),
      state
    }
  ];
};

/**
 * `shouldShow` for a `BubbleMenu` holding the table toolbar: the selection is in a table of
 * an editable view. Unlike the default it does not need editor focus, so the menu stays while
 * a properties panel is open.
 */
export const tableMenuShouldShow = ({
  view,
  state
}: {
  readonly view: { readonly editable: boolean };
  readonly state: EditorState;
}): boolean => {
  if (!view.editable) {
    return false;
  }
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.spec["tableRole"] === "table") {
      return true;
    }
  }
  return state.selection instanceof CellSelection;
};

export const lexionTableGridStyles = `
.${lexionTableGridClassNames.grid} {
  display: grid;
  gap: 2px;
}

.${lexionTableGridClassNames.cell} {
  width: 16px;
  height: 16px;
  padding: 0;
  border: 1px solid #c6cfda;
  background: #ffffff;
  cursor: pointer;
}

.${lexionTableGridClassNames.cellHighlighted} {
  border-color: #1d4ed8;
  background: #dbeafe;
}

.${lexionTableGridClassNames.cell}:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 1px;
}

.${lexionTableGridClassNames.status} {
  margin-top: 6px;
  text-align: center;
  font-size: 12px;
}
`;
