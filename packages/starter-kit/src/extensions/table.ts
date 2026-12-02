import type { Node as DocNode, NodeSpec, NodeType, Schema } from "prosemirror-model";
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
  mergeCells,
  selectedRect,
  setCellAttr,
  splitCell,
  tableEditing,
  tableNodes,
  toggleHeader,
  toggleHeaderCell,
  type TableNodes
} from "prosemirror-tables";
import { Node, type CommandHandler } from "@lexion-rte/core";

import {
  asEditorCommand,
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

/**
 * Table node specs from `prosemirror-tables`: `table`, `table_row`, `table_cell`,
 * `table_header`. Cells hold `block+` and have `colspan`, `rowspan` and `colwidth`.
 */
export const tableNodeSpecs: TableNodes = tableNodes({
  tableGroup: "block",
  cellContent: "block+",
  cellAttributes: {}
});

export interface TableOptions extends HTMLAttributesOptions {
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
  // No mark inheritance: a table takes no marks, and `replaceSelectionWith` would otherwise
  // copy it with the cursor's marks (bold, font size…).
  const tr = context.state.tr.replaceSelectionWith(table, false);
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
  return cells === selected ? deleteTable(state, dispatch) : false;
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
    HTMLAttributes: {}
  }),
  spec: ({ options }) => withHTMLAttributes(tableNodeSpecs.table, options.HTMLAttributes),
  addCommands: () => ({
    insertTable,
    deleteTable: asEditorCommand(deleteTable),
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
            lastColumnResizable: options.lastColumnResizable
          })
        ]
      : []),
    tableEditing({ allowTableNodeSelection: options.allowTableNodeSelection })
  ]
});

const tablePartNode = (name: keyof TableNodes, spec: NodeSpec) =>
  Node.create<HTMLAttributesOptions>({
    name,
    addOptions: () => ({ HTMLAttributes: {} }),
    spec: ({ options }) => withHTMLAttributes(spec, options.HTMLAttributes)
  });

/** Table row (`<tr>`). */
export const TableRow = tablePartNode("table_row", tableNodeSpecs.table_row);
/** Header cell (`<th>`) with `colspan`, `rowspan`, `colwidth`. */
export const TableHeader = tablePartNode("table_header", tableNodeSpecs.table_header);
/** Cell (`<td>`) with `colspan`, `rowspan`, `colwidth`. */
export const TableCell = tablePartNode("table_cell", tableNodeSpecs.table_cell);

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
    goToNextCell: [];
    goToPreviousCell: [];
    fixTables: [];
  }
}
