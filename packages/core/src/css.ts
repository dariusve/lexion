/**
 * Safe inline CSS: value checks, a `style` attribute parser and per-property allowlists.
 * Pure string functions (no DOM, no CSSOM), so browsers and servers give the same result.
 */

/** Longest value `isSafeCssValue` accepts. */
export const MAX_CSS_VALUE_LENGTH = 100;

// C0 controls except tab, line feed, form feed and carriage return (CSS whitespace), DEL, C1.
const controlCharacters = /[\u0000-\u0008\u000b\u000e-\u001f\u007f-\u009f]/;
// Declaration and block separators, markup, escapes, at-rules, `!important`, comments.
const forbiddenCharacters = /[;{}<>\\@!]|\/\*|\*\//;
// Functions that load resources, run script (old IE) or read values from elsewhere.
const forbiddenFunctions =
  /(?:url|expression|var|env|attr|image|image-set|cross-fade|element|src|paint)\(/;
const forbiddenSchemes = /(?:javascript|vbscript|livescript|data):/;

const isBalanced = (value: string): boolean => {
  let depth = 0;
  let quote: string | null = null;
  for (const character of value) {
    if (quote) {
      if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
      if (depth < 0) {
        return false;
      }
    }
  }
  return depth === 0 && quote === null;
};

/**
 * Whether `value` is safe as one value inside an inline `style` attribute: a short string
 * that cannot add declarations or rules, has no escapes, comments, control characters or
 * unbalanced quotes/brackets, and calls no `url()`, `expression()`, `var()`, `image-set()`
 * or similar function, nor a `javascript:` / `data:` scheme. Whitespace (including
 * whitespace inserted to split a keyword) and case do not get around the checks.
 */
export const isSafeCssValue = (value: unknown): value is string => {
  if (typeof value !== "string") {
    return false;
  }
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    value.length > MAX_CSS_VALUE_LENGTH ||
    controlCharacters.test(value) ||
    forbiddenCharacters.test(value) ||
    !isBalanced(value)
  ) {
    return false;
  }
  const compact = value.replace(/\s+/g, "").toLowerCase();
  return !forbiddenFunctions.test(compact) && !forbiddenSchemes.test(compact);
};

/** A property name: lower case, optional vendor prefix; custom properties (`--x`) are not. */
const propertyPattern = /^-?[a-z][a-z0-9-]*$/;

/**
 * Splits a `style` attribute into `[property, value]` pairs, in order. Semicolons inside
 * quotes or brackets do not split. Property names are lower-cased; values are trimmed but
 * not checked (see `sanitizeStyle`). Declarations without a property name or value are
 * left out, as are custom properties.
 */
export const parseStyle = (style: unknown): Array<[property: string, value: string]> => {
  if (typeof style !== "string") {
    return [];
  }
  const declarations: string[] = [];
  let current = "";
  let depth = 0;
  let quote: string | null = null;
  for (const character of style) {
    if (quote) {
      if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth = Math.max(0, depth - 1);
    } else if (character === ";" && depth === 0) {
      declarations.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  declarations.push(current);

  const pairs: Array<[string, string]> = [];
  for (const declaration of declarations) {
    const colon = declaration.indexOf(":");
    if (colon < 0) {
      continue;
    }
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (propertyPattern.test(property) && value.length > 0) {
      pairs.push([property, value]);
    }
  }
  return pairs;
};

/**
 * What a property accepts, on top of `isSafeCssValue`: `true` (any safe value), a pattern,
 * a list of keywords (case-insensitive) or a predicate.
 */
export type CssValueRule = true | RegExp | readonly string[] | ((value: string) => boolean);

/** The properties that may be kept, each with the values it accepts. */
export type CssAllowlist = Readonly<Record<string, CssValueRule>>;

const matchesRule = (rule: CssValueRule, value: string): boolean => {
  if (rule === true) {
    return true;
  }
  if (rule instanceof RegExp) {
    return rule.test(value);
  }
  if (typeof rule === "function") {
    return rule(value);
  }
  const lower = value.toLowerCase();
  return rule.some((keyword) => keyword.toLowerCase() === lower);
};

/** Whether `property: value` is allowed by `allowlist` and safe. */
export const isSafeCssDeclaration = (
  property: string,
  value: unknown,
  allowlist: CssAllowlist
): value is string => {
  const rule = Object.prototype.hasOwnProperty.call(allowlist, property)
    ? allowlist[property]
    : undefined;
  return rule !== undefined && isSafeCssValue(value) && matchesRule(rule, value.trim());
};

/**
 * The declarations of `style` that `allowlist` allows and that are safe, as
 * `{ property: value }`. A later declaration of a property replaces an earlier one, as in
 * CSS; an unsafe later value drops the property instead of falling back to an earlier one.
 */
export const sanitizeStyle = (style: unknown, allowlist: CssAllowlist): Record<string, string> => {
  const result: Record<string, string> = {};
  for (const [property, value] of parseStyle(style)) {
    if (!Object.prototype.hasOwnProperty.call(allowlist, property)) {
      continue;
    }
    if (isSafeCssDeclaration(property, value, allowlist)) {
      result[property] = value.trim();
    } else {
      delete result[property];
    }
  }
  return result;
};

/**
 * Writes declarations as a `style` attribute value (`"color: red; width: 50%"`), skipping
 * `null`/`undefined` and anything unsafe. Returns `""` when nothing is left.
 */
export const serializeStyle = (
  declarations: Readonly<Record<string, string | null | undefined>>
): string =>
  Object.entries(declarations)
    .filter(
      (entry): entry is [string, string] =>
        propertyPattern.test(entry[0]) && isSafeCssValue(entry[1])
    )
    .map(([property, value]) => `${property}: ${value.trim()}`)
    .join("; ");

/** Splits a value on whitespace outside brackets: `1px solid rgb(0, 0, 0)` → 3 tokens. */
export const splitCssTokens = (value: string): string[] => {
  const tokens: string[] = [];
  let current = "";
  let depth = 0;
  for (const character of value.trim()) {
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth = Math.max(0, depth - 1);
    } else if (/\s/.test(character) && depth === 0) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }
    current += character;
  }
  if (current) {
    tokens.push(current);
  }
  return tokens;
};

const number = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)`;
const lengthPattern = new RegExp(
  String.raw`^(?:0|${number}(?:px|pt|pc|em|rem|ex|ch|%|cm|mm|in|q|vw|vh|vmin|vmax))$`,
  "i"
);
const hexColorPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const functionColorPattern = new RegExp(
  String.raw`^(?:rgba?|hsla?)\(\s*${number}(?:deg|%)?(?:\s*[,\s]\s*${number}%?){2}(?:\s*[,/]\s*${number}%?)?\s*\)$`,
  "i"
);
// CSS Color Module Level 4 named colors, plus `transparent` and `currentcolor`.
const namedColors = new Set(
  (
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue " +
    "blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk " +
    "crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki " +
    "darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen " +
    "darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue " +
    "dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite " +
    "gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
    "lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan " +
    "lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen " +
    "lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen " +
    "magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen " +
    "mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream " +
    "mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid " +
    "palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum " +
    "powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
    "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen " +
    "steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow " +
    "yellowgreen transparent currentcolor"
  ).split(" ")
);

const isColor = (value: string): boolean =>
  hexColorPattern.test(value) ||
  functionColorPattern.test(value) ||
  namedColors.has(value.toLowerCase());
const isLength = (value: string): boolean => lengthPattern.test(value);

const borderStyles = [
  "none",
  "hidden",
  "dotted",
  "dashed",
  "solid",
  "double",
  "groove",
  "ridge",
  "inset",
  "outset"
] as const;
const borderWidthKeywords = ["thin", "medium", "thick"] as const;
const globalKeywords = ["inherit", "initial", "unset"] as const;

const isKeyword = (keywords: readonly string[], value: string): boolean =>
  keywords.includes(value.toLowerCase());
const isBorderStyle = (value: string): boolean => isKeyword(borderStyles, value);
const isBorderWidth = (value: string): boolean =>
  isLength(value) || isKeyword(borderWidthKeywords, value);

/** One to four tokens, each passing `test` (padding, margin, border-width…). */
const oneToFour =
  (test: (value: string) => boolean) =>
  (value: string): boolean => {
    const tokens = splitCssTokens(value);
    return tokens.length >= 1 && tokens.length <= 4 && tokens.every(test);
  };

/** `border` shorthand: at most one width, one style and one color, in any order. */
const isBorder = (value: string): boolean => {
  if (isKeyword(globalKeywords, value)) {
    return true;
  }
  const tokens = splitCssTokens(value);
  if (tokens.length < 1 || tokens.length > 3) {
    return false;
  }
  let width = false;
  let style = false;
  let color = false;
  for (const token of tokens) {
    if (!style && isBorderStyle(token)) {
      style = true;
    } else if (!width && isBorderWidth(token)) {
      width = true;
    } else if (!color && isColor(token)) {
      color = true;
    } else {
      return false;
    }
  }
  return true;
};

/**
 * Ready-made `CssValueRule`s for building allowlists:
 *
 * ```ts
 * const cellStyles: CssAllowlist = {
 *   "background-color": cssValueRules.color,
 *   border: cssValueRules.border,
 *   padding: cssValueRules.lengths,
 *   "vertical-align": cssValueRules.keywords("top", "middle", "bottom")
 * };
 * ```
 */
export const cssValueRules = {
  /** Hex, `rgb()`/`rgba()`/`hsl()`/`hsla()` with numbers, or a color keyword. */
  color: isColor,
  /** `0` or a number with a unit (`px`, `pt`, `em`, `rem`, `%`, `cm`, `mm`, `in`…). */
  length: isLength,
  /** A length or `auto`. */
  lengthOrAuto: (value: string): boolean => isLength(value) || value.toLowerCase() === "auto",
  /** One to four lengths (`padding`, `margin`). */
  lengths: oneToFour((value) => isLength(value) || value.toLowerCase() === "auto"),
  /** A border style keyword (`solid`, `dashed`…). */
  borderStyle: isBorderStyle,
  /** One to four border styles (`border-style`). */
  borderStyles: oneToFour(isBorderStyle),
  /** A length or `thin`/`medium`/`thick`. */
  borderWidth: isBorderWidth,
  /** One to four border widths (`border-width`). */
  borderWidths: oneToFour(isBorderWidth),
  /** One to four colors (`border-color`). */
  colors: oneToFour(isColor),
  /** `border` shorthand (and `border-top`…): width, style and color in any order. */
  border: isBorder,
  /** `normal`, a unitless number or a length (`line-height`). */
  lineHeight: (value: string): boolean =>
    value.toLowerCase() === "normal" || new RegExp(`^${number}$`).test(value) || isLength(value),
  /** Exactly one of `keywords`, case-insensitive. */
  keywords: (...keywords: readonly string[]): readonly string[] => keywords
} as const;
