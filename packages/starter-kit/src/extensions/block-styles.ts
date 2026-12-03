import type { Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem } from "prosemirror-schema-list";
import {
  cssValueRules,
  Extension,
  isSafeCssValue,
  parseStyle,
  type CommandHandler,
  type EditorCommandContext
} from "@lexion-rte/core";

export interface BlockStylesOptions {
  /** Node types that get the attributes. Default paragraphs, headings, blockquotes, list items. */
  readonly types: readonly string[];
  /** Keep `margin-left` as the `indent` attribute (CKEditor 5's block indent). Default `true`. */
  readonly indent: boolean;
  /** Keep `line-height` as the `lineHeight` attribute. Default `true`. */
  readonly lineHeight: boolean;
  /**
   * Classes to keep on these blocks, as the `blockClass` attribute (space-separated). Any
   * other class is dropped. Names must be plain CSS identifiers. Default `[]` (none kept).
   */
  readonly classes: readonly string[];
  /**
   * How far `indent` / `outdent` move a block that is not in a list: a positive length such as
   * `"40px"` (CKEditor 5's default) or `"2em"`. Default `"40px"`.
   */
  readonly indentStep: string;
  /**
   * List item types `indent` / `outdent` nest and un-nest instead of moving. Default
   * `["list_item", "task_item"]`.
   */
  readonly listItemTypes: readonly string[];
}

const lengthPattern = /^(\d+(?:\.\d+)?|\.\d+)([a-z%]+)$/i;

/** `[number, unit]` of a simple length (`"40px"` → `[40, "px"]`), or `null`. */
const splitLength = (value: string): [number, string] | null => {
  const match = lengthPattern.exec(value.trim());
  return match ? [Number(match[1]), (match[2] ?? "").toLowerCase()] : null;
};

/**
 * The next `margin-left` after one `indent` (`direction` 1) or `outdent` (-1) step, as
 * CKEditor 5's block indent does it: values in the step's unit move by one step (down to
 * none); a value in another unit becomes one step on `indent` and none on `outdent`.
 */
export const nextBlockIndent = (
  current: string | null,
  step: string,
  direction: 1 | -1
): string | null => {
  const parsedStep = splitLength(step);
  if (!parsedStep || parsedStep[0] <= 0) {
    return current;
  }
  const [size, unit] = parsedStep;
  const parsed = current ? splitLength(current) : null;
  if (!parsed || parsed[1] !== unit) {
    return direction === 1 ? `${size}${unit}` : null;
  }
  const next = Math.round((parsed[0] + direction * size) * 1000) / 1000;
  return next > 0 ? `${next}${unit}` : null;
};

/** The list item type around the cursor, when there is one. */
const listItemAround = (
  context: EditorCommandContext,
  listItemTypes: readonly string[]
): string | null => {
  const { $from } = context.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (listItemTypes.includes(name)) {
      return name;
    }
  }
  return null;
};

/** Moves the selected blocks one step (see `nextBlockIndent`); `false` when none moves. */
const stepBlockIndent = (
  context: EditorCommandContext,
  options: BlockStylesOptions,
  direction: 1 | -1
): boolean => {
  const { state } = context;
  const { from, to, $from } = state.selection;
  const targets: Array<[DocNode, number]> = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) {
      if (options.types.includes(node.type.name)) {
        targets.push([node, pos]);
      }
      return false;
    }
    return true;
  });
  if (targets.length === 0) {
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if (options.types.includes($from.node(depth).type.name)) {
        targets.push([$from.node(depth), $from.before(depth)]);
        break;
      }
    }
  }
  const tr = state.tr;
  let changed = false;
  for (const [node, pos] of targets) {
    const current = blockIndentOf(node.attrs["indent"]);
    const next = nextBlockIndent(current, options.indentStep, direction);
    if (next !== current) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
      changed = true;
    }
  }
  if (changed) {
    context.dispatch?.(tr);
  }
  return changed;
};

/** `indent` / `outdent`: nest or un-nest a list item, else move the blocks one step. */
const indentCommand =
  (options: BlockStylesOptions, direction: 1 | -1): CommandHandler =>
  (context) => {
    const listItem = listItemAround(context, options.listItemTypes);
    if (listItem) {
      const type = context.schema.nodes[listItem];
      if (!type) {
        return false;
      }
      const command = direction === 1 ? sinkListItem(type) : liftListItem(type);
      return command(context.state, context.dispatch);
    }
    return options.indent && stepBlockIndent(context, options, direction);
  };

const nonNegative = (value: string): boolean => !value.startsWith("-");

/** A safe, non-negative CSS length for `margin-left` (`"40px"`, `"1.5em"`), or `null`. */
export const blockIndentOf = (value: unknown): string | null => {
  if (!isSafeCssValue(value)) {
    return null;
  }
  const trimmed = value.trim();
  return cssValueRules.length(trimmed) && nonNegative(trimmed) ? trimmed : null;
};

/** A safe, non-negative `line-height` (`normal`, `1.5`, `24px`, `150%`), or `null`. */
export const lineHeightOf = (value: unknown): string | null => {
  if (!isSafeCssValue(value)) {
    return null;
  }
  const trimmed = value.trim();
  return cssValueRules.lineHeight(trimmed) && nonNegative(trimmed) ? trimmed : null;
};

const classNamePattern = /^-?[A-Za-z_][\w-]*$/;

/** The allowed classes of `value` (space-separated, in `allowed` order), or `null`. */
const allowedClassesOf = (value: unknown, allowed: readonly string[]): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const present = new Set(value.split(/\s+/));
  const kept = allowed.filter((name) => classNamePattern.test(name) && present.has(name));
  return kept.length > 0 ? kept.join(" ") : null;
};

const styleOf = (element: HTMLElement, property: string): string | undefined => {
  let found: string | undefined;
  for (const [name, value] of parseStyle(element.getAttribute("style"))) {
    if (name === property) {
      found = value;
    }
  }
  return found;
};

/**
 * Sets `attribute` on the blocks of `types` in the selection: the innermost one around the
 * cursor, or every one the selection touches. Returns `false` when there is none.
 */
const setBlockAttribute = (
  context: EditorCommandContext,
  types: readonly string[],
  attribute: string,
  value: (node: DocNode) => string | null
): boolean => {
  const { state } = context;
  const { from, to, $from } = state.selection;
  const tr = state.tr;
  let changed = false;
  const update = (node: DocNode, pos: number): void => {
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, [attribute]: value(node) });
    changed = true;
  };
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) {
      if (types.includes(node.type.name)) {
        update(node, pos);
      }
      return false;
    }
    return true;
  });
  if (!changed) {
    // The cursor is in a block that cannot take it (a code block…): use its closest ancestor
    // that can.
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      const node = $from.node(depth);
      if (types.includes(node.type.name)) {
        update(node, $from.before(depth));
        break;
      }
    }
  }
  if (!changed) {
    return false;
  }
  context.dispatch?.(tr);
  return true;
};

/**
 * Block-level styles as CKEditor 5 writes them, on paragraphs, headings, blockquotes and list
 * items: `margin-left` (block indent, the `indent` attribute), `line-height` (`lineHeight`)
 * and an allowlist of classes (`blockClass`). Values are validated when read and written;
 * `null` is unset.
 *
 * Commands: `indent()` / `outdent()` (nest or un-nest a list item, else move the selected
 * blocks by `indentStep`), `setBlockIndent(value | null)`, `setLineHeight(value | null)`,
 * `toggleBlockClass(name)`.
 */
export const BlockStyles = Extension.create<BlockStylesOptions>({
  name: "blockStyles",
  addOptions: () => ({
    types: ["paragraph", "heading", "blockquote", "list_item"],
    indent: true,
    lineHeight: true,
    classes: [],
    indentStep: "40px",
    listItemTypes: ["list_item", "task_item"]
  }),
  addGlobalAttributes: ({ options }) => [
    {
      types: options.types,
      attributes: {
        ...(options.indent
          ? {
              indent: {
                default: null,
                parseDOM: (element) => blockIndentOf(styleOf(element, "margin-left")) ?? undefined,
                renderDOM: (value) => {
                  const indent = blockIndentOf(value);
                  return indent ? { style: `margin-left: ${indent}` } : null;
                }
              }
            }
          : {}),
        ...(options.lineHeight
          ? {
              lineHeight: {
                default: null,
                parseDOM: (element) => lineHeightOf(styleOf(element, "line-height")) ?? undefined,
                renderDOM: (value) => {
                  const lineHeight = lineHeightOf(value);
                  return lineHeight ? { style: `line-height: ${lineHeight}` } : null;
                }
              }
            }
          : {}),
        ...(options.classes.length > 0
          ? {
              blockClass: {
                default: null,
                parseDOM: (element) =>
                  allowedClassesOf(element.getAttribute("class"), options.classes) ?? undefined,
                renderDOM: (value) => {
                  const classes = allowedClassesOf(value, options.classes);
                  return classes ? { class: classes } : null;
                }
              }
            }
          : {})
      }
    }
  ],
  addCommands: ({ options }) => ({
    indent: indentCommand(options, 1),
    outdent: indentCommand(options, -1),
    setBlockIndent: (context, value) => {
      const indent = value === null ? null : blockIndentOf(value);
      return options.indent && (value === null || indent !== null)
        ? setBlockAttribute(context, options.types, "indent", () => indent)
        : false;
    },
    setLineHeight: (context, value) => {
      const lineHeight = value === null ? null : lineHeightOf(value);
      return options.lineHeight && (value === null || lineHeight !== null)
        ? setBlockAttribute(context, options.types, "lineHeight", () => lineHeight)
        : false;
    },
    toggleBlockClass: (context, name) => {
      if (typeof name !== "string" || allowedClassesOf(name, options.classes) === null) {
        return false;
      }
      // On when any selected block lacks it, off when all have it.
      let allHave = true;
      const { from, to } = context.state.selection;
      context.state.doc.nodesBetween(from, to, (node) => {
        if (node.isTextblock && options.types.includes(node.type.name)) {
          const classes = (node.attrs["blockClass"] as string | null)?.split(" ") ?? [];
          allHave &&= classes.includes(name);
        }
        return !node.isTextblock;
      });
      return setBlockAttribute(context, options.types, "blockClass", (node) => {
        const classes = new Set((node.attrs["blockClass"] as string | null)?.split(" ") ?? []);
        if (allHave) {
          classes.delete(name);
        } else {
          classes.add(name);
        }
        return allowedClassesOf([...classes].join(" "), options.classes);
      });
    }
  })
});

// Typed `editor.execute()` / `editor.commands` for the block style commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    indent: [];
    outdent: [];
    setBlockIndent: [value: string | null];
    setLineHeight: [value: string | null];
    toggleBlockClass: [name: string];
  }
}
