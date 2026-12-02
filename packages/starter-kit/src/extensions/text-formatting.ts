import { toggleMark } from "prosemirror-commands";
import type { Attrs, Mark as DocMark, MarkType } from "prosemirror-model";
import {
  cssValueRules,
  Extension,
  isSafeCssValue,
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
 * Whether `value` is safe inside an inline `style` attribute. Re-exported from
 * `@lexion-rte/core`, where it now lives with `sanitizeStyle` and the CSS allowlists.
 */
export { isSafeCssValue };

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
  /**
   * Classes that also make a `<span>` a `textStyle` mark, e.g. CKEditor 5's named font sizes
   * (`text-tiny`, `text-small`, `text-big`, `text-huge`; see `FontSize`'s `namedSizes`).
   * Default `[]`.
   */
  readonly classes: readonly string[];
  /**
   * Read legacy `<font color size face>` as `textStyle` (`Color`, `FontSize` and
   * `FontFamily` read its attributes). Written back as `<span style>`. Default `false`.
   */
  readonly fontTag: boolean;
}

/** Inline elements a nested `<span>` may sit in and still inherit its outer span's styles. */
const inlineTags = new Set([
  "A",
  "ABBR",
  "B",
  "BIG",
  "CITE",
  "CODE",
  "DEL",
  "EM",
  "FONT",
  "I",
  "INS",
  "MARK",
  "S",
  "SMALL",
  "SPAN",
  "STRIKE",
  "STRONG",
  "SUB",
  "SUP",
  "U"
]);

/**
 * The first value `read` finds on `element` or on an outer `<span>` / `<font>` it is nested
 * in (through inline elements only). A `textStyle` mark replaces the one around it, so the
 * inner span's mark takes the outer span's styles it does not set itself, as CSS inherits
 * them.
 */
const inheritedValue = (element: HTMLElement, read: (element: HTMLElement) => string): string => {
  for (
    let current: HTMLElement | null = element;
    current && inlineTags.has(current.tagName.toUpperCase());
    current = current.parentElement
  ) {
    const tag = current.tagName.toUpperCase();
    if (tag === "SPAN" || tag === "FONT") {
      const value = read(current);
      if (value) {
        return value;
      }
    }
  }
  return "";
};

const isFont = (element: HTMLElement): boolean => element.tagName.toUpperCase() === "FONT";

/** `<font size>` 1–7 in px (the browser defaults). */
const fontTagSizes: Readonly<Record<string, string>> = {
  "1": "10px",
  "2": "13px",
  "3": "16px",
  "4": "18px",
  "5": "24px",
  "6": "32px",
  "7": "48px"
};

export const TextStyle = Mark.create<TextStyleOptions>({
  name: "textStyle",
  addOptions: () => ({
    styleProperties: ["color", "font-family", "font-size"],
    classes: [],
    fontTag: false,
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
          },
          ...(options.classes.length > 0
            ? [
                {
                  tag: "span[class]",
                  getAttrs: (element: HTMLElement) =>
                    (element.getAttribute("class") ?? "")
                      .split(/\s+/)
                      .some((name) => options.classes.includes(name))
                      ? {}
                      : false
                }
              ]
            : []),
          ...(options.fontTag ? [{ tag: "font" }] : [])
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
const createStyleAttribute = <Options extends { readonly types: readonly string[] }>(config: {
  readonly name: string;
  readonly attribute: string;
  readonly cssProperty: string;
  readonly read: (element: HTMLElement, options: Options) => string;
  readonly setCommand: string;
  readonly unsetCommand: string;
  readonly options?: () => Options;
  /** A valid value (after `isSafeCssValue`), or `null`. Default: any safe value. */
  readonly validate?: (value: string, options: Options) => string | null;
  /** DOM attributes for a valid value. Default `style: "<property>: <value>"`. */
  readonly render?: (value: string, options: Options) => Readonly<Record<string, string>>;
}) => {
  const valid = (value: unknown, options: Options): string | null => {
    const safe = cssValue(value);
    return safe === null ? null : config.validate ? config.validate(safe, options) : safe;
  };
  return Extension.create<Options>({
    name: config.name,
    addOptions: config.options ?? (() => ({ types: ["textStyle"] }) as unknown as Options),
    addGlobalAttributes: ({ options }) => [
      {
        types: options.types,
        attributes: {
          [config.attribute]: {
            default: null,
            parseDOM: (element) =>
              valid(
                inheritedValue(element, (current) => config.read(current, options)),
                options
              ) ?? undefined,
            renderDOM: (value) => {
              const safe = valid(value, options);
              if (safe === null) {
                return null;
              }
              return config.render
                ? config.render(safe, options)
                : { style: `${config.cssProperty}: ${safe}` };
            }
          }
        }
      }
    ],
    addCommands: ({ options }) => ({
      [config.setCommand]: (context, value) => {
        const safe = valid(value, options);
        return safe === null
          ? false
          : updateTextStyle(context, "textStyle", { [config.attribute]: safe });
      },
      [config.unsetCommand]: (context) =>
        updateTextStyle(context, "textStyle", { [config.attribute]: null })
    })
  });
};

/** Text color (`setColor("#e11d48")`, `unsetColor()`). Needs `TextStyle`. */
export const Color = createStyleAttribute({
  name: "color",
  attribute: "color",
  cssProperty: "color",
  read: (element) =>
    element.style.color || (isFont(element) ? (element.getAttribute("color") ?? "") : ""),
  setCommand: "setColor",
  unsetCommand: "unsetColor"
});

/** Font family (`setFontFamily("Georgia, serif")`, `unsetFontFamily()`). Needs `TextStyle`. */
export const FontFamily = createStyleAttribute({
  name: "fontFamily",
  attribute: "fontFamily",
  cssProperty: "font-family",
  read: (element) =>
    element.style.fontFamily || (isFont(element) ? (element.getAttribute("face") ?? "") : ""),
  setCommand: "setFontFamily",
  unsetCommand: "unsetFontFamily"
});

/** CKEditor 5's named font sizes, written as classes. */
export const namedFontSizes = ["text-tiny", "text-small", "text-big", "text-huge"] as const;

export interface FontSizeOptions {
  readonly types: readonly string[];
  /**
   * Keep CKEditor 5's named sizes: a `text-tiny`, `text-small`, `text-big` or `text-huge`
   * class is stored as that name (`fontSize: "text-big"`) and written back as the class.
   * Add the classes to `TextStyle`'s `classes` so such spans are read. Default `false`.
   */
  readonly namedSizes: boolean;
}

const isNamedFontSize = (value: string): boolean =>
  (namedFontSizes as readonly string[]).includes(value);

/**
 * Font size (`setFontSize("18px")`, `unsetFontSize()`). Needs `TextStyle`. Reads legacy
 * `<font size="1–7">` as px with `TextStyle`'s `fontTag`.
 */
export const FontSize = createStyleAttribute<FontSizeOptions>({
  name: "fontSize",
  attribute: "fontSize",
  cssProperty: "font-size",
  options: () => ({ types: ["textStyle"], namedSizes: false }),
  read: (element, options) =>
    element.style.fontSize ||
    (isFont(element) ? (fontTagSizes[element.getAttribute("size")?.trim() ?? ""] ?? "") : "") ||
    (options.namedSizes
      ? ((element.getAttribute("class") ?? "").split(/\s+/).find(isNamedFontSize) ?? "")
      : ""),
  validate: (value, options) => (!isNamedFontSize(value) || options.namedSizes ? value : null),
  render: (value) => (isNamedFontSize(value) ? { class: value } : { style: `font-size: ${value}` }),
  setCommand: "setFontSize",
  unsetCommand: "unsetFontSize"
});

/**
 * Background color of text (`setBackgroundColor("#ffff00")`, `unsetBackgroundColor()`), as
 * CKEditor 5's font background color writes it. Needs `TextStyle` with `background-color` in
 * its `styleProperties`. Only colors are kept.
 */
export const BackgroundColor = createStyleAttribute({
  name: "backgroundColor",
  attribute: "backgroundColor",
  cssProperty: "background-color",
  read: (element) => element.style.backgroundColor,
  validate: (value) => (cssValueRules.color(value) ? value : null),
  setCommand: "setBackgroundColor",
  unsetCommand: "unsetBackgroundColor"
});

/**
 * `text-transform` (`uppercase`, `lowercase`, `capitalize`, `none`):
 * `setTextTransform("uppercase")`, `unsetTextTransform()`. Needs `TextStyle` with
 * `text-transform` in its `styleProperties`.
 */
export const TextTransform = createStyleAttribute({
  name: "textTransform",
  attribute: "textTransform",
  cssProperty: "text-transform",
  read: (element) => element.style.getPropertyValue("text-transform"),
  validate: (value) =>
    /^(uppercase|lowercase|capitalize|none)$/i.test(value) ? value.toLowerCase() : null,
  setCommand: "setTextTransform",
  unsetCommand: "unsetTextTransform"
});

export interface HighlightOptions extends HTMLAttributesOptions {
  /** Allow a `color` per highlight. Default `false` (one highlight style, from CSS). */
  readonly multicolor: boolean;
  /**
   * Highlight classes to keep (`<mark class="marker-yellow">`), stored as `className`, with
   * the colors they stand for. `ckeditorHighlightClasses` has CKEditor 5's markers and pens.
   * Other classes are dropped. Default `{}`.
   */
  readonly classes: Readonly<Record<string, HighlightClassStyle>>;
  /**
   * Also write a class's colors as an inline `style`, for renderers without the class CSS
   * (such as PDF renderers). Default `false` (the class only, as CKEditor 5 writes it).
   */
  readonly classStyles: boolean;
}

/** Colors a highlight class stands for. */
export interface HighlightClassStyle {
  readonly backgroundColor?: string;
  readonly color?: string;
}

/** CKEditor 5's default highlight markers and pens, with the colors of its content CSS. */
export const ckeditorHighlightClasses: Readonly<Record<string, HighlightClassStyle>> = {
  "marker-yellow": { backgroundColor: "#fdfd77" },
  "marker-green": { backgroundColor: "#62f962" },
  "marker-pink": { backgroundColor: "#fc7899" },
  "marker-blue": { backgroundColor: "#72ccfd" },
  "pen-red": { color: "#e71313", backgroundColor: "transparent" },
  "pen-green": { color: "#128a00", backgroundColor: "transparent" }
};

const highlightClassOf = (value: unknown, options: HighlightOptions): string | null =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(options.classes, value)
    ? value
    : null;

const classStyleOf = (style: HighlightClassStyle): string =>
  [
    ...(cssValue(style.backgroundColor) && cssValueRules.color(style.backgroundColor?.trim() ?? "")
      ? [`background-color: ${style.backgroundColor?.trim() ?? ""}`]
      : []),
    ...(cssValue(style.color) && cssValueRules.color(style.color?.trim() ?? "")
      ? [`color: ${style.color?.trim() ?? ""}`]
      : [])
  ].join("; ");

const hasClasses = (options: HighlightOptions): boolean => Object.keys(options.classes).length > 0;

const highlightAttributes = (
  type: MarkType,
  value: unknown,
  options: HighlightOptions
): Attrs | null => {
  if (!type.spec.attrs || typeof value !== "object" || value === null) {
    return null;
  }
  const candidate = value as { color?: unknown; className?: unknown };
  const color = options.multicolor ? cssValue(candidate.color) : null;
  const className = hasClasses(options) ? highlightClassOf(candidate.className, options) : null;
  return color || className
    ? {
        ...(options.multicolor ? { color } : {}),
        ...(hasClasses(options) ? { className } : {})
      }
    : null;
};

/** `<mark>` highlight. `==text==` typed or pasted highlights it; `Mod-Shift-h` toggles. */
export const Highlight = Mark.create<HighlightOptions>({
  name: "highlight",
  addOptions: () => ({ multicolor: false, classes: {}, classStyles: false, HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        ...(options.multicolor || hasClasses(options)
          ? {
              attrs: {
                ...(options.multicolor ? { color: { default: null } } : {}),
                ...(hasClasses(options) ? { className: { default: null } } : {})
              }
            }
          : {}),
        parseDOM: [
          {
            tag: "mark",
            getAttrs: (element) => {
              const className = hasClasses(options)
                ? ((element.getAttribute("class") ?? "")
                    .split(/\s+/)
                    .find((name) => highlightClassOf(name, options)) ?? null)
                : undefined;
              const color = options.multicolor
                ? (cssValue(element.getAttribute("data-color")) ??
                  (className ? null : cssValue(element.style.backgroundColor)))
                : undefined;
              return {
                ...(color !== undefined ? { color } : {}),
                ...(className !== undefined ? { className } : {})
              };
            }
          }
        ],
        toDOM: (mark) => {
          const color = options.multicolor ? cssValue(mark.attrs["color"]) : null;
          const className = hasClasses(options)
            ? highlightClassOf(mark.attrs["className"], options)
            : null;
          const classStyle =
            className && options.classStyles ? classStyleOf(options.classes[className] ?? {}) : "";
          return [
            "mark",
            {
              ...(className ? { class: className } : {}),
              ...(color ? { "data-color": color } : {}),
              ...(color
                ? { style: `background-color: ${color}; color: inherit` }
                : classStyle
                  ? { style: classStyle }
                  : {})
            },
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
        const attrs = highlightAttributes(type, value, options);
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
    setBackgroundColor: [color: string];
    unsetBackgroundColor: [];
    setTextTransform: [value: "uppercase" | "lowercase" | "capitalize" | "none"];
    unsetTextTransform: [];
    setHighlight: [attributes?: { readonly color?: string; readonly className?: string }];
    toggleHighlight: [attributes?: { readonly color?: string; readonly className?: string }];
    unsetHighlight: [];
    setTextAlign: [alignment: TextAlignment];
    unsetTextAlign: [];
    toggleSubscript: [];
    toggleSuperscript: [];
  }
}
