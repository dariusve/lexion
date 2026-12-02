import {
  cssValueRules,
  Extension,
  isSafeCssDeclaration,
  Mark,
  Node,
  parseStyle,
  type CssAllowlist,
  type LexionExtension,
  type LexionGlobalAttribute
} from "@lexion-rte/core";

/** An exact name (case-insensitive, except for classes) or a pattern. */
export type HtmlMatchPattern = string | RegExp;

/**
 * Which extra HTML an element may keep (in `allow`) or must lose (in `disallow`), as in
 * CKEditor 5's General HTML Support. `name` is the element name (any when left out);
 * `attributes`, `classes` and `styles` are `true` (all) or a list of names / patterns.
 */
export interface HtmlSupportRule {
  readonly name?: HtmlMatchPattern;
  readonly attributes?: true | readonly HtmlMatchPattern[];
  readonly classes?: true | readonly HtmlMatchPattern[];
  readonly styles?: true | readonly HtmlMatchPattern[];
}

export interface HtmlSupportOptions {
  /** What to keep. Default `[]` (nothing). */
  readonly allow: readonly HtmlSupportRule[];
  /** What to drop even when allowed: `disallow` always wins. Default `[]`. */
  readonly disallow: readonly HtmlSupportRule[];
  /** Node types that keep extra HTML, as the `htmlAttributes` attribute. */
  readonly types: readonly string[];
  /**
   * Properties and values a kept style must match, on top of `isSafeCssValue`. Default
   * `defaultHtmlStyleAllowlist`.
   */
  readonly styleAllowlist: CssAllowlist;
  /**
   * Keep extra HTML on `<span>` with the `htmlSpan` mark (`<span class="term" title="…">`).
   * Default `true`.
   */
  readonly span: boolean;
  /**
   * Span styles left to other extensions (`TextStyle`, `Bold`…): the `htmlSpan` mark does not
   * keep them, so they are not written twice. Default `htmlSpanStylesHandledElsewhere`.
   */
  readonly spanStylesHandledElsewhere: readonly string[];
  /** Span classes left to other extensions. Default CKEditor 5's named font sizes. */
  readonly spanClassesHandledElsewhere: readonly string[];
  /**
   * Keep `<div>` as an `html_div` block (`content: "block+"`) instead of dropping it.
   * Default `false`.
   */
  readonly div: boolean;
}

/** Extra HTML kept on a node or `htmlSpan` mark. */
export interface HtmlAttributesValue {
  readonly attributes?: Readonly<Record<string, string>>;
  readonly classes?: readonly string[];
  readonly styles?: Readonly<Record<string, string>>;
}

const lengths = cssValueRules.lengths;
const length = cssValueRules.lengthOrAuto;

/**
 * Style properties `HtmlSupport` keeps by default: text, spacing, borders and sizes, with
 * values checked per property. No positioning, `display`, flex/grid, transforms, `content`
 * or URLs (`isSafeCssValue` refuses those everywhere).
 */
export const defaultHtmlStyleAllowlist: CssAllowlist = {
  color: cssValueRules.color,
  "background-color": cssValueRules.color,
  "font-family": true,
  "font-size": (value) =>
    length(value) || /^(x{0,2}-?(small|large)|medium|smaller|larger)$/i.test(value),
  "font-style": ["normal", "italic", "oblique"],
  "font-weight": (value) => /^(normal|bold|bolder|lighter|[1-9]00)$/i.test(value),
  "font-variant": ["normal", "small-caps"],
  "line-height": cssValueRules.lineHeight,
  "letter-spacing": (value) => length(value) || /^normal$/i.test(value),
  "word-spacing": (value) => length(value) || /^normal$/i.test(value),
  "text-align": ["left", "right", "center", "justify", "start", "end"],
  "text-indent": cssValueRules.length,
  "text-decoration": (value) =>
    value
      .split(/\s+/)
      .every(
        (part) =>
          /^(none|underline|overline|line-through|solid|double|dotted|dashed|wavy)$/i.test(part) ||
          cssValueRules.color(part)
      ),
  "text-transform": ["none", "uppercase", "lowercase", "capitalize"],
  "vertical-align": (value) =>
    length(value) || /^(baseline|sub|super|top|text-top|middle|bottom|text-bottom)$/i.test(value),
  "white-space": ["normal", "nowrap", "pre", "pre-wrap", "pre-line"],
  "word-break": ["normal", "break-all", "keep-all", "break-word"],
  margin: lengths,
  "margin-top": length,
  "margin-right": length,
  "margin-bottom": length,
  "margin-left": length,
  padding: lengths,
  "padding-top": cssValueRules.length,
  "padding-right": cssValueRules.length,
  "padding-bottom": cssValueRules.length,
  "padding-left": cssValueRules.length,
  border: cssValueRules.border,
  "border-top": cssValueRules.border,
  "border-right": cssValueRules.border,
  "border-bottom": cssValueRules.border,
  "border-left": cssValueRules.border,
  "border-color": cssValueRules.colors,
  "border-style": cssValueRules.borderStyles,
  "border-width": cssValueRules.borderWidths,
  "border-collapse": ["collapse", "separate"],
  width: length,
  height: length,
  "min-width": length,
  "max-width": (value) => length(value) || /^none$/i.test(value),
  "min-height": length,
  "max-height": (value) => length(value) || /^none$/i.test(value),
  float: ["left", "right", "none"],
  clear: ["left", "right", "both", "none"],
  "list-style-type": (value) => /^[a-z-]{1,30}$/i.test(value),
  "page-break-before": ["auto", "always", "avoid"],
  "page-break-after": ["auto", "always", "avoid"],
  "page-break-inside": ["auto", "avoid"]
};

/** Styles the starter kit's mark extensions read from `<span>`. */
export const htmlSpanStylesHandledElsewhere: readonly string[] = [
  "color",
  "background-color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-decoration",
  "text-transform",
  "vertical-align"
];

/**
 * Attributes never kept, whatever the rules: event handlers, `style` and `class` (kept
 * separately), and attributes that load URLs or change how the editor behaves. Links and
 * images keep their checked `href` / `src` through their own extensions.
 */
const alwaysDenied =
  /^(on.*|style|class|href|src|srcset|srcdoc|action|formaction|poster|background|cite|longdesc|ping|usemap|codebase|data|manifest|lowsrc|dynsrc|xmlns(:.*)?|xlink:.*|is|contenteditable|draggable|spellcheck|nonce|autofocus|tabindex)$/i;

const attributeNamePattern = /^[a-z_:][a-z0-9_:.-]{0,63}$/i;
const classNamePattern = /^-?[a-z_][\w-]{0,99}$/i;
const maxAttributeValueLength = 1000;

const defaultTypes = [
  "paragraph",
  "heading",
  "blockquote",
  "code_block",
  "bullet_list",
  "ordered_list",
  "list_item",
  "horizontal_rule",
  "image",
  "table",
  "table_row",
  "table_cell",
  "table_header",
  "table_figure",
  "table_caption",
  "image_figure",
  "image_figure_image",
  "image_caption",
  "html_div"
];

const matches = (pattern: HtmlMatchPattern, value: string, caseSensitive: boolean): boolean => {
  if (typeof pattern === "string") {
    return caseSensitive ? pattern === value : pattern.toLowerCase() === value.toLowerCase();
  }
  pattern.lastIndex = 0;
  return pattern.test(value);
};

type Part = "attributes" | "classes" | "styles";

/** Whether `rule` covers `key` of `part`, for element `name` (`null`: any element). */
const ruleCovers = (rule: HtmlSupportRule, name: string | null, part: Part, key: string) => {
  if (name !== null && rule.name !== undefined && !matches(rule.name, name, false)) {
    return false;
  }
  const list = rule[part];
  if (list === undefined) {
    return false;
  }
  return list === true || list.some((pattern) => matches(pattern, key, part === "classes"));
};

/**
 * Whether `key` of `part` may be kept on element `name`. At render time the element name is
 * not known (`null`): then any allow rule allows, and any disallow rule denies.
 */
const isAllowed = (options: HtmlSupportOptions, name: string | null, part: Part, key: string) =>
  options.allow.some((rule) => ruleCovers(rule, name, part, key)) &&
  !options.disallow.some((rule) => ruleCovers(rule, name, part, key));

const cleanAttributes = (
  options: HtmlSupportOptions,
  name: string | null,
  entries: Iterable<[string, string]>
): Record<string, string> | undefined => {
  const kept: Record<string, string> = {};
  for (const [key, value] of entries) {
    const lower = key.toLowerCase();
    if (
      attributeNamePattern.test(lower) &&
      !alwaysDenied.test(lower) &&
      typeof value === "string" &&
      value.length <= maxAttributeValueLength &&
      isAllowed(options, name, "attributes", lower)
    ) {
      kept[lower] = value;
    }
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
};

const cleanClasses = (
  options: HtmlSupportOptions,
  name: string | null,
  classes: Iterable<string>
): string[] | undefined => {
  const kept: string[] = [];
  for (const className of classes) {
    if (
      classNamePattern.test(className) &&
      !kept.includes(className) &&
      isAllowed(options, name, "classes", className)
    ) {
      kept.push(className);
    }
  }
  return kept.length > 0 ? kept : undefined;
};

const cleanStyles = (
  options: HtmlSupportOptions,
  name: string | null,
  entries: Iterable<[string, string]>,
  skip: readonly string[] = []
): Record<string, string> | undefined => {
  const kept: Record<string, string> = {};
  for (const [property, value] of entries) {
    const lower = property.toLowerCase();
    if (
      typeof value === "string" &&
      !skip.includes(lower) &&
      isSafeCssDeclaration(lower, value, options.styleAllowlist) &&
      isAllowed(options, name, "styles", lower)
    ) {
      kept[lower] = value.trim();
    }
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
};

const valueOrNull = (value: HtmlAttributesValue): HtmlAttributesValue | null =>
  value.attributes || value.classes || value.styles ? value : null;

/** Styles and classes another extension handles (on spans). */
interface Skip {
  readonly styles: readonly string[];
  readonly classes: readonly string[];
}
const noSkip: Skip = { styles: [], classes: [] };

/** Reads the extra HTML of `element` that the rules allow. */
const readHtmlAttributes = (
  element: HTMLElement,
  options: HtmlSupportOptions,
  skip: Skip = noSkip
): HtmlAttributesValue | null => {
  const name = element.tagName.toLowerCase();
  const attributes = cleanAttributes(
    options,
    name,
    Array.from(element.attributes, (attribute) => [attribute.name, attribute.value])
  );
  const classes = cleanClasses(
    options,
    name,
    (element.getAttribute("class") ?? "")
      .split(/\s+/)
      .filter((className) => className && !skip.classes.includes(className))
  );
  const styles = cleanStyles(options, name, parseStyle(element.getAttribute("style")), skip.styles);
  return valueOrNull({
    ...(attributes ? { attributes } : {}),
    ...(classes ? { classes } : {}),
    ...(styles ? { styles } : {})
  });
};

/** A stored value, checked again (the document may come from anywhere). */
const checkedValue = (
  value: unknown,
  options: HtmlSupportOptions,
  skip: Skip = noSkip
): HtmlAttributesValue | null => {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const raw = value as { attributes?: unknown; classes?: unknown; styles?: unknown };
  const record = (input: unknown): Array<[string, string]> =>
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? Object.entries(input).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string"
        )
      : [];
  const attributes = cleanAttributes(options, null, record(raw.attributes));
  const classes = Array.isArray(raw.classes)
    ? cleanClasses(
        options,
        null,
        raw.classes.filter(
          (item): item is string => typeof item === "string" && !skip.classes.includes(item)
        )
      )
    : undefined;
  const styles = cleanStyles(options, null, record(raw.styles), skip.styles);
  return valueOrNull({
    ...(attributes ? { attributes } : {}),
    ...(classes ? { classes } : {}),
    ...(styles ? { styles } : {})
  });
};

const renderValue = (value: HtmlAttributesValue | null): Record<string, string> | null => {
  if (!value) {
    return null;
  }
  const style = Object.entries(value.styles ?? {})
    .map(([property, css]) => `${property}: ${css}`)
    .join("; ");
  return {
    ...value.attributes,
    ...(value.classes ? { class: value.classes.join(" ") } : {}),
    ...(style ? { style } : {})
  };
};

/** `value` without what the node renders anyway (`rendered`). */
const pruneValue = (
  value: unknown,
  rendered: Readonly<Record<string, string>>
): HtmlAttributesValue | null => {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const current = value as HtmlAttributesValue;
  const renderedClasses = (rendered["class"] ?? "").split(/\s+/);
  const renderedStyles = new Set(parseStyle(rendered["style"]).map(([property]) => property));
  const attributes = Object.entries(current.attributes ?? {}).filter(([key]) => !(key in rendered));
  const classes = (current.classes ?? []).filter((name) => !renderedClasses.includes(name));
  const styles = Object.entries(current.styles ?? {}).filter(
    ([property]) => !renderedStyles.has(property)
  );
  return valueOrNull({
    ...(attributes.length > 0 ? { attributes: Object.fromEntries(attributes) } : {}),
    ...(classes.length > 0 ? { classes } : {}),
    ...(styles.length > 0 ? { styles: Object.fromEntries(styles) } : {})
  });
};

const htmlAttribute = (options: HtmlSupportOptions): LexionGlobalAttribute => ({
  default: null,
  keepExisting: true,
  parseDOM: (element) => readHtmlAttributes(element, options) ?? undefined,
  renderDOM: (value) => renderValue(checkedValue(value, options)),
  prune: pruneValue
});

const spanSkip = (options: HtmlSupportOptions): Skip => ({
  styles: options.spanStylesHandledElsewhere,
  classes: options.spanClassesHandledElsewhere
});

/**
 * `<span>` with extra HTML (`HtmlSupport`'s `span` option). It does not consume the span, so
 * `TextStyle` and other marks still read it.
 */
const createHtmlSpan = (support: HtmlSupportOptions) =>
  Mark.create({
    name: "htmlSpan",
    spec: () => ({
      attrs: { htmlAttributes: { default: null } },
      excludes: "",
      parseDOM: [
        {
          tag: "span",
          priority: 60,
          consuming: false,
          getAttrs: (element: HTMLElement) => {
            const value = readHtmlAttributes(element, support, spanSkip(support));
            return value ? { htmlAttributes: value } : false;
          }
        }
      ],
      toDOM: (mark) => [
        "span",
        renderValue(checkedValue(mark.attrs["htmlAttributes"], support, spanSkip(support))) ?? {},
        0
      ]
    })
  });

/** `<div>` kept as a block container (`HtmlSupport`'s `div` option). */
const HtmlDiv = Node.create({
  name: "html_div",
  spec: () => ({
    group: "block",
    content: "block+",
    defining: true,
    parseDOM: [{ tag: "div", priority: 40 }],
    toDOM: () => ["div", 0]
  })
});

const emptyOptions: HtmlSupportOptions = {
  allow: [],
  disallow: [],
  types: defaultTypes,
  styleAllowlist: defaultHtmlStyleAllowlist,
  span: true,
  spanStylesHandledElsewhere: htmlSpanStylesHandledElsewhere,
  spanClassesHandledElsewhere: ["text-tiny", "text-small", "text-big", "text-huge"],
  div: false
};

/**
 * Keeps extra attributes, classes and styles on the elements the schema knows, like
 * CKEditor 5's General HTML Support, as the `htmlAttributes` attribute
 * (`{ attributes, classes, styles }`):
 *
 * ```ts
 * HtmlSupport.configure({
 *   allow: [{ name: /^(p|span|div)$/, classes: true, attributes: [/^data-/] }],
 *   disallow: [{ classes: [/^internal-/] }]
 * })
 * ```
 *
 * Nothing is kept until `allow` says so, and `disallow` always wins. Whatever the rules say,
 * event handlers and URL-loading attributes are dropped, styles must pass `isSafeCssValue`
 * and `styleAllowlist`, and everything is checked again when written. What the node already
 * writes itself (or another extension writes) is not stored twice and always wins.
 * `<span>` gets an `htmlSpan` mark (`span` option) and `<div>` an `html_div` block (`div`
 * option, off by default).
 */
export const HtmlSupport = Extension.create<HtmlSupportOptions>({
  name: "htmlSupport",
  addOptions: () => ({ ...emptyOptions }),
  addExtensions: ({ options }) => {
    const extensions: LexionExtension[] = [];
    if (options.span) {
      extensions.push(createHtmlSpan(options));
    }
    if (options.div) {
      extensions.push(HtmlDiv);
    }
    return extensions;
  },
  addGlobalAttributes: ({ options }) => [
    { types: options.types, attributes: { htmlAttributes: htmlAttribute(options) } }
  ]
});
