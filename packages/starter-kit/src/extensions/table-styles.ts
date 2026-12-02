/**
 * Table and cell styles as node attributes: read from the `style` attribute text (not CSSOM,
 * so servers using linkedom read the same values) and written back as inline styles. Every
 * value passes `isSafeCssValue` and a per-property rule, when read and again when written.
 */
import { cssValueRules, isSafeCssValue, parseStyle, splitCssTokens } from "@lexion-rte/core";

export type BoxSide = "top" | "right" | "bottom" | "left";

/** One value for all four sides, or a value per side (sides left out are not set). */
export type BoxValue = string | Readonly<Partial<Record<BoxSide, string>>>;

/** Style attributes of a table or cell. `null` means not set. */
export interface TableStyleAttributes {
  readonly backgroundColor: string | null;
  readonly borderColor: BoxValue | null;
  readonly borderStyle: BoxValue | null;
  readonly borderWidth: BoxValue | null;
  readonly width: string | null;
  readonly height: string | null;
}

export interface TableCellStyleAttributes extends TableStyleAttributes {
  readonly padding: BoxValue | null;
  readonly textAlign: string | null;
  readonly verticalAlign: string | null;
}

const sides: readonly BoxSide[] = ["top", "right", "bottom", "left"];
type BorderPart = "width" | "style" | "color";
const borderParts: readonly BorderPart[] = ["width", "style", "color"];
const borderInitial: Readonly<Record<BorderPart, string>> = {
  width: "medium",
  style: "none",
  color: "currentcolor"
};

const isLength = (value: string): boolean => cssValueRules.length(value);
const partRules: Readonly<Record<BorderPart, (value: string) => boolean>> = {
  width: cssValueRules.borderWidth,
  style: cssValueRules.borderStyle,
  color: cssValueRules.color
};
const textAligns = ["left", "right", "center", "justify", "start", "end"];
const verticalAligns = ["top", "middle", "bottom", "baseline"];
const isSize = (value: string): boolean =>
  (isLength(value) && !value.startsWith("-")) || value.toLowerCase() === "auto";
const isPadding = (value: string): boolean => isLength(value) && !value.startsWith("-");

const safe = (value: unknown, rule: (value: string) => boolean): value is string =>
  isSafeCssValue(value) && rule(value.trim());

/** Width, style and color of a `border` / `border-top`… value; left out parts are initial. */
const readBorderShorthand = (value: string): Record<BorderPart, string> | null => {
  const tokens = splitCssTokens(value);
  if (tokens.length < 1 || tokens.length > 3) {
    return null;
  }
  const found: Partial<Record<BorderPart, string>> = {};
  for (const token of tokens) {
    const part =
      !found.style && partRules.style(token)
        ? "style"
        : !found.width && partRules.width(token)
          ? "width"
          : !found.color && partRules.color(token)
            ? "color"
            : null;
    if (!part) {
      return null;
    }
    found[part] = token;
  }
  return { ...borderInitial, ...found };
};

/** 1–4 values in CSS order → a value per side. */
const readBoxValues = (
  value: string,
  rule: (value: string) => boolean
): Record<BoxSide, string> | null => {
  const tokens = splitCssTokens(value);
  const top = tokens[0];
  if (top === undefined || tokens.length > 4 || !tokens.every(rule)) {
    return null;
  }
  const right = tokens[1] ?? top;
  return { top, right, bottom: tokens[2] ?? top, left: tokens[3] ?? right };
};

type SideMap = Partial<Record<BoxSide, string>>;

/** Per-side values → one string when all four sides are equal, else per side; `null` if none. */
const collapseBox = (values: SideMap): BoxValue | null => {
  const set = sides.filter((side) => values[side] !== undefined);
  if (set.length === 0) {
    return null;
  }
  const first = values.top;
  if (set.length === 4 && sides.every((side) => values[side] === first) && first !== undefined) {
    return first;
  }
  return Object.fromEntries(set.map((side) => [side, values[side]]));
};

/** A `BoxValue` as a value per side, keeping only safe values that pass `rule`. */
const expandBox = (value: unknown, rule: (value: string) => boolean): SideMap => {
  if (typeof value === "string") {
    return safe(value, rule) ? { top: value, right: value, bottom: value, left: value } : {};
  }
  if (typeof value !== "object" || value === null) {
    return {};
  }
  const result: SideMap = {};
  for (const side of sides) {
    const sideValue = (value as SideMap)[side];
    if (safe(sideValue, rule)) {
      result[side] = sideValue;
    }
  }
  return result;
};

const setBorderSides = (
  border: Record<BorderPart, SideMap>,
  targets: readonly BoxSide[],
  parts: Record<BorderPart, string> | null
): void => {
  for (const part of parts ? borderParts : []) {
    for (const side of targets) {
      border[part][side] = (parts as Record<BorderPart, string>)[part];
    }
  }
};

const sideProperty = /^(border|padding)-(top|right|bottom|left)$/;
const borderPartProperty = /^border-(width|style|color)$/;
const borderSidePartProperty = /^border-(top|right|bottom|left)-(width|style|color)$/;

/**
 * Reads the style attributes of a table (`cell: false`) or cell from a `style` attribute.
 * Declarations are applied in order, as in CSS; unknown properties and values that are not
 * allowed are ignored.
 */
export const readTableStyles = (style: unknown, cell: boolean): TableCellStyleAttributes => {
  const border: Record<BorderPart, SideMap> = { width: {}, style: {}, color: {} };
  const padding: SideMap = {};
  const single: Record<string, string | null> = {
    backgroundColor: null,
    width: null,
    height: null,
    textAlign: null,
    verticalAlign: null
  };
  const setSingle = (name: string, value: string, rule: (value: string) => boolean): void => {
    if (safe(value, rule)) {
      single[name] = value;
    }
  };
  for (const [property, value] of parseStyle(style)) {
    if (!isSafeCssValue(value)) {
      continue;
    }
    let match: RegExpExecArray | null;
    if (property === "background-color" || property === "background") {
      setSingle("backgroundColor", value, cssValueRules.color);
    } else if (property === "width" || property === "height") {
      setSingle(property, value, isSize);
    } else if (property === "border") {
      setBorderSides(border, sides, readBorderShorthand(value));
    } else if ((match = borderPartProperty.exec(property))) {
      const part = match[1] as BorderPart;
      const values = readBoxValues(value, partRules[part]);
      if (values) {
        Object.assign(border[part], values);
      }
    } else if ((match = borderSidePartProperty.exec(property))) {
      const part = match[2] as BorderPart;
      if (partRules[part](value)) {
        border[part][match[1] as BoxSide] = value;
      }
    } else if ((match = sideProperty.exec(property))) {
      const side = match[2] as BoxSide;
      if (match[1] === "border") {
        setBorderSides(border, [side], readBorderShorthand(value));
      } else if (cell && isPadding(value)) {
        padding[side] = value;
      }
    } else if (cell && property === "padding") {
      const values = readBoxValues(value, isPadding);
      if (values) {
        Object.assign(padding, values);
      }
    } else if (cell && property === "text-align") {
      setSingle("textAlign", value.toLowerCase(), (keyword) => textAligns.includes(keyword));
    } else if (cell && property === "vertical-align") {
      setSingle("verticalAlign", value.toLowerCase(), (keyword) =>
        verticalAligns.includes(keyword)
      );
    }
  }
  return {
    backgroundColor: single["backgroundColor"] ?? null,
    borderColor: collapseBox(border.color),
    borderStyle: collapseBox(border.style),
    borderWidth: collapseBox(border.width),
    width: single["width"] ?? null,
    height: single["height"] ?? null,
    padding: cell ? collapseBox(padding) : null,
    textAlign: single["textAlign"] ?? null,
    verticalAlign: single["verticalAlign"] ?? null
  };
};

const boxText = (values: SideMap): string | null => {
  const { top, right, bottom, left } = values;
  if (top === undefined || right === undefined || bottom === undefined || left === undefined) {
    return null;
  }
  if (left === right) {
    if (bottom === top) {
      return right === top ? top : `${top} ${right}`;
    }
    return `${top} ${right} ${bottom}`;
  }
  return `${top} ${right} ${bottom} ${left}`;
};

/** Border declarations: `border` when all sides match, else per side or per part. */
const writeBorder = (
  attrs: Partial<TableCellStyleAttributes>,
  declarations: Record<string, string>
): void => {
  const parts: Record<BorderPart, SideMap> = {
    width: expandBox(attrs.borderWidth, partRules.width),
    style: expandBox(attrs.borderStyle, partRules.style),
    color: expandBox(attrs.borderColor, partRules.color)
  };
  const complete = (side: BoxSide): boolean =>
    borderParts.every((part) => parts[part][side] !== undefined);
  if (sides.every(complete)) {
    const triples = sides.map((side) =>
      borderParts.map((part) => parts[part][side] as string).join(" ")
    );
    if (triples.every((triple) => triple === triples[0])) {
      declarations["border"] = triples[0] as string;
    } else {
      sides.forEach((side, index) => {
        declarations[`border-${side}`] = triples[index] as string;
      });
    }
    return;
  }
  for (const part of borderParts) {
    const text = boxText(parts[part]);
    if (text !== null) {
      declarations[`border-${part}`] = text;
      continue;
    }
    for (const side of sides) {
      const value = parts[part][side];
      if (value !== undefined) {
        declarations[`border-${side}-${part}`] = value;
      }
    }
  }
};

/**
 * The inline style for table or cell style attributes (`""` when none is set). Values are
 * checked again, so attributes set by commands or loaded from JSON cannot inject CSS.
 */
export const writeTableStyles = (attrs: Partial<TableCellStyleAttributes>): string => {
  const declarations: Record<string, string> = {};
  if (safe(attrs.backgroundColor, cssValueRules.color)) {
    declarations["background-color"] = attrs.backgroundColor;
  }
  writeBorder(attrs, declarations);
  const padding = expandBox(attrs.padding, isPadding);
  const paddingText = boxText(padding);
  if (paddingText !== null) {
    declarations["padding"] = paddingText;
  } else {
    for (const side of sides) {
      if (padding[side] !== undefined) {
        declarations[`padding-${side}`] = padding[side];
      }
    }
  }
  if (safe(attrs.textAlign, (value) => textAligns.includes(value.toLowerCase()))) {
    declarations["text-align"] = attrs.textAlign;
  }
  if (safe(attrs.verticalAlign, (value) => verticalAligns.includes(value.toLowerCase()))) {
    declarations["vertical-align"] = attrs.verticalAlign;
  }
  if (safe(attrs.width, isSize)) {
    declarations["width"] = attrs.width;
  }
  if (safe(attrs.height, isSize)) {
    declarations["height"] = attrs.height;
  }
  return Object.entries(declarations)
    .map(([property, value]) => `${property}: ${value.trim()}`)
    .join("; ");
};

/** Names of the table style attributes (`cell: true` adds the cell-only ones). */
export const tableStyleAttributeNames = (cell: boolean): readonly string[] => [
  "backgroundColor",
  "borderColor",
  "borderStyle",
  "borderWidth",
  "width",
  "height",
  ...(cell ? ["padding", "textAlign", "verticalAlign"] : [])
];
