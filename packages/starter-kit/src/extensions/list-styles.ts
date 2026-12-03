import type { Node as DocNode } from "prosemirror-model";
import { Extension, parseStyle, type EditorCommandContext } from "@lexion-rte/core";

/** Bullet styles offered by default (`list-style-type` values). */
export const bulletListStyleTypes = ["disc", "circle", "square"] as const;

/** Numbering styles offered by default (`list-style-type` values). */
export const orderedListStyleTypes = [
  "decimal",
  "decimal-leading-zero",
  "lower-roman",
  "upper-roman",
  "lower-latin",
  "upper-latin"
] as const;

export type BulletListStyleType = (typeof bulletListStyleTypes)[number];
export type OrderedListStyleType = (typeof orderedListStyleTypes)[number];

export interface ListStylesOptions {
  /** Keep `list-style-type` on `<ul>` / `<ol>` as `listStyleType`. Default `true`. */
  readonly styleType: boolean;
  /** Keep `reversed` on `<ol>`. Default `true`. */
  readonly reversed: boolean;
  /** Allowed bullet styles. Default `bulletListStyleTypes`. */
  readonly bulletStyleTypes: readonly string[];
  /** Allowed numbering styles. Default `orderedListStyleTypes`. */
  readonly orderedStyleTypes: readonly string[];
}

/** Legacy `<ol type>` values. */
const orderedTypeAttribute: Readonly<Record<string, OrderedListStyleType>> = {
  "1": "decimal",
  a: "lower-latin",
  A: "upper-latin",
  i: "lower-roman",
  I: "upper-roman"
};

/** Legacy `<ul type>` values. */
const bulletTypeAttribute: Readonly<Record<string, BulletListStyleType>> = {
  disc: "disc",
  circle: "circle",
  square: "square"
};

const listTypes = ["bullet_list", "ordered_list"] as const;

const allowedStyles = (typeName: string, options: ListStylesOptions): readonly string[] =>
  typeName === "ordered_list" ? options.orderedStyleTypes : options.bulletStyleTypes;

const styleTypeOf = (
  value: unknown,
  typeName: string,
  options: ListStylesOptions
): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return allowedStyles(typeName, options).includes(normalized) ? normalized : null;
};

const readStyleType = (
  element: HTMLElement,
  typeName: string,
  options: ListStylesOptions
): string | null => {
  let style: string | undefined;
  for (const [property, value] of parseStyle(element.getAttribute("style"))) {
    if (property === "list-style-type") {
      style = value;
    }
  }
  if (style !== undefined) {
    return styleTypeOf(style, typeName, options);
  }
  const type = element.getAttribute("type");
  if (type === null) {
    return null;
  }
  const mapped =
    typeName === "ordered_list"
      ? orderedTypeAttribute[type.trim()]
      : bulletTypeAttribute[type.trim().toLowerCase()];
  return styleTypeOf(mapped, typeName, options);
};

/** The closest bullet or ordered list around the selection, with its position. */
const findList = (
  context: EditorCommandContext,
  only?: string
): { readonly node: DocNode; readonly pos: number } | null => {
  const { $from } = context.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    const name = node.type.name;
    if ((listTypes as readonly string[]).includes(name) && (!only || only === name)) {
      return { node, pos: $from.before(depth) };
    }
  }
  return null;
};

const setListAttribute = (
  context: EditorCommandContext,
  attribute: string,
  value: (list: DocNode) => unknown,
  only?: string
): boolean => {
  const found = findList(context, only);
  if (!found || !(attribute in found.node.attrs)) {
    return false;
  }
  const next = value(found.node);
  if (next === undefined) {
    return false;
  }
  context.dispatch?.(
    context.state.tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, [attribute]: next })
  );
  return true;
};

/**
 * List properties as rich text editors commonly write them: `list-style-type` on `<ul>` / `<ol>`
 * (`listStyleType`; legacy `type` attributes are read too) and `reversed` on `<ol>`. The
 * start number is the ordered list's existing `order` attribute (`start`). Only the allowed
 * style keywords are kept.
 *
 * Commands: `setListStyleType(value | null)`, `toggleListReversed()`, `setListStart(n)`.
 */
export const ListStyles = Extension.create<ListStylesOptions>({
  name: "listStyles",
  addOptions: () => ({
    styleType: true,
    reversed: true,
    bulletStyleTypes: [...bulletListStyleTypes],
    orderedStyleTypes: [...orderedListStyleTypes]
  }),
  addGlobalAttributes: ({ options }) => [
    ...(options.styleType
      ? listTypes.map((typeName) => ({
          types: [typeName],
          attributes: {
            listStyleType: {
              default: null,
              parseDOM: (element: HTMLElement) =>
                readStyleType(element, typeName, options) ?? undefined,
              renderDOM: (value: unknown) => {
                const style = styleTypeOf(value, typeName, options);
                return style ? { style: `list-style-type: ${style}` } : null;
              }
            }
          }
        }))
      : []),
    ...(options.reversed
      ? [
          {
            types: ["ordered_list"],
            attributes: {
              reversed: {
                default: false,
                parseDOM: (element: HTMLElement) => element.hasAttribute("reversed") || undefined,
                renderDOM: (value: unknown) => (value === true ? { reversed: "reversed" } : null)
              }
            }
          }
        ]
      : [])
  ],
  addCommands: ({ options }) => ({
    setListStyleType: (context, value) =>
      options.styleType
        ? setListAttribute(context, "listStyleType", (list) =>
            value === null ? null : (styleTypeOf(value, list.type.name, options) ?? undefined)
          )
        : false,
    toggleListReversed: (context) =>
      options.reversed
        ? setListAttribute(
            context,
            "reversed",
            (list) => list.attrs["reversed"] !== true,
            "ordered_list"
          )
        : false,
    setListStart: (context, value) =>
      setListAttribute(
        context,
        "order",
        () =>
          typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 1e6
            ? value
            : undefined,
        "ordered_list"
      )
  })
});

// Typed `editor.execute()` / `editor.commands` for the list property commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    setListStyleType: [value: BulletListStyleType | OrderedListStyleType | (string & {}) | null];
    toggleListReversed: [];
    setListStart: [start: number];
  }
}
