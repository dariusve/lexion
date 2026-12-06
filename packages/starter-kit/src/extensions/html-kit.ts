import {
  Extension,
  cssValueRules,
  type CssAllowlist,
  type DeepPartial,
  type LexionExtension,
  type LexionExtensionDefinition
} from "@lexion-rte/core";

import { StarterKit, type StarterKitOptions } from "../starter-kit.js";
import { BlockStyles } from "./block-styles.js";
import { ListStyles } from "./list-styles.js";
import { TableKit, type TableKitOptions } from "./table.js";
import {
  BackgroundColor,
  Color,
  FontFamily,
  FontSize,
  Highlight,
  Subscript,
  Superscript,
  TextAlign,
  TextStyle
} from "./text-formatting.js";

type OptionsOf<Definition> =
  Definition extends LexionExtensionDefinition<infer Options, infer _Storage> ? Options : never;

/** `false` leaves the extension out; an object configures it (merged over the kit's defaults). */
type Toggle<Options> = false | DeepPartial<Options>;

export interface HtmlKitOptions {
  readonly starterKit?: Toggle<StarterKitOptions>;
  readonly textStyle?: Toggle<OptionsOf<typeof TextStyle>>;
  readonly color?: Toggle<OptionsOf<typeof Color>>;
  readonly backgroundColor?: Toggle<OptionsOf<typeof BackgroundColor>>;
  readonly fontFamily?: Toggle<OptionsOf<typeof FontFamily>>;
  readonly fontSize?: Toggle<OptionsOf<typeof FontSize>>;
  readonly highlight?: Toggle<OptionsOf<typeof Highlight>>;
  readonly textAlign?: Toggle<OptionsOf<typeof TextAlign>>;
  readonly subscript?: Toggle<OptionsOf<typeof Subscript>>;
  readonly superscript?: Toggle<OptionsOf<typeof Superscript>>;
  readonly blockStyles?: Toggle<OptionsOf<typeof BlockStyles>>;
  readonly listStyles?: Toggle<OptionsOf<typeof ListStyles>>;
  readonly tableKit?: Toggle<TableKitOptions>;
}

type AnyDefinition = LexionExtensionDefinition<unknown, unknown>;

/** Plain objects only: arrays, regular expressions and class instances are values. */
const isObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
};

const sides = ["top", "right", "bottom", "left"] as const;
const sideRules = (prefix: string, rule: (value: string) => boolean): Record<string, typeof rule> =>
  Object.fromEntries(sides.map((side) => [`${prefix}-${side}`, rule]));
/**
 * The inline styles `HtmlKit` keeps, as a paste allowlist (`PasteCleanup`'s `styles`, set by
 * `HtmlKit`): bold, italic, underline and strike written as styles, text color, background,
 * font family and size, alignment, indent, line height, list style, sub/superscript, and
 * table, cell and figure sizes, borders, padding and backgrounds. Extend it with
 * `HtmlKit.configure({ starterKit: { pasteCleanup: { styles: { … } } } })`.
 */
export const htmlKitPasteStyles: CssAllowlist = {
  "font-weight": (value) => /^(?:normal|bold|bolder|lighter|[1-9]00)$/i.test(value),
  "font-style": cssValueRules.keywords("normal", "italic", "oblique"),
  "text-decoration": (value) =>
    /^(?:none|underline|line-through)(?:\s+(?:underline|line-through))?$/i.test(value),
  "text-decoration-line": (value) =>
    /^(?:none|underline|line-through)(?:\s+(?:underline|line-through))?$/i.test(value),
  color: cssValueRules.color,
  "background-color": cssValueRules.color,
  background: cssValueRules.color,
  "font-family": (value) => /^[\w\s,"'-]+$/.test(value),
  "font-size": cssValueRules.length,
  "text-align": cssValueRules.keywords("left", "center", "right", "justify", "start", "end"),
  "vertical-align": cssValueRules.keywords("top", "middle", "bottom", "baseline", "sub", "super"),
  "margin-left": cssValueRules.length,
  "line-height": cssValueRules.lineHeight,
  "list-style-type": (value) => /^[a-z-]+$/i.test(value),
  width: cssValueRules.lengthOrAuto,
  height: cssValueRules.lengthOrAuto,
  float: cssValueRules.keywords("left", "right", "none"),
  border: cssValueRules.border,
  "border-width": cssValueRules.borderWidths,
  "border-style": cssValueRules.borderStyles,
  "border-color": cssValueRules.colors,
  ...sideRules("border", cssValueRules.border),
  ...Object.fromEntries(
    sides.flatMap((side) => [
      [`border-${side}-width`, cssValueRules.borderWidth],
      [`border-${side}-style`, cssValueRules.borderStyle],
      [`border-${side}-color`, cssValueRules.color]
    ])
  ),
  padding: cssValueRules.lengths,
  ...sideRules("padding", cssValueRules.length)
};

/** Deep merge of plain objects; arrays and other values from `override` replace `base`. */
const merge = (base: unknown, override: unknown): unknown => {
  if (!isObject(base) || !isObject(override)) {
    return override === undefined ? base : override;
  }
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] = merge(base[key], value);
  }
  return result;
};

/**
 * The kit's defaults: what HTML saved by a typical rich-text editor carries. Every value is
 * only a default; `HtmlKit.configure()` overrides it.
 */
export const htmlKitDefaults = {
  starterKit: {
    image: { figure: true, dimensions: true, allowBase64: true },
    // Saved HTML should come back without an extra empty paragraph after a final table or
    // heading.
    trailingNode: false,
    // Pasted content keeps the same styles as stored HTML, and nothing more.
    pasteCleanup: { styles: htmlKitPasteStyles }
  },
  textStyle: { styleProperties: ["color", "font-family", "font-size", "background-color"] },
  color: {},
  backgroundColor: {},
  fontFamily: {},
  fontSize: {},
  highlight: { multicolor: true },
  textAlign: {},
  subscript: {},
  superscript: {},
  blockStyles: {},
  listStyles: {},
  tableKit: { styles: true, scope: true, headerRowsInThead: true, columnWidths: true, figure: true }
} as const satisfies { readonly [Key in keyof HtmlKitOptions]-?: object };

/** Bundle order: also the schema order of the marks and nodes these add. */
const bundle: ReadonlyArray<readonly [keyof HtmlKitOptions, AnyDefinition]> = [
  ["starterKit", StarterKit],
  ["textStyle", TextStyle],
  ["color", Color],
  ["backgroundColor", BackgroundColor],
  ["fontFamily", FontFamily],
  ["fontSize", FontSize],
  ["highlight", Highlight],
  ["textAlign", TextAlign],
  ["subscript", Subscript],
  ["superscript", Superscript],
  ["blockStyles", BlockStyles],
  ["listStyles", ListStyles],
  ["tableKit", TableKit]
] as unknown as ReadonlyArray<readonly [keyof HtmlKitOptions, AnyDefinition]>;

/**
 * Everything needed to open and save HTML as commonly written by rich-text editors, in one
 * extension: `StarterKit` (with image figures, `width`/`height` and base64 images), text
 * styles (color, background, font family and size, highlight, sub/superscript), alignment,
 * block and list styles, and `TableKit` (cell styles, `<thead>`, column widths and table
 * figures). Use the same configuration in every editor and server that reads the documents.
 *
 * ```ts
 * new LexionEditor({ extensions: [HtmlKit] })
 * HtmlKit.configure({ starterKit: { image: { allowBase64: false } }, highlight: false })
 * ```
 *
 * Not included: `HtmlSupport` (keeps arbitrary attributes; add it when unknown markup must
 * survive) and editor behaviors such as `Placeholder`.
 */
export const HtmlKit = Extension.create<HtmlKitOptions>({
  name: "html-kit",
  addOptions: () => ({}),
  addExtensions: ({ options }) => {
    const extensions: LexionExtension[] = [];
    for (const [optionName, definition] of bundle) {
      const setting = options[optionName];
      if (setting === false) {
        continue;
      }
      const configured = merge(htmlKitDefaults[optionName], setting);
      extensions.push(
        isObject(configured) && Object.keys(configured).length > 0
          ? definition.configure(configured as never)
          : definition
      );
    }
    return extensions;
  }
});
