/**
 * HTML equivalence for round-trip tests: two HTML strings are equivalent when they have the
 * same elements, text and attributes, ignoring attribute order, class order, style
 * declaration order, whitespace between blocks and how styles are written (`border: 1px solid
 * red` equals its twelve longhands). Parsing always uses linkedom, and styles are read from
 * the attribute text with `parseStyle` (linkedom has no CSSOM), so the result is the same in
 * browsers and on servers. linkedom does not apply every HTML5 parser fix-up; rows directly
 * in a `<table>` are put in an implied `<tbody>` here, as browsers do.
 */
import { cssValueRules, parseStyle, splitCssTokens } from "@lexion-rte/core";
import { parseHTML as parseWithLinkedom } from "linkedom";

export interface CompareHTMLOptions {
  /** Attributes to leave out on every element: exact names or patterns (`/^data-/`). */
  readonly ignoreAttributes?: ReadonlyArray<string | RegExp>;
  /**
   * `"collapse"` (default): runs of spaces, tabs and line breaks count as one space, and
   * whitespace at the edges of block elements is ignored. `"preserve"`: text must match
   * exactly. A non-breaking space (`&nbsp;`) is never whitespace here.
   */
  readonly whitespace?: "collapse" | "preserve";
  /**
   * Treat a `<span>` whose only child is another `<span>` as one span with both styles
   * (inner declarations win), when neither has attributes other than `style`. Some
   * editors write one span per font feature (`<span style="color:red"><span
   * style="font-size:12pt">`); Lexion writes one `textStyle` span. Default `false`.
   */
  readonly mergeNestedSpans?: boolean;
  /** Stop after this many differences (default 50). */
  readonly maxDifferences?: number;
}

export type HTMLDifferenceKind =
  "tag" | "attribute" | "class" | "style" | "text" | "missing" | "extra";

export interface HTMLDifference {
  readonly kind: HTMLDifferenceKind;
  /** Where it is: `/figure[1]/table[1]/tbody[1]/tr[2]/td[1]`. */
  readonly path: string;
  /** The attribute or style property, for `attribute` and `style` differences. */
  readonly name?: string | undefined;
  /** `undefined` when absent on that side. */
  readonly expected?: string | undefined;
  readonly actual?: string | undefined;
  /** One readable line. */
  readonly message: string;
}

export interface HTMLComparison {
  readonly equal: boolean;
  readonly differences: readonly HTMLDifference[];
}

interface TextNode {
  readonly type: "text";
  readonly text: string;
}

interface ElementNode {
  readonly type: "element";
  readonly tag: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly classes: readonly string[];
  readonly style: Readonly<Record<string, string>>;
  readonly children: readonly HTMLNode[];
}

type HTMLNode = TextNode | ElementNode;

// --- Styles -------------------------------------------------------------------------------

const sides = ["top", "right", "bottom", "left"] as const;

/** 1–4 values → the value of each side, as in CSS. */
const boxValues = (value: string): Record<(typeof sides)[number], string> | null => {
  const tokens = splitCssTokens(value);
  const top = tokens[0];
  if (top === undefined || tokens.length > 4) {
    return null;
  }
  const right = tokens[1] ?? top;
  return { top, right, bottom: tokens[2] ?? top, left: tokens[3] ?? right };
};

const borderInitial = { width: "medium", style: "none", color: "currentcolor" } as const;
const globalKeywords = new Set(["inherit", "initial", "unset", "revert", "revert-layer"]);

/** `border` / `border-top`… value → width, style and color (initial values when left out). */
const borderParts = (value: string): Record<keyof typeof borderInitial, string> | null => {
  if (globalKeywords.has(value)) {
    return { width: value, style: value, color: value };
  }
  const tokens = splitCssTokens(value);
  if (tokens.length < 1 || tokens.length > 3) {
    return null;
  }
  const parts: Partial<Record<keyof typeof borderInitial, string>> = {};
  for (const token of tokens) {
    if (!parts.style && cssValueRules.borderStyle(token)) {
      parts.style = token;
    } else if (!parts.width && cssValueRules.borderWidth(token)) {
      parts.width = token;
    } else if (!parts.color && cssValueRules.color(token)) {
      parts.color = token;
    } else {
      return null;
    }
  }
  return { ...borderInitial, ...parts };
};

/** The longhands a shorthand declaration stands for, or `null` to keep it as written. */
const expandDeclaration = (property: string, value: string): Array<[string, string]> | null => {
  if (property === "margin" || property === "padding") {
    const values = boxValues(value);
    return values && sides.map((side) => [`${property}-${side}`, values[side]]);
  }
  const boxPart = /^border-(width|style|color)$/.exec(property);
  if (boxPart) {
    const values = boxValues(value);
    return values && sides.map((side) => [`border-${side}-${boxPart[1]}`, values[side]]);
  }
  const border = /^border(?:-(top|right|bottom|left))?$/.exec(property);
  if (border) {
    const parts = borderParts(value);
    if (!parts) {
      return null;
    }
    const targets = border[1] ? [border[1]] : sides;
    return targets.flatMap((side) =>
      (["width", "style", "color"] as const).map((part): [string, string] => [
        `border-${side}-${part}`,
        parts[part]
      ])
    );
  }
  if (property === "background" && cssValueRules.color(value)) {
    return [["background-color", value]];
  }
  return null;
};

const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value));
// Round half up after dropping float noise (76.4999… is 76.5, which browsers round to 77).
const channel = (value: number): number => Math.round(Math.round(clamp(value, 255) * 1e6) / 1e6);

/** `"50%"` → 0.5 × `scale`; `"128"` → 128. */
const numberOf = (text: string, scale: number): number | null => {
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(%|deg)?$/.exec(text);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  return match[2] === "%" ? (value / 100) * scale : value;
};

const rgbText = (r: number, g: number, b: number, alpha: number): string =>
  alpha >= 1
    ? `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`
    : `rgba(${channel(r)}, ${channel(g)}, ${channel(b)}, ${Math.round(clamp(alpha, 1) * 1000) / 1000})`;

const hslToRgb = (h: number, s: number, l: number): [number, number, number] => {
  const hue = (((h % 360) + 360) % 360) / 60;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs((hue % 2) - 1));
  const m = l - chroma / 2;
  const [r, g, b] =
    hue < 1
      ? [chroma, x, 0]
      : hue < 2
        ? [x, chroma, 0]
        : hue < 3
          ? [0, chroma, x]
          : hue < 4
            ? [0, x, chroma]
            : hue < 5
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
};

/**
 * A hex, `rgb()`/`rgba()` or `hsl()`/`hsla()` color as `rgb(r, g, b)` (or `rgba(…, a)`),
 * the way browsers serialize it, so `#ff0000`, `rgb(255,0,0)` and `hsl(0, 100%, 50%)` match.
 * Named colors and anything else: `null` (compared as written).
 */
const normalizeColor = (token: string): string | null => {
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(token)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex;
    const [r, g, b, a = 255] = (full.match(/../g) ?? []).map((pair) => parseInt(pair, 16));
    return rgbText(r ?? 0, g ?? 0, b ?? 0, a / 255);
  }
  const call = /^(rgba?|hsla?)\((.*)\)$/.exec(token);
  if (!call?.[1] || call[2] === undefined) {
    return null;
  }
  const parts = call[2].split(/\s*[,/]\s*|\s+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) {
    return null;
  }
  const alpha = parts[3] === undefined ? 1 : numberOf(parts[3], 1);
  if (call[1].startsWith("rgb")) {
    const [r, g, b] = parts.slice(0, 3).map((part) => numberOf(part, 255));
    return r == null || g == null || b == null || alpha == null ? null : rgbText(r, g, b, alpha);
  }
  const h = numberOf((parts[0] ?? "").replace(/deg$/, ""), 360);
  const sat = numberOf(parts[1] ?? "", 1);
  const light = numberOf(parts[2] ?? "", 1);
  if (h == null || sat == null || light == null || alpha == null) {
    return null;
  }
  return rgbText(...hslToRgb(h, clamp(sat, 1), clamp(light, 1)), alpha);
};

/**
 * Lower case outside quotes (quoted text such as font names keeps its case), single quotes as
 * double, and one spelling of spacing, zero lengths and colors (see `normalizeColor`).
 */
const normalizeValue = (value: string): string => {
  let result = "";
  let quote: string | null = null;
  for (const character of value.trim()) {
    if (quote) {
      result += character === quote ? '"' : character;
      if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
      result += '"';
    } else {
      result += character.toLowerCase();
    }
  }
  return splitCssTokens(
    result
      .replace(/\s+/g, " ")
      .replace(/\s*,\s*/g, ", ")
      .replace(/\(\s+/g, "(")
      .replace(/\s+\)/g, ")")
      .replace(/\s*\/\s*/g, "/")
  )
    .map((token) =>
      /^[+-]?0*\.?0+(?:[a-z]+|%)?$/.test(token) ? "0" : (normalizeColor(token) ?? token)
    )
    .join(" ");
};

/**
 * A `style` attribute as longhand declarations with normalized values, sorted by property.
 * Expands `margin`, `padding`, `border`, `border-top|right|bottom|left`,
 * `border-width|style|color` and a color-only `background`; other shorthands are kept as
 * written. A later declaration replaces an earlier one, as in CSS.
 */
export const expandStyle = (style: string): Record<string, string> => {
  const declarations = new Map<string, string>();
  for (const [property, rawValue] of parseStyle(style)) {
    const value = normalizeValue(rawValue);
    for (const [longhand, longhandValue] of expandDeclaration(property, value) ?? [
      [property, value]
    ]) {
      declarations.delete(longhand);
      declarations.set(longhand, longhandValue);
    }
  }
  return Object.fromEntries(sortedEntries(declarations));
};

// --- Tree ---------------------------------------------------------------------------------

const blockTags = new Set(
  (
    "address article aside blockquote body caption col colgroup dd details div dl dt fieldset " +
    "figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section " +
    "summary table tbody td tfoot th thead tr ul"
  ).split(" ")
);
const booleanAttributes = new Set(
  "checked disabled hidden open readonly required reversed selected".split(" ")
);
const preformattedTags = new Set(["pre", "textarea"]);
const htmlWhitespace = /[ \t\n\r\f]+/g;

const isBlock = (node: HTMLNode | undefined): boolean =>
  node?.type === "element" && blockTags.has(node.tag);

interface BuildContext {
  readonly ignore: ReadonlyArray<string | RegExp>;
  readonly collapse: boolean;
  readonly mergeSpans: boolean;
}

const sortedEntries = <T>(entries: Iterable<[string, T]>): Array<[string, T]> =>
  [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

const isPlainSpan = (node: HTMLNode | undefined): node is ElementNode =>
  node?.type === "element" &&
  node.tag === "span" &&
  node.attributes.size === 0 &&
  node.classes.length === 0;

/** `<span style=a><span style=b>…</span></span>` → `<span style=a+b>…</span>`. */
const mergeSpan = (node: ElementNode): ElementNode => {
  const [child] = node.children;
  if (node.children.length !== 1 || !isPlainSpan(node) || !isPlainSpan(child)) {
    return node;
  }
  const style = { ...node.style };
  for (const [property, value] of Object.entries(child.style)) {
    delete style[property];
    style[property] = value;
  }
  return { ...child, style: Object.fromEntries(sortedEntries(Object.entries(style))) };
};

const isIgnored = (name: string, ignore: ReadonlyArray<string | RegExp>): boolean =>
  ignore.some((rule) => (typeof rule === "string" ? rule === name : rule.test(name)));

const buildChildren = (
  parent: Element,
  context: BuildContext,
  preformatted: boolean
): HTMLNode[] => {
  const nodes: HTMLNode[] = [];
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === 3) {
      const raw = child.nodeValue ?? "";
      const text = context.collapse && !preformatted ? raw.replace(htmlWhitespace, " ") : raw;
      const previous = nodes[nodes.length - 1];
      if (previous?.type === "text") {
        nodes[nodes.length - 1] = { type: "text", text: previous.text + text };
      } else if (text) {
        nodes.push({ type: "text", text });
      }
    } else if (child.nodeType === 1) {
      nodes.push(buildElement(child as Element, context, preformatted));
    }
  }
  if (!context.collapse || preformatted) {
    return nodes;
  }
  // Whitespace next to a block boundary does not render; drop it.
  const parentIsBlock = blockTags.has(parent.tagName.toLowerCase());
  return nodes.flatMap((node, index): HTMLNode[] => {
    if (node.type !== "text") {
      return [node];
    }
    let text = node.text;
    if (isBlock(nodes[index - 1]) || (index === 0 && parentIsBlock)) {
      text = text.replace(/^ /, "");
    }
    if (isBlock(nodes[index + 1]) || (index === nodes.length - 1 && parentIsBlock)) {
      text = text.replace(/ $/, "");
    }
    return text ? [{ type: "text", text }] : [];
  });
};

/** Rows directly in a `<table>` go in an implied `<tbody>`, as browsers parse them. */
const wrapRows = (children: readonly HTMLNode[]): HTMLNode[] => {
  const result: HTMLNode[] = [];
  let body: HTMLNode[] | null = null;
  for (const child of children) {
    if (child.type === "element" && child.tag === "tr") {
      if (!body) {
        body = [];
        result.push({
          type: "element",
          tag: "tbody",
          attributes: new Map(),
          classes: [],
          style: {},
          children: body
        });
      }
      body.push(child);
    } else {
      body = null;
      result.push(child);
    }
  }
  return result;
};

const buildElement = (
  element: Element,
  context: BuildContext,
  preformatted: boolean
): ElementNode => {
  const tag = element.tagName.toLowerCase();
  const attributes = new Map<string, string>();
  let classes: string[] = [];
  let style: Record<string, string> = {};
  for (const attribute of Array.from(element.attributes)) {
    const name = attribute.name.toLowerCase();
    if (isIgnored(name, context.ignore)) {
      continue;
    }
    if (name === "class") {
      classes = [...new Set(attribute.value.split(htmlWhitespace).filter(Boolean))].sort();
    } else if (name === "style") {
      style = expandStyle(attribute.value);
    } else {
      const value =
        booleanAttributes.has(name) &&
        (attribute.value === "" || attribute.value.toLowerCase() === name)
          ? ""
          : attribute.value;
      attributes.set(name, value);
    }
  }
  const children = buildChildren(element, context, preformatted || preformattedTags.has(tag));
  const node: ElementNode = {
    type: "element",
    tag,
    attributes: new Map(sortedEntries(attributes)),
    classes,
    style,
    children: tag === "table" ? wrapRows(children) : children
  };
  return context.mergeSpans ? mergeSpan(node) : node;
};

const parseTree = (html: string, options: CompareHTMLOptions): HTMLNode[] => {
  const { document } = parseWithLinkedom("<!doctype html><html><head></head><body></body></html>");
  document.body.innerHTML = html;
  const context: BuildContext = {
    ignore: options.ignoreAttributes ?? [],
    collapse: (options.whitespace ?? "collapse") === "collapse",
    mergeSpans: options.mergeNestedSpans ?? false
  };
  return buildChildren(document.body as unknown as Element, context, false);
};

// --- Output -------------------------------------------------------------------------------

const voidTags = new Set(
  "area base br col embed hr img input link meta source track wbr".split(" ")
);

const escapeText = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\u00a0/g, "&nbsp;");
const escapeAttribute = (value: string): string => escapeText(value).replace(/"/g, "&quot;");

const styleText = (style: Readonly<Record<string, string>>): string =>
  Object.entries(style)
    .map(([property, value]) => `${property}: ${value}`)
    .join("; ");

const serialize = (nodes: readonly HTMLNode[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text") {
        return escapeText(node.text);
      }
      const attributes = [...node.attributes];
      if (node.classes.length > 0) {
        attributes.push(["class", node.classes.join(" ")]);
      }
      if (Object.keys(node.style).length > 0) {
        attributes.push(["style", styleText(node.style)]);
      }
      const open = `<${node.tag}${sortedEntries(attributes)
        .map(([name, value]) =>
          value === "" ? ` ${name}` : ` ${name}="${escapeAttribute(value)}"`
        )
        .join("")}>`;
      return voidTags.has(node.tag) ? open : `${open}${serialize(node.children)}</${node.tag}>`;
    })
    .join("");

/**
 * One canonical spelling of `html`: sorted attributes and classes, styles expanded to sorted
 * longhands (see `expandStyle`), whitespace collapsed, comments left out. Two strings are
 * equivalent for `compareHTML` exactly when their normalized forms are equal, so this is the
 * text to diff or snapshot.
 */
export const normalizeHTML = (html: string, options: CompareHTMLOptions = {}): string =>
  serialize(parseTree(html, options));

// --- Comparison ---------------------------------------------------------------------------

const describe = (node: HTMLNode | undefined): string => {
  if (!node) {
    return "nothing";
  }
  if (node.type === "text") {
    return JSON.stringify(node.text.length > 40 ? `${node.text.slice(0, 40)}…` : node.text);
  }
  const markup = serialize([{ ...node, children: [] }]);
  return voidTags.has(node.tag) ? markup : markup.replace(/<\/[a-z0-9]+>$/, "");
};

const childPaths = (parentPath: string, nodes: readonly HTMLNode[]): string[] => {
  const counts = new Map<string, number>();
  return nodes.map((node) => {
    const name = node.type === "text" ? "text()" : node.tag;
    const index = (counts.get(name) ?? 0) + 1;
    counts.set(name, index);
    return `${parentPath}/${name}[${index}]`;
  });
};

const compareMaps = (
  path: string,
  kind: "attribute" | "style",
  expected: ReadonlyMap<string, string>,
  actual: ReadonlyMap<string, string>,
  report: (difference: HTMLDifference) => void
): void => {
  const names = [...new Set([...expected.keys(), ...actual.keys()])].sort();
  for (const name of names) {
    const expectedValue = expected.get(name);
    const actualValue = actual.get(name);
    if (expectedValue !== actualValue) {
      const show = (value: string | undefined): string =>
        value === undefined ? "absent" : JSON.stringify(value);
      report({
        kind,
        path,
        name,
        expected: expectedValue,
        actual: actualValue,
        message: `${path}: ${kind} ${name}: expected ${show(expectedValue)}, got ${show(actualValue)}`
      });
    }
  }
};

type Pairing = Array<[left: number | undefined, right: number | undefined]>;

/** Index pairs of a longest common subsequence of `a[aFrom..aTo)` and `b[bFrom..bTo)`. */
const commonSubsequence = <T>(
  a: readonly T[],
  b: readonly T[],
  [aFrom, aTo, bFrom, bTo]: readonly [number, number, number, number]
): Array<[number, number]> => {
  const rows = aTo - aFrom;
  const columns = bTo - bFrom;
  // lengths[i][j]: LCS length of a[aFrom + i..aTo) and b[bFrom + j..bTo).
  const lengths = new Uint32Array((rows + 1) * (columns + 1));
  const at = (i: number, j: number): number => lengths[i * (columns + 1) + j] ?? 0;
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = columns - 1; j >= 0; j -= 1) {
      lengths[i * (columns + 1) + j] =
        a[aFrom + i] === b[bFrom + j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const matches: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < rows && j < columns;) {
    if (a[aFrom + i] === b[bFrom + j]) {
      matches.push([aFrom + i, bFrom + j]);
      i += 1;
      j += 1;
    } else if (at(i + 1, j) >= at(i, j + 1)) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return matches;
};

/**
 * Pairs up children: first identical ones, then (between those) ones with the same tag,
 * then whatever is left, by position. Unpaired children are missing or extra.
 */
const alignChildren = (expected: readonly HTMLNode[], actual: readonly HTMLNode[]): Pairing => {
  const keys = [
    (node: HTMLNode): string => serialize([node]),
    (node: HTMLNode): string => (node.type === "text" ? "#text" : node.tag)
  ];
  const keyed = keys.map((key) => [expected.map(key), actual.map(key)] as const);
  const pairs: Pairing = [];
  const align = (aFrom: number, aTo: number, bFrom: number, bTo: number, level: number): void => {
    const current = keyed[level];
    if (!current) {
      for (let offset = 0; offset < Math.max(aTo - aFrom, bTo - bFrom); offset += 1) {
        pairs.push([
          aFrom + offset < aTo ? aFrom + offset : undefined,
          bFrom + offset < bTo ? bFrom + offset : undefined
        ]);
      }
      return;
    }
    const [a, b] = current;
    let i = aFrom;
    let j = bFrom;
    for (const [matchA, matchB] of commonSubsequence(a, b, [aFrom, aTo, bFrom, bTo])) {
      align(i, matchA, j, matchB, level + 1);
      pairs.push([matchA, matchB]);
      i = matchA + 1;
      j = matchB + 1;
    }
    align(i, aTo, j, bTo, level + 1);
  };
  align(0, expected.length, 0, actual.length, 0);
  return pairs;
};

const compareNodes = (
  expected: readonly HTMLNode[],
  actual: readonly HTMLNode[],
  parentPath: string,
  report: (difference: HTMLDifference) => void
): void => {
  const expectedPaths = childPaths(parentPath, expected);
  const actualPaths = childPaths(parentPath, actual);
  for (const [leftIndex, rightIndex] of alignChildren(expected, actual)) {
    const left = leftIndex === undefined ? undefined : expected[leftIndex];
    const right = rightIndex === undefined ? undefined : actual[rightIndex];
    const path = expectedPaths[leftIndex ?? -1] ?? actualPaths[rightIndex ?? -1] ?? parentPath;
    if (!left || !right) {
      report({
        kind: left ? "missing" : "extra",
        path,
        expected: left && describe(left),
        actual: right && describe(right),
        message: left
          ? `${path}: missing ${describe(left)}`
          : `${path}: unexpected ${describe(right)}`
      });
      continue;
    }
    if (left.type === "text" || right.type === "text") {
      if (
        left.type !== right.type ||
        (left.type === "text" && left.text !== (right as TextNode).text)
      ) {
        const kind = left.type === right.type ? "text" : "tag";
        report({
          kind,
          path,
          expected: describe(left),
          actual: describe(right),
          message: `${path}: expected ${describe(left)}, got ${describe(right)}`
        });
      }
      continue;
    }
    if (left.tag !== right.tag) {
      report({
        kind: "tag",
        path,
        expected: left.tag,
        actual: right.tag,
        message: `${path}: expected <${left.tag}>, got <${right.tag}>`
      });
      continue;
    }
    compareMaps(path, "attribute", left.attributes, right.attributes, report);
    if (left.classes.join(" ") !== right.classes.join(" ")) {
      report({
        kind: "class",
        path,
        name: "class",
        expected: left.classes.join(" "),
        actual: right.classes.join(" "),
        message: `${path}: class: expected "${left.classes.join(" ")}", got "${right.classes.join(" ")}"`
      });
    }
    compareMaps(
      path,
      "style",
      new Map(Object.entries(left.style)),
      new Map(Object.entries(right.style)),
      report
    );
    compareNodes(left.children, right.children, path, report);
  }
};

/**
 * Compares two HTML strings for equivalence (see the module notes and `normalizeHTML`).
 * Children are lined up first (identical ones, then ones with the same tag, then by
 * position), so a missing or extra element is one difference, not a shift of its siblings.
 *
 * ```ts
 * const result = compareHTML(storedHTML, generateHTML(json, extensions), {
 *   ignoreAttributes: ["data-list-item-id"]
 * });
 * if (!result.equal) console.log(formatHTMLDifferences(result));
 * ```
 */
export const compareHTML = (
  expected: string,
  actual: string,
  options: CompareHTMLOptions = {}
): HTMLComparison => {
  const max = options.maxDifferences ?? 50;
  const differences: HTMLDifference[] = [];
  const report = (difference: HTMLDifference): void => {
    if (differences.length < max) {
      differences.push(difference);
    }
  };
  compareNodes(parseTree(expected, options), parseTree(actual, options), "", report);
  return { equal: differences.length === 0, differences };
};

/** The differences of a comparison, one per line (`""` when equal). */
export const formatHTMLDifferences = (comparison: HTMLComparison): string =>
  comparison.differences.map((difference) => difference.message).join("\n");
