import { toggleMark } from "prosemirror-commands";
import type { Attrs, Mark as DocMark, MarkType } from "prosemirror-model";
import {
  Extension,
  Mark,
  markInputRule,
  markPasteRule,
  type CommandHandler,
  type EditorCommandContext
} from "@lexion-rte/core";

import {
  getMarkType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

/**
 * Whether `value` is safe inside an inline `style` attribute: a short value without
 * declarations separators, blocks, escapes or URLs, so it cannot add other properties.
 */
export const isSafeCssValue = (value: unknown): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.length <= 100 &&
  !/[;{}<>\\]/.test(value) &&
  !/url\s*\(|expression\s*\(|javascript:|@import/i.test(value);

const cssValue = (value: unknown): string | null => (isSafeCssValue(value) ? value.trim() : null);

/**
 * Merges `changes` into the `textStyle` mark of the selection (or the stored marks for a
 * cursor). A mark whose attributes are all `null` is removed.
 */
const updateTextStyle = (
  context: EditorCommandContext,
  typeName: string,
  changes: Readonly<Record<string, unknown>>
): boolean => {
  const type = context.schema.marks[typeName];
  if (!type) {
    return false;
  }
  const { state } = context;
  const { selection } = state;
  const tr = state.tr;
  const merge = (mark: DocMark | undefined): DocMark | null => {
    const attrs: Record<string, unknown> = { ...(mark?.attrs ?? {}), ...changes };
    return Object.values(attrs).every((value) => value === null || value === undefined)
      ? null
      : type.create(attrs);
  };

  if (selection.empty) {
    if (!selection.$from.parent.type.allowsMarkType(type)) {
      return false;
    }
    const next = merge(type.isInSet(state.storedMarks ?? selection.$from.marks()) ?? undefined);
    tr.removeStoredMark(type);
    if (next) {
      tr.addStoredMark(next);
    }
  } else {
    let applied = false;
    for (const range of selection.ranges) {
      const from = range.$from.pos;
      const to = range.$to.pos;
      state.doc.nodesBetween(from, to, (node, pos, parent) => {
        if (!node.isText || !parent?.type.allowsMarkType(type)) {
          return;
        }
        const start = Math.max(pos, from);
        const end = Math.min(pos + node.nodeSize, to);
        const next = merge(type.isInSet(node.marks) ?? undefined);
        tr.removeMark(start, end, type);
        if (next) {
          tr.addMark(start, end, next);
        }
        applied = true;
      });
    }
    if (!applied) {
      return false;
    }
  }

  context.dispatch?.(tr.scrollIntoView());
  return true;
};

/**
 * `<span style>` mark that carries style attributes from `Color`, `FontFamily` and
 * `FontSize`. Required by them; spans without such styles are not kept.
 */
export interface TextStyleOptions extends HTMLAttributesOptions {
  /**
   * CSS properties that make a pasted `<span style>` a `textStyle` mark. Spans with only
   * other styles (e.g. `vertical-align`) are left to other extensions. Default `color`,
   * `font-family`, `font-size`.
   */
  readonly styleProperties: readonly string[];
}

export const TextStyle = Mark.create<TextStyleOptions>({
  name: "textStyle",
  addOptions: () => ({
    styleProperties: ["color", "font-family", "font-size"],
    HTMLAttributes: {}
  }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        parseDOM: [
          {
            tag: "span[style]",
            // The global attributes (Color, FontSize…) read the values.
            getAttrs: (element) =>
              options.styleProperties.some((property) => element.style.getPropertyValue(property))
                ? {}
                : false
          }
        ],
        toDOM: () => ["span", 0]
      },
      options.HTMLAttributes
    ),
  addCommands: ({ name }) => ({
    removeEmptyTextStyle: (context) => updateTextStyle(context, name, {})
  })
});

/** A style attribute on `textStyle`, with set/unset commands. */
const createStyleAttribute = (config: {
  readonly name: string;
  readonly attribute: string;
  readonly cssProperty: string;
  readonly read: (element: HTMLElement) => string;
  readonly setCommand: string;
  readonly unsetCommand: string;
}) =>
  Extension.create<{ readonly types: readonly string[] }>({
    name: config.name,
    addOptions: () => ({ types: ["textStyle"] }),
    addGlobalAttributes: ({ options }) => [
      {
        types: options.types,
        attributes: {
          [config.attribute]: {
            default: null,
            parseDOM: (element) => cssValue(config.read(element)) ?? undefined,
            renderDOM: (value) => {
              const safe = cssValue(value);
              return safe ? { style: `${config.cssProperty}: ${safe}` } : null;
            }
          }
        }
      }
    ],
    addCommands: () => ({
      [config.setCommand]: (context, value) =>
        isSafeCssValue(value)
          ? updateTextStyle(context, "textStyle", { [config.attribute]: value.trim() })
          : false,
      [config.unsetCommand]: (context) =>
        updateTextStyle(context, "textStyle", { [config.attribute]: null })
    })
  });

/** Text color (`setColor("#e11d48")`, `unsetColor()`). Needs `TextStyle`. */
export const Color = createStyleAttribute({
  name: "color",
  attribute: "color",
  cssProperty: "color",
  read: (element) => element.style.color,
  setCommand: "setColor",
  unsetCommand: "unsetColor"
});

/** Font family (`setFontFamily("Georgia, serif")`, `unsetFontFamily()`). Needs `TextStyle`. */
export const FontFamily = createStyleAttribute({
  name: "fontFamily",
  attribute: "fontFamily",
  cssProperty: "font-family",
  read: (element) => element.style.fontFamily,
  setCommand: "setFontFamily",
  unsetCommand: "unsetFontFamily"
});

/** Font size (`setFontSize("18px")`, `unsetFontSize()`). Needs `TextStyle`. */
export const FontSize = createStyleAttribute({
  name: "fontSize",
  attribute: "fontSize",
  cssProperty: "font-size",
  read: (element) => element.style.fontSize,
  setCommand: "setFontSize",
  unsetCommand: "unsetFontSize"
});

export interface HighlightOptions extends HTMLAttributesOptions {
  /** Allow a `color` per highlight. Default `false` (one highlight style, from CSS). */
  readonly multicolor: boolean;
}

const highlightAttributes = (type: MarkType, value: unknown, multicolor: boolean): Attrs | null => {
  if (!multicolor || typeof value !== "object" || value === null) {
    return null;
  }
  const color = cssValue((value as { color?: unknown }).color);
  return type.spec.attrs && color ? { color } : null;
};

/** `<mark>` highlight. `==text==` typed or pasted highlights it; `Mod-Shift-h` toggles. */
export const Highlight = Mark.create<HighlightOptions>({
  name: "highlight",
  addOptions: () => ({ multicolor: false, HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        ...(options.multicolor ? { attrs: { color: { default: null } } } : {}),
        parseDOM: [
          {
            tag: "mark",
            getAttrs: (element) => {
              if (!options.multicolor) {
                return {};
              }
              const color =
                cssValue(element.getAttribute("data-color")) ??
                cssValue(element.style.backgroundColor);
              return { color };
            }
          }
        ],
        toDOM: (mark) => {
          const color = options.multicolor ? cssValue(mark.attrs["color"]) : null;
          return [
            "mark",
            color
              ? { "data-color": color, style: `background-color: ${color}; color: inherit` }
              : {},
            0
          ];
        }
      },
      options.HTMLAttributes
    ),
  addCommands: ({ name, options }) => {
    const run =
      (mode: "set" | "toggle"): CommandHandler =>
      (context, value) => {
        const type = getMarkType(name, context.schema);
        const attrs = highlightAttributes(type, value, options.multicolor);
        if (mode === "toggle") {
          return toggleMark(type, attrs)(context.state, context.dispatch);
        }
        const { from, to, empty } = context.state.selection;
        if (empty) {
          context.dispatch?.(context.state.tr.addStoredMark(type.create(attrs)));
          return true;
        }
        context.dispatch?.(
          context.state.tr.removeMark(from, to, type).addMark(from, to, type.create(attrs))
        );
        return true;
      };
    return {
      setHighlight: run("set"),
      toggleHighlight: run("toggle"),
      unsetHighlight: (context) => {
        const type = getMarkType(name, context.schema);
        const { from, to, empty } = context.state.selection;
        if (empty) {
          context.dispatch?.(context.state.tr.removeStoredMark(type));
          return true;
        }
        context.dispatch?.(context.state.tr.removeMark(from, to, type));
        return true;
      }
    };
  },
  addKeyboardShortcuts: ({ name, schema }) => ({
    "Mod-Shift-h": toggleMark(getMarkType(name, schema))
  }),
  addInputRules: ({ name }) => [
    markInputRule({ find: /(?<=^|\s)==([^=\s](?:[^=]*[^=\s])?)==$/, type: name })
  ],
  addPasteRules: ({ name }) => [
    markPasteRule({ find: /(?<=^|\s)==([^=\s](?:[^=]*[^=\s])?)==/, type: name })
  ]
});

export type TextAlignment = "left" | "center" | "right" | "justify";

export interface TextAlignOptions {
  /** Node types that can be aligned. Default `["paragraph", "heading"]`. */
  readonly types: readonly string[];
  readonly alignments: readonly TextAlignment[];
}

/**
 * Text alignment on paragraphs and headings (`setTextAlign("center")`, `unsetTextAlign()`),
 * with `Mod-Shift-l` / `e` / `r` / `j`. Stored as a `textAlign` attribute (`null` = default).
 */
export const TextAlign = Extension.create<TextAlignOptions>({
  name: "textAlign",
  addOptions: () => ({
    types: ["paragraph", "heading"],
    alignments: ["left", "center", "right", "justify"]
  }),
  addGlobalAttributes: ({ options }) => [
    {
      types: options.types,
      attributes: {
        textAlign: {
          default: null,
          parseDOM: (element) => {
            const value = element.style.textAlign;
            return (options.alignments as readonly string[]).includes(value) ? value : undefined;
          },
          renderDOM: (value) =>
            typeof value === "string" && (options.alignments as readonly string[]).includes(value)
              ? { style: `text-align: ${value}` }
              : null
        }
      }
    }
  ],
  addCommands: ({ options }) => {
    const align =
      (value: TextAlignment | null): CommandHandler =>
      (context) => {
        const tr = context.state.tr;
        let changed = false;
        const { from, to } = context.state.selection;
        context.state.doc.nodesBetween(from, to, (node, pos) => {
          if (node.isTextblock && options.types.includes(node.type.name)) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, textAlign: value });
            changed = true;
            return false;
          }
          return true;
        });
        if (!changed) {
          return false;
        }
        context.dispatch?.(tr);
        return true;
      };
    return {
      setTextAlign: (context, value) =>
        options.alignments.includes(value as TextAlignment)
          ? align(value as TextAlignment)(context)
          : false,
      unsetTextAlign: align(null)
    };
  },
  addKeyboardShortcuts: ({ editor }) => ({
    "Mod-Shift-l": () => editor.commands.setTextAlign("left"),
    "Mod-Shift-e": () => editor.commands.setTextAlign("center"),
    "Mod-Shift-r": () => editor.commands.setTextAlign("right"),
    "Mod-Shift-j": () => editor.commands.setTextAlign("justify")
  })
});

const scriptMark = (config: {
  readonly name: "subscript" | "superscript";
  readonly tag: "sub" | "sup";
  readonly verticalAlign: "sub" | "super";
  readonly excludes: string;
  readonly command: string;
  readonly shortcut: string;
}) =>
  Mark.create<HTMLAttributesOptions>({
    name: config.name,
    addOptions: () => ({ HTMLAttributes: {} }),
    spec: ({ options }) =>
      withHTMLAttributes(
        {
          excludes: config.excludes,
          parseDOM: [{ tag: config.tag }, { style: `vertical-align=${config.verticalAlign}` }],
          toDOM: () => [config.tag, 0]
        },
        options.HTMLAttributes
      ),
    addCommands: ({ name }) => ({
      [config.command]: (context) =>
        toggleMark(getMarkType(name, context.schema))(context.state, context.dispatch)
    }),
    addKeyboardShortcuts: ({ name, schema }) => ({
      [config.shortcut]: toggleMark(getMarkType(name, schema))
    })
  });

/** `<sub>` (`toggleSubscript`, `Mod-,`). Excludes superscript. */
export const Subscript = scriptMark({
  name: "subscript",
  tag: "sub",
  verticalAlign: "sub",
  excludes: "superscript",
  command: "toggleSubscript",
  shortcut: "Mod-,"
});

/** `<sup>` (`toggleSuperscript`, `Mod-.`). Excludes subscript. */
export const Superscript = scriptMark({
  name: "superscript",
  tag: "sup",
  verticalAlign: "super",
  excludes: "subscript",
  command: "toggleSuperscript",
  shortcut: "Mod-."
});

// Typed `editor.execute()` / `editor.commands` for these commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    removeEmptyTextStyle: [];
    setColor: [color: string];
    unsetColor: [];
    setFontFamily: [fontFamily: string];
    unsetFontFamily: [];
    setFontSize: [fontSize: string];
    unsetFontSize: [];
    setHighlight: [attributes?: { readonly color?: string }];
    toggleHighlight: [attributes?: { readonly color?: string }];
    unsetHighlight: [];
    setTextAlign: [alignment: TextAlignment];
    unsetTextAlign: [];
    toggleSubscript: [];
    toggleSuperscript: [];
  }
}
