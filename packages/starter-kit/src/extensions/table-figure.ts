import type { DOMOutputSpec, Node as DocNode, NodeType } from "prosemirror-model";
import { NodeSelection, TextSelection, type EditorState } from "prosemirror-state";
import {
  cssValueRules,
  isSafeCssValue,
  Node,
  parseStyle,
  type CommandHandler
} from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

/**
 * Table alignment, as CKEditor 5 writes it: `left` / `right` wrap text around the table
 * (`table-style-align-left|right`), `blockLeft` / `blockRight` place it without wrapping
 * (`table-style-block-align-left|right`), `center` is `table-style-align-center`.
 */
export type TableAlignment = "left" | "right" | "center" | "blockLeft" | "blockRight";

export interface TableFigureAttributes {
  readonly width: string | null;
  readonly height: string | null;
  readonly alignment: TableAlignment | null;
}

const alignmentClasses: Readonly<Record<TableAlignment, string>> = {
  left: "table-style-align-left",
  right: "table-style-align-right",
  center: "table-style-align-center",
  blockLeft: "table-style-block-align-left",
  blockRight: "table-style-block-align-right"
};
const tableAlignments = Object.keys(alignmentClasses) as TableAlignment[];

const isTableAlignment = (value: unknown): value is TableAlignment =>
  typeof value === "string" && (tableAlignments as string[]).includes(value);

const isFigureSize = (value: unknown): value is string =>
  isSafeCssValue(value) &&
  cssValueRules.lengthOrAuto(value.trim()) &&
  !value.trim().startsWith("-");

/** Width, height and alignment of a `<figure class="table">` (classes, or legacy `float`). */
const readFigureAttributes = (dom: HTMLElement): TableFigureAttributes => {
  let width: string | null = null;
  let height: string | null = null;
  let float: TableAlignment | null = null;
  for (const [property, value] of parseStyle(dom.getAttribute("style"))) {
    if (property === "width" && isFigureSize(value)) {
      width = value;
    } else if (property === "height" && isFigureSize(value)) {
      height = value;
    } else if (property === "float" && /^(left|right)$/i.test(value)) {
      float = value.toLowerCase() as TableAlignment;
    }
  }
  const classes = (dom.getAttribute("class") ?? "").split(/\s+/);
  const alignment =
    tableAlignments.find((name) => classes.includes(alignmentClasses[name])) ?? float;
  return { width, height, alignment };
};

const figureDOM = (node: DocNode): DOMOutputSpec => {
  const { width, height, alignment } = node.attrs as TableFigureAttributes;
  const style = [
    ...(isFigureSize(width) ? [`width: ${width.trim()}`] : []),
    ...(isFigureSize(height) ? [`height: ${height.trim()}`] : [])
  ].join("; ");
  return [
    "figure",
    {
      class: isTableAlignment(alignment) ? `table ${alignmentClasses[alignment]}` : "table",
      ...(style ? { style } : {})
    },
    0
  ];
};

interface TableContext {
  readonly table: DocNode;
  readonly tablePos: number;
  readonly figure: DocNode | null;
  readonly figurePos: number | null;
}

/** The table (and its figure) around the selection, or the selected figure. */
export const findTableContext = (state: EditorState): TableContext | null => {
  const { selection } = state;
  if (selection instanceof NodeSelection) {
    const node = selection.node;
    if (node.type.name === "table_figure" && node.firstChild) {
      return {
        table: node.firstChild,
        tablePos: selection.from + 1,
        figure: node,
        figurePos: selection.from
      };
    }
    if (node.type.name === "table") {
      const $pos = state.doc.resolve(selection.from);
      const inFigure = $pos.parent.type.name === "table_figure";
      return {
        table: node,
        tablePos: selection.from,
        figure: inFigure ? $pos.parent : null,
        figurePos: inFigure ? $pos.before() : null
      };
    }
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "table_caption" || node.type.name === "table_figure") {
      const figureDepth = node.type.name === "table_figure" ? depth : depth - 1;
      const figure = $from.node(figureDepth);
      const figurePos = $from.before(figureDepth);
      return figure.firstChild
        ? { table: figure.firstChild, tablePos: figurePos + 1, figure, figurePos }
        : null;
    }
    if (node.type.name === "table") {
      const parent = depth > 1 ? $from.node(depth - 1) : null;
      const inFigure = parent?.type.name === "table_figure";
      return {
        table: node,
        tablePos: $from.before(depth),
        figure: inFigure ? parent : null,
        figurePos: inFigure ? $from.before(depth - 1) : null
      };
    }
  }
  return null;
};

/** Wraps a table in a figure (or returns its figure): `[figure node, figure position]`. */
const figureTypeOf = (state: EditorState): NodeType => getNodeType("table_figure", state.schema);

/** Adds a caption to the table at the selection, or removes it. */
const toggleTableCaption: CommandHandler = (context) => {
  const found = findTableContext(context.state);
  if (!found) {
    return false;
  }
  const captionType = getNodeType("table_caption", context.schema);
  const { tr } = context.state;
  const { table, tablePos, figure, figurePos } = found;
  const caption = figure?.childCount === 2 ? figure.lastChild : null;
  if (figure && figurePos !== null && caption) {
    const captionPos = figurePos + 1 + table.nodeSize;
    tr.delete(captionPos, captionPos + caption.nodeSize);
  } else if (figure && figurePos !== null) {
    const captionPos = figurePos + 1 + table.nodeSize;
    tr.insert(captionPos, captionType.create());
    tr.setSelection(TextSelection.create(tr.doc, captionPos + 1));
  } else {
    tr.replaceWith(
      tablePos,
      tablePos + table.nodeSize,
      figureTypeOf(context.state).create(null, [table, captionType.create()])
    );
    tr.setSelection(TextSelection.create(tr.doc, tablePos + 1 + table.nodeSize + 1));
  }
  context.dispatch?.(tr.scrollIntoView());
  return true;
};

/** Sets `width`, `height` or `alignment` of the table's figure (wrapping it if needed). */
const setTableFigureAttribute: CommandHandler = (context, name, value) => {
  const valid =
    value === null ||
    (name === "alignment"
      ? isTableAlignment(value)
      : (name === "width" || name === "height") && isFigureSize(value));
  const found = valid && typeof name === "string" ? findTableContext(context.state) : null;
  if (!found || typeof name !== "string") {
    return false;
  }
  const { tr } = context.state;
  const { table, tablePos, figure, figurePos } = found;
  if (figure && figurePos !== null) {
    tr.setNodeMarkup(figurePos, null, { ...figure.attrs, [name]: value });
  } else {
    tr.replaceWith(
      tablePos,
      tablePos + table.nodeSize,
      figureTypeOf(context.state).create({ [name]: value }, table)
    );
  }
  context.dispatch?.(tr);
  return true;
};

/**
 * `<figure class="table">` around a table, as CKEditor 5 writes tables: holds the table and
 * an optional `TableCaption`, and the table's `width`, `height` and `alignment` (see
 * `TableAlignment`). Use with `TableCaption`, or `TableKit.configure({ figure: true })`.
 * With it in the schema, `insertTable` inserts tables in a figure and `deleteTable` removes
 * the figure too. Tables without a figure in the HTML stay without one.
 */
export const TableFigure = Node.create<HTMLAttributesOptions>({
  name: "table_figure",
  addOptions: () => ({ HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "block",
        content: "table table_caption?",
        isolating: true,
        selectable: true,
        attrs: {
          width: { default: null },
          height: { default: null },
          alignment: { default: null }
        },
        parseDOM: [
          {
            tag: "figure.table",
            priority: 60,
            getAttrs: (dom: HTMLElement) => ({ ...readFigureAttributes(dom) })
          }
        ],
        toDOM: figureDOM
      },
      options.HTMLAttributes
    ),
  addCommands: () => ({ toggleTableCaption, setTableFigureAttribute })
});

/** Editable caption of a `TableFigure` (`<figcaption>`). */
export const TableCaption = Node.create<HTMLAttributesOptions>({
  name: "table_caption",
  addOptions: () => ({ HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        content: "inline*",
        isolating: true,
        parseDOM: [{ tag: "figcaption", context: "table_figure/" }],
        toDOM: () => ["figcaption", 0]
      },
      options.HTMLAttributes
    )
});

// Typed `editor.execute()` / `editor.commands` for the figure commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    toggleTableCaption: [];
    setTableFigureAttribute: [name: keyof TableFigureAttributes, value: string | null];
  }
}
