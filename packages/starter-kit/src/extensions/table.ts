import type { DOMOutputSpec, Node as DocNode, NodeSpec, NodeType, Schema } from "prosemirror-model";
import { TextSelection, type Command, type Transaction } from "prosemirror-state";
import {
  CellSelection,
  TableMap,
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  columnResizing,
  deleteColumn,
  deleteRow,
  deleteTable,
  fixTables,
  goToNextCell,
  isInTable,
  selectionCell,
  mergeCells,
  selectedRect,
  setCellAttr,
  splitCell,
  tableEditing,
  tableNodes,
  TableView,
  toggleHeader,
  toggleHeaderCell,
  type CellAttributes,
  type TableNodes
} from "prosemirror-tables";
import { Extension, Node, type CommandHandler, type LexionExtension } from "@lexion-rte/core";

import {
  asEditorCommand,
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { TableCaption, TableFigure, findTableContext } from "./table-figure.js";
import {
  readTableStyles,
  tableStyleAttributeNames,
  writeTableStyles,
  type TableCellStyleAttributes,
  type TableStyleAttributes
} from "./table-styles.js";
import { cssValueRules, isSafeCssValue, parseStyle } from "@lexion-rte/core";

/**
 * Table node specs from `prosemirror-tables`: `table`, `table_row`, `table_cell`,
 * `table_header`. Cells hold `block+` and have `colspan`, `rowspan` and `colwidth`.
 */
export const tableNodeSpecs: TableNodes = tableNodes({
  tableGroup: "block",
  cellContent: "block+",
  cellAttributes: {}
});

/**
 * How tables are read from and written to HTML. Every option is off by default; with all of
 * them off the schema is the same as `tableNodeSpecs`. Use the same values for `Table`,
 * `TableHeader` and `TableCell` (or set them once on `TableKit`), and in every editor and
 * server that reads the same documents.
 */
export interface TableContentOptions {
  /**
   * Keep table and cell styles as attributes: on tables `backgroundColor`, `borderColor`,
   * `borderStyle`, `borderWidth`, `width`, `height`; on cells also `padding`, `textAlign`,
   * `verticalAlign`. Borders and padding are one value or a value per side
   * (`{ top, right, bottom, left }`). Read from the `style` attribute; every value is
   * checked with `isSafeCssValue` and a per-property rule. Default `false`.
   */
  readonly styles: boolean;
  /** Keep `scope` (`row`, `col`, `rowgroup`, `colgroup`) on cells. Default `false`. */
  readonly scope: boolean;
  /** Write leading rows made only of header cells in `<thead>`. Default `false`. */
  readonly headerRowsInThead: boolean;
  /**
   * Write a cell that holds one paragraph without attributes as `<td>text</td>` instead of
   * `<td><p>text</p></td>`, as CKEditor does. Reading accepts both. Default `false`.
   */
  readonly bareCellParagraphs: boolean;
  /**
   * Keep `<colgroup>` column widths (`<col style="width: 30%">`, px or %) as the table's
   * `columnWidths` attribute and write them back, with the `ck-table-resized` class that
   * CKEditor's content CSS uses for fixed column widths. Default `false`.
   */
  readonly columnWidths: boolean;
}

const defaultContentOptions: TableContentOptions = {
  styles: false,
  scope: false,
  headerRowsInThead: false,
  bareCellParagraphs: false,
  columnWidths: false
};

/** Class written on tables with `columnWidths`, as CKEditor does. */
export const resizedTableClass = "ck-table-resized";

const isColumnWidth = (value: unknown): value is string =>
  isSafeCssValue(value) &&
  cssValueRules.length(value.trim()) &&
  !value.trim().startsWith("-") &&
  value.trim() !== "0";

/** Widths of the `<col>`s in a table's `<colgroup>`s (`span` repeats); `null` if any lacks one. */
const readColumnWidths = (table: HTMLElement): string[] | null => {
  const widths: string[] = [];
  for (const group of Array.from(table.children)) {
    if (group.tagName.toLowerCase() !== "colgroup") {
      continue;
    }
    for (const col of Array.from(group.children)) {
      if (col.tagName.toLowerCase() !== "col") {
        continue;
      }
      const style = parseStyle(col.getAttribute("style"));
      const width =
        [...style].reverse().find(([property]) => property === "width")?.[1] ??
        col.getAttribute("width");
      if (!isColumnWidth(width)) {
        return null;
      }
      const span = Math.min(Math.max(Number(col.getAttribute("span")) || 1, 1), 1000);
      for (let index = 0; index < span; index += 1) {
        widths.push(width.trim());
      }
    }
  }
  return widths.length > 0 ? widths : null;
};

/** The valid widths of a `columnWidths` attribute, or `null`. */
const columnWidthsOf = (value: unknown): string[] | null =>
  Array.isArray(value) && value.length > 0 && value.every(isColumnWidth) ? value : null;

const scopes = ["row", "col", "rowgroup", "colgroup"];

/** Parsed styles per element, so each cell's `style` is read once, not once per attribute. */
const parsedStyles = new WeakMap<object, ReturnType<typeof readTableStyles>>();
const stylesOf = (dom: HTMLElement, cell: boolean): ReturnType<typeof readTableStyles> => {
  let styles = parsedStyles.get(dom);
  if (!styles) {
    styles = readTableStyles(dom.getAttribute("style"), cell);
    parsedStyles.set(dom, styles);
  }
  return styles;
};

/** Adds `style` (from the node's style attributes) to the attributes of a `toDOM` array. */
const withStyle = (output: DOMOutputSpec, style: string): DOMOutputSpec => {
  if (!style || !Array.isArray(output)) {
    return output;
  }
  const [tag, attrs, ...rest] = output as unknown as [
    string,
    Record<string, unknown>,
    ...unknown[]
  ];
  return [tag, { ...attrs, style }, ...rest] as unknown as DOMOutputSpec;
};

/**
 * Table node specs for `options` (see `TableContentOptions`). Without options this returns
 * `tableNodeSpecs` itself.
 */
export const createTableNodeSpecs = (options: Partial<TableContentOptions> = {}): TableNodes => {
  const { styles, scope, headerRowsInThead, bareCellParagraphs, columnWidths } = {
    ...defaultContentOptions,
    ...options
  };
  if (!styles && !scope && !headerRowsInThead && !bareCellParagraphs && !columnWidths) {
    return tableNodeSpecs;
  }
  const cellAttributes: Record<string, CellAttributes> = {};
  if (styles) {
    for (const name of tableStyleAttributeNames(true)) {
      cellAttributes[name] = {
        default: null,
        getFromDOM: (dom) =>
          (stylesOf(dom, true) as unknown as Record<string, unknown>)[name] ?? null
      };
    }
  }
  if (scope) {
    cellAttributes["scope"] = {
      default: null,
      getFromDOM: (dom) => {
        const value = dom.getAttribute("scope")?.toLowerCase() ?? null;
        return value !== null && scopes.includes(value) ? value : null;
      },
      setDOMAttr: (value, attrs) => {
        if (typeof value === "string" && scopes.includes(value)) {
          attrs["scope"] = value;
        }
      }
    };
  }
  const base = tableNodes({ tableGroup: "block", cellContent: "block+", cellAttributes });
  const cellSpec = (spec: NodeSpec): NodeSpec => {
    const toDOM = spec.toDOM;
    return {
      ...spec,
      ...(bareCellParagraphs ? { lexionHTML: { unwrapSingleParagraph: true } } : {}),
      ...(styles && toDOM
        ? { toDOM: (node: DocNode) => withStyle(toDOM(node), writeTableStyles(node.attrs)) }
        : {})
    };
  };
  const styleAttributes = styles ? tableStyleAttributeNames(false) : [];
  const tableAttributes = [...styleAttributes, ...(columnWidths ? ["columnWidths"] : [])];
  const table: NodeSpec = {
    ...base.table,
    ...(headerRowsInThead ? { lexionHTML: { headerRowsInThead: true } } : {}),
    ...(tableAttributes.length > 0
      ? {
          attrs: Object.fromEntries(tableAttributes.map((name) => [name, { default: null }])),
          parseDOM: [
            {
              tag: "table",
              getAttrs: (dom: HTMLElement) => {
                const read = stylesOf(dom, false) as unknown as Record<string, unknown>;
                return {
                  ...Object.fromEntries(styleAttributes.map((name) => [name, read[name] ?? null])),
                  ...(columnWidths ? { columnWidths: readColumnWidths(dom) } : {})
                };
              }
            }
          ],
          toDOM: (node: DocNode): DOMOutputSpec => {
            const style = styles ? writeTableStyles(node.attrs) : "";
            const widths = columnWidths ? columnWidthsOf(node.attrs["columnWidths"]) : null;
            const attrs = {
              ...(widths ? { class: resizedTableClass } : {}),
              ...(style ? { style } : {})
            };
            return widths
              ? [
                  "table",
                  attrs,
                  ["colgroup", ...widths.map((width) => ["col", { style: `width: ${width}` }])],
                  ["tbody", 0]
                ]
              : ["table", attrs, ["tbody", 0]];
          }
        }
      : {})
  };
  return {
    table,
    table_row: base.table_row,
    table_cell: cellSpec(base.table_cell),
    table_header: cellSpec(base.table_header)
  };
};

/**
 * `prosemirror-tables`' editing view of a table, with the table's style attributes applied
 * (except `width`, which column resizing sets) and `columnWidths` for columns without a
 * resized width.
 */
class StyledTableView extends TableView {
  private applied: string[] = [];

  constructor(node: DocNode, cellMinWidth: number) {
    super(node, cellMinWidth);
    this.applyStyles(node);
  }

  override update(node: DocNode): boolean {
    if (!super.update(node)) {
      return false;
    }
    this.applyStyles(node);
    return true;
  }

  private applyStyles(node: DocNode): void {
    for (const property of this.applied) {
      this.table.style.removeProperty(property);
    }
    this.applied = [];
    for (const declaration of writeTableStyles({ ...node.attrs, width: null }).split("; ")) {
      const colon = declaration.indexOf(":");
      if (colon > 0) {
        const property = declaration.slice(0, colon);
        this.table.style.setProperty(property, declaration.slice(colon + 1).trim());
        this.applied.push(property);
      }
    }
    // `columnWidths` for columns that column resizing has not given a width.
    const widths = columnWidthsOf(node.attrs["columnWidths"]);
    Array.from(this.colgroup.children).forEach((col, index) => {
      const width = widths?.[index];
      const style = (col as HTMLElement).style;
      if (width && !style.width) {
        style.width = width;
      }
    });
  }
}

export interface TableOptions extends HTMLAttributesOptions, TableContentOptions {
  /** Drag column borders to resize columns (stored in the cells' `colwidth`). Default `true`. */
  readonly resizable: boolean;
  /** Width in px of the area at a column border that starts a resize. Default `5`. */
  readonly handleWidth: number;
  /** Minimum column width in px when resizing. Default `25`. */
  readonly cellMinWidth: number;
  /** Whether the last column can be resized. Default `true`. */
  readonly lastColumnResizable: boolean;
  /** Allow selecting the whole table as a node (by clicking its border). Default `false`. */
  readonly allowTableNodeSelection: boolean;
}

/** Arguments of `insertTable`. */
export interface InsertTableOptions {
  /** Default `3`. */
  readonly rows?: number;
  /** Default `3`. */
  readonly cols?: number;
  /** First row made of header cells. Default `true`. */
  readonly withHeaderRow?: boolean;
}

const tableTypes = (schema: Schema) => ({
  table: getNodeType("table", schema),
  row: getNodeType("table_row", schema),
  cell: getNodeType("table_cell", schema),
  header: getNodeType("table_header", schema)
});

const clampCount = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isInteger(value) && value > 0
    ? Math.min(value, 100)
    : fallback;

/** A `rows` × `cols` table with empty cells, the first row of header cells if asked. */
export const createTable = (schema: Schema, options: InsertTableOptions = {}): DocNode => {
  const types = tableTypes(schema);
  const rows = clampCount(options.rows, 3);
  const cols = clampCount(options.cols, 3);
  const withHeaderRow = options.withHeaderRow ?? true;
  const createCell = (type: NodeType): DocNode => {
    const cell = type.createAndFill();
    if (!cell) {
      throw new Error(`Cannot create an empty ${type.name}`);
    }
    return cell;
  };
  const tableRows: DocNode[] = [];
  for (let row = 0; row < rows; row += 1) {
    const cellType = withHeaderRow && row === 0 ? types.header : types.cell;
    tableRows.push(
      types.row.create(
        null,
        Array.from({ length: cols }, () => createCell(cellType))
      )
    );
  }
  return types.table.create(null, tableRows);
};

/** Smallest position, in `tr.doc`, of any range the transaction's steps replaced. */
const changedRangeStart = (tr: Transaction): number | null => {
  let start: number | null = null;
  tr.mapping.maps.forEach((map, index) => {
    map.forEach((_oldStart, _oldEnd, newStart) => {
      const mapped = tr.mapping.slice(index + 1).map(newStart, -1);
      start = start === null ? mapped : Math.min(start, mapped);
    });
  });
  return start;
};

const insertTable: CommandHandler = (context, input) => {
  if (isInTable(context.state)) {
    // Nested tables are allowed by the schema but rarely wanted from a toolbar.
    return false;
  }
  let table: DocNode;
  try {
    table = createTable(context.schema, (input ?? {}) as InsertTableOptions);
  } catch {
    return false;
  }
  // With `TableFigure` in the schema, new tables go in a figure, as CKEditor writes them.
  const figureType = context.schema.nodes["table_figure"];
  // No mark inheritance: a table takes no marks, and `replaceSelectionWith` would otherwise
  // copy it with the cursor's marks (bold, font size…).
  const tr = context.state.tr.replaceSelectionWith(
    figureType ? figureType.create(null, table) : table,
    false
  );
  // The inserted node can still be a copy (ProseMirror may rebuild it while fitting), so find
  // it by position: the first table at or after the start of the changed range. The selection
  // was not in a table, so no older table sits between that point and the new one.
  const start = changedRangeStart(tr);
  if (start === null) {
    return false;
  }
  let tablePos: number | null = null;
  tr.doc.nodesBetween(start, tr.doc.content.size, (node, pos) => {
    if (tablePos !== null) {
      return false;
    }
    if (node.type === table.type && pos >= start) {
      tablePos = pos;
      return false;
    }
    return true;
  });
  if (tablePos === null) {
    return false;
  }
  // Cursor in the first cell.
  tr.setSelection(TextSelection.near(tr.doc.resolve(tablePos + 1))).scrollIntoView();
  context.dispatch?.(tr);
  return true;
};

/** Whether `value` is `null` or a value `writeTableStyles` would write for `name`. */
const isTableStyleValue = (name: string, value: unknown): boolean =>
  value === null || writeTableStyles({ [name]: value } as Partial<TableCellStyleAttributes>) !== "";

/** Validated style changes for a node type, or `null` when any name or value is refused. */
const styleChanges = (
  input: unknown,
  names: readonly string[],
  type: NodeType
): Record<string, unknown> | null => {
  if (typeof input !== "object" || input === null) {
    return null;
  }
  const entries = Object.entries(input as Record<string, unknown>);
  const allowed = entries.every(
    ([name, value]) =>
      names.includes(name) && name in (type.spec.attrs ?? {}) && isTableStyleValue(name, value)
  );
  return allowed && entries.length > 0 ? Object.fromEntries(entries) : null;
};

/**
 * Sets style attributes of the table at the selection in one step, e.g.
 * `setTableAttributes({ borderStyle: "solid", borderColor: "hsl(0, 0%, 60%)" })`; `null`
 * removes one. Needs the table `styles` option; refuses unknown names and invalid values.
 */
const setTableAttributes: CommandHandler = (context, input) => {
  const found = findTableContext(context.state);
  const changes = found
    ? styleChanges(input, tableStyleAttributeNames(false), found.table.type)
    : null;
  if (!found || !changes) {
    return false;
  }
  context.dispatch?.(
    context.state.tr.setNodeMarkup(found.tablePos, null, { ...found.table.attrs, ...changes })
  );
  return true;
};

/**
 * Sets style attributes of the selected cells (or the cell at the cursor) in one step, e.g.
 * `setCellAttributes({ padding: "4px", verticalAlign: "top" })`; `null` removes one. Needs
 * the table `styles` option; refuses unknown names and invalid values.
 */
const setCellAttributes: CommandHandler = (context, input) => {
  const { state } = context;
  const cellType = getNodeType("table_cell", state.schema);
  const changes = styleChanges(input, tableStyleAttributeNames(true), cellType);
  if (!changes || !isInTable(state)) {
    return false;
  }
  const tr = state.tr;
  const update = (cell: DocNode, pos: number): void => {
    tr.setNodeMarkup(pos, null, { ...cell.attrs, ...changes });
  };
  if (state.selection instanceof CellSelection) {
    state.selection.forEachCell(update);
  } else {
    const $cell = selectionCell(state);
    const cell = $cell.nodeAfter;
    if (!cell) {
      return false;
    }
    update(cell, $cell.pos);
  }
  context.dispatch?.(tr);
  return true;
};

/** Deletes the table at the selection, with its `table_figure` (and caption) if it has one. */
const deleteTableOrFigure: Command = (state, dispatch) => {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.spec["tableRole"] !== "table") {
      continue;
    }
    if (depth > 1 && $from.node(depth - 1).type.name === "table_figure") {
      if (dispatch) {
        dispatch(state.tr.delete($from.before(depth - 1), $from.after(depth - 1)).scrollIntoView());
      }
      return true;
    }
    break;
  }
  return deleteTable(state, dispatch);
};

/** Tab past the last cell adds a row, like in most editors. */
const nextCellOrAddRow: Command = (state, dispatch) => {
  if (!isInTable(state)) {
    return false;
  }
  if (goToNextCell(1)(state, dispatch)) {
    return true;
  }
  if (!addRowAfter(state)) {
    return false;
  }
  if (dispatch) {
    const rect = selectedRect(state);
    addRowAfter(state, (tr) => {
      const table = tr.doc.nodeAt(rect.tableStart - 1);
      if (table) {
        // First cell of the new row, which follows the selection's last row.
        const cellPos = rect.tableStart + TableMap.get(table).positionAt(rect.bottom, 0, table);
        tr.setSelection(TextSelection.near(tr.doc.resolve(cellPos + 1)));
      }
      dispatch(tr.scrollIntoView());
    });
  }
  return true;
};

/** Backspace/Delete with every cell selected deletes the table. */
const deleteTableWhenAllCellsSelected: Command = (state, dispatch) => {
  const { selection } = state;
  if (!(selection instanceof CellSelection)) {
    return false;
  }
  let cells = 0;
  const table = selection.$anchorCell.node(-1);
  table.descendants((node) => {
    if (node.type.spec["tableRole"] === "cell" || node.type.spec["tableRole"] === "header_cell") {
      cells += 1;
      return false;
    }
    return true;
  });
  let selected = 0;
  selection.forEachCell(() => {
    selected += 1;
  });
  return cells === selected ? deleteTableOrFigure(state, dispatch) : false;
};

/**
 * Table (`<table>`), on `prosemirror-tables`. Not part of `StarterKit`; use it with
 * `TableRow`, `TableHeader` and `TableCell`:
 *
 * ```ts
 * new LexionEditor({ extensions: [StarterKit, Table, TableRow, TableHeader, TableCell] });
 * editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
 * ```
 */
export const Table = Node.create<TableOptions>({
  name: "table",
  addOptions: () => ({
    resizable: true,
    handleWidth: 5,
    cellMinWidth: 25,
    lastColumnResizable: true,
    allowTableNodeSelection: false,
    HTMLAttributes: {},
    ...defaultContentOptions
  }),
  spec: ({ options }) =>
    withHTMLAttributes(createTableNodeSpecs(options).table, options.HTMLAttributes),
  addCommands: () => ({
    insertTable,
    deleteTable: asEditorCommand(deleteTableOrFigure),
    addColumnBefore: asEditorCommand(addColumnBefore),
    addColumnAfter: asEditorCommand(addColumnAfter),
    deleteColumn: asEditorCommand(deleteColumn),
    addRowBefore: asEditorCommand(addRowBefore),
    addRowAfter: asEditorCommand(addRowAfter),
    deleteRow: asEditorCommand(deleteRow),
    mergeCells: asEditorCommand(mergeCells),
    splitCell: asEditorCommand(splitCell),
    mergeOrSplit: (context) =>
      mergeCells(context.state, context.dispatch) || splitCell(context.state, context.dispatch),
    toggleHeaderRow: asEditorCommand(toggleHeader("row")),
    toggleHeaderColumn: asEditorCommand(toggleHeader("column")),
    toggleHeaderCell: asEditorCommand(toggleHeaderCell),
    setTableAttributes,
    setCellAttributes,
    setCellAttribute: (context, name, value) =>
      typeof name === "string" && setCellAttr(name, value)(context.state, context.dispatch),
    goToNextCell: asEditorCommand(goToNextCell(1)),
    goToPreviousCell: asEditorCommand(goToNextCell(-1)),
    fixTables: (context) => {
      const tr = fixTables(context.state);
      if (!tr) {
        return false;
      }
      context.dispatch?.(tr);
      return true;
    }
  }),
  addKeyboardShortcuts: () => ({
    Tab: nextCellOrAddRow,
    "Shift-Tab": (state, dispatch) => isInTable(state) && goToNextCell(-1)(state, dispatch),
    Backspace: deleteTableWhenAllCellsSelected,
    "Mod-Backspace": deleteTableWhenAllCellsSelected,
    Delete: deleteTableWhenAllCellsSelected,
    "Mod-Delete": deleteTableWhenAllCellsSelected
  }),
  addEditorPlugins: ({ options }) => [
    ...(options.resizable
      ? [
          columnResizing({
            handleWidth: options.handleWidth,
            cellMinWidth: options.cellMinWidth,
            defaultCellMinWidth: options.cellMinWidth,
            lastColumnResizable: options.lastColumnResizable,
            ...(options.styles || options.columnWidths ? { View: StyledTableView } : {})
          })
        ]
      : []),
    tableEditing({ allowTableNodeSelection: options.allowTableNodeSelection })
  ]
});

export interface TablePartOptions extends HTMLAttributesOptions, TableContentOptions {}

const tablePartNode = (name: Exclude<keyof TableNodes, "table">) =>
  Node.create<TablePartOptions>({
    name,
    addOptions: () => ({ HTMLAttributes: {}, ...defaultContentOptions }),
    spec: ({ options }) =>
      withHTMLAttributes(createTableNodeSpecs(options)[name], options.HTMLAttributes)
  });

/** Table row (`<tr>`). */
export const TableRow = tablePartNode("table_row");
/**
 * Header cell (`<th>`) with `colspan`, `rowspan`, `colwidth`, and with `TableContentOptions`
 * the style attributes and `scope`.
 */
export const TableHeader = tablePartNode("table_header");
/** Cell (`<td>`), like `TableHeader`. */
export const TableCell = tablePartNode("table_cell");

export interface TableKitOptions extends TableContentOptions {
  /**
   * Add `TableFigure` and `TableCaption`: `<figure class="table">` with its width, height,
   * alignment and `<figcaption>`, as CKEditor 5 writes tables. Default `false`.
   */
  readonly figure: boolean;
  /** Options of `Table` (resizing, node selection, `HTMLAttributes`). */
  readonly table: Partial<Omit<TableOptions, keyof TableContentOptions>>;
  readonly tableRow: Partial<HTMLAttributesOptions>;
  readonly tableHeader: Partial<HTMLAttributesOptions>;
  readonly tableCell: Partial<HTMLAttributesOptions>;
}

/**
 * `Table`, `TableRow`, `TableHeader` and `TableCell` with one set of `TableContentOptions`:
 *
 * ```ts
 * TableKit.configure({ styles: true, headerRowsInThead: true, bareCellParagraphs: true })
 * ```
 */
export const TableKit = Extension.create<TableKitOptions>({
  name: "table-kit",
  addOptions: () => ({
    ...defaultContentOptions,
    figure: false,
    table: {},
    tableRow: {},
    tableHeader: {},
    tableCell: {}
  }),
  addExtensions: ({ options }): LexionExtension[] => {
    const content: TableContentOptions = {
      styles: options.styles,
      scope: options.scope,
      headerRowsInThead: options.headerRowsInThead,
      bareCellParagraphs: options.bareCellParagraphs,
      columnWidths: options.columnWidths
    };
    return [
      Table.configure({ ...options.table, ...content }),
      TableRow.configure({ ...options.tableRow, ...content }),
      TableHeader.configure({ ...options.tableHeader, ...content }),
      TableCell.configure({ ...options.tableCell, ...content }),
      ...(options.figure ? [TableFigure, TableCaption] : [])
    ];
  }
});

/** `prosemirror-tables`' selection of a rectangle of cells, e.g. to show a menu for it. */
export { CellSelection };

// Typed `editor.execute()` / `editor.commands` for the table commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    insertTable: [options?: InsertTableOptions];
    deleteTable: [];
    addColumnBefore: [];
    addColumnAfter: [];
    deleteColumn: [];
    addRowBefore: [];
    addRowAfter: [];
    deleteRow: [];
    mergeCells: [];
    splitCell: [];
    mergeOrSplit: [];
    toggleHeaderRow: [];
    toggleHeaderColumn: [];
    toggleHeaderCell: [];
    setCellAttribute: [name: string, value: unknown];
    setTableAttributes: [attributes: Partial<TableStyleAttributes>];
    setCellAttributes: [attributes: Partial<TableCellStyleAttributes>];
    goToNextCell: [];
    goToPreviousCell: [];
    fixTables: [];
  }
}
