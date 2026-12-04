import {
  Extension,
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

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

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
    trailingNode: false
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
