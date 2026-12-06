import type { Node as DocNode } from "prosemirror-model";

import { createHTMLSerializer } from "./html-hints.js";

/** One kind of content lost when HTML was parsed. `count` is 0 when nothing was lost. */
export interface ContentLossCategory {
  readonly count: number;
  /** The first lost item, shortened: a few words, an image `src`, a declaration, a tag. */
  readonly example: string | null;
}

/**
 * What the schema dropped when HTML was parsed. Parsing keeps what the schema knows and
 * silently drops the rest; this says what, so an app can warn before saving. Markup dropped
 * on purpose for safety (`script`, `style`, event handlers) is not reported.
 */
export interface ContentLossReport {
  /** `true` when any category has a count above 0. */
  readonly lost: boolean;
  /** Characters of visible text lost (whitespace ignored). The most important category. */
  readonly text: ContentLossCategory;
  /** `<img>` elements with a `src` that did not become an image node. */
  readonly images: ContentLossCategory;
  /** `<table>` elements that did not become a table node. */
  readonly tables: ContentLossCategory;
  /**
   * Inline style declarations whose property appears nowhere in the result (`border` and
   * its longhands count as one property). Vendor (`-webkit-…`) and Office (`mso-…`)
   * properties are ignored.
   */
  readonly styles: ContentLossCategory;
  /**
   * Elements whose tag appears nowhere in the result (`<figure>` without image figures,
   * `<details>`). Equivalent tags count as kept (`b`/`strong`, `i`/`em`), and wrappers whose
   * content is kept are ignored (`div`, `span`, `font`, `tbody`, …).
   */
  readonly elements: ContentLossCategory;
}

/** Called after parsing when content was lost (`report.lost` is always `true`). */
export type ContentLossHandler = (report: ContentLossReport) => void;

declare module "@lexion-rte/core" {
  interface LexionHTMLParseOptions {
    /**
     * Called after parsing when the schema dropped content (text, images, tables, styles or
     * elements), with a report of what. Not called when nothing was lost. Honored by the
     * converters of `@lexion-rte/tools` (`createHTMLConverter`, `serverHTMLConverter`); with
     * `editor.setContent(html)` it runs while parsing, before the document is replaced.
     */
    readonly onContentLoss?: ContentLossHandler;
  }
}

/** Elements dropped on purpose, with everything inside them. */
const droppedOnPurpose = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "head",
  "title",
  "meta",
  "link",
  "iframe",
  "object",
  "embed"
]);

/** Wrappers whose content is kept even when the element itself is not. */
const ignoredElements = new Set([
  "html",
  "body",
  "div",
  "span",
  "font",
  "tbody",
  "thead",
  "tfoot",
  "colgroup",
  "col",
  "br",
  "wbr",
  "o:p",
  ...droppedOnPurpose
]);

const equivalentTags: Readonly<Record<string, string>> = {
  b: "strong",
  i: "em",
  strike: "s",
  del: "s",
  ins: "u",
  th: "td",
  h1: "h",
  h2: "h",
  h3: "h",
  h4: "h",
  h5: "h",
  h6: "h"
};

/** Property families: a shorthand and its longhands count as one property. */
const propertyFamilies = [
  "border",
  "padding",
  "margin",
  "background",
  "list-style",
  "text-decoration",
  "outline",
  "inset"
];

const none = (): ContentLossCategory => ({ count: 0, example: null });

const shorten = (value: string, length = 60): string =>
  value.length > length ? `${value.slice(0, length - 1)}…` : value;

const tagOf = (element: Element): string => {
  const tag = element.tagName.toLowerCase();
  return equivalentTags[tag] ?? tag;
};

const propertyOf = (declaration: string): string | null => {
  const colon = declaration.indexOf(":");
  if (colon <= 0) {
    return null;
  }
  const property = declaration.slice(0, colon).trim().toLowerCase();
  if (!property || property.startsWith("-") || property.startsWith("mso-")) {
    return null;
  }
  return propertyFamilies.find((family) => property.startsWith(family)) ?? property;
};

const declarationsOf = (element: Element): string[] =>
  (element.getAttribute("style") ?? "")
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => declaration.length > 0);

/** Elements under `root` in document order, skipping what is dropped on purpose. */
const elementsOf = (root: Element): Element[] => {
  const result: Element[] = [];
  const visit = (parent: Element): void => {
    for (const child of Array.from(parent.children)) {
      if (droppedOnPurpose.has(child.tagName.toLowerCase())) {
        continue;
      }
      result.push(child);
      visit(child);
    }
  };
  visit(root);
  return result;
};

/** Visible text under `root`, skipping what is dropped on purpose. */
const textOf = (root: Element): string => {
  let text = "";
  const visit = (parent: Node): void => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === 3) {
        text += ` ${child.nodeValue ?? ""}`;
      } else if (
        child.nodeType === 1 &&
        !droppedOnPurpose.has((child as Element).tagName.toLowerCase())
      ) {
        visit(child);
      }
    }
  };
  visit(root);
  return text;
};

const words = (text: string): string[] =>
  text
    .replace(/ /g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0);

const textLoss = (source: Element, doc: DocNode): ContentLossCategory => {
  const sourceWords = words(textOf(source));
  const docWords = words(doc.textBetween(0, doc.content.size, " ", " "));
  const lost = sourceWords.join("").length - docWords.join("").length;
  if (lost <= 0) {
    return none();
  }
  // The first source words that the result does not have (as a multiset).
  const available = new Map<string, number>();
  for (const word of docWords) {
    available.set(word, (available.get(word) ?? 0) + 1);
  }
  const missing: string[] = [];
  for (const word of sourceWords) {
    const left = available.get(word) ?? 0;
    if (left > 0) {
      available.set(word, left - 1);
      if (missing.length > 0) {
        break;
      }
    } else {
      missing.push(word);
    }
  }
  return { count: lost, example: missing.length > 0 ? shorten(missing.join(" ")) : null };
};

const countLoss = (sourceItems: readonly string[], keptCount: number): ContentLossCategory => {
  const count = sourceItems.length - keptCount;
  return count > 0
    ? { count, example: shorten(sourceItems[keptCount] ?? sourceItems[0] ?? "") }
    : none();
};

/**
 * Compares parsed HTML (`source`, the element it was parsed from) with the document it
 * became. `document` is used to write the document back to HTML for the comparison.
 */
export const findContentLoss = (
  source: Element,
  doc: DocNode,
  document: Document
): ContentLossReport => {
  const output = document.createElement("div");
  output.appendChild(
    createHTMLSerializer(doc.type.schema, document).serializeFragment(doc.content, { document })
  );

  const sourceElements = elementsOf(source);
  const outputElements = elementsOf(output);

  // Images: `<img>` with a `src`, against nodes that carry a `src`.
  const sourceImages = sourceElements
    .filter((element) => element.tagName.toLowerCase() === "img")
    .map((element) => element.getAttribute("src")?.trim() ?? "")
    .filter((src) => src.length > 0);
  let docImages = 0;
  let docTables = 0;
  doc.descendants((node) => {
    if (typeof node.attrs["src"] === "string" && node.attrs["src"].length > 0) {
      docImages += 1;
    }
    if (node.type.spec.tableRole === "table") {
      docTables += 1;
    }
  });

  const sourceTables = sourceElements
    .filter((element) => element.tagName.toLowerCase() === "table")
    .map((element) => words(textOf(element)).join(" ") || "<table>");

  // Styles: declarations whose property is nowhere in the output.
  const outputProperties = new Set(
    outputElements.flatMap((element) =>
      declarationsOf(element)
        .map(propertyOf)
        .filter((property): property is string => property !== null)
    )
  );
  const lostDeclarations = sourceElements.flatMap((element) =>
    declarationsOf(element).filter((declaration) => {
      const property = propertyOf(declaration);
      return property !== null && !outputProperties.has(property);
    })
  );

  // Elements: tags nowhere in the output.
  const outputTags = new Set(outputElements.map(tagOf));
  const lostElements = sourceElements
    .filter((element) => {
      const tag = tagOf(element);
      return !ignoredElements.has(tag) && tag !== "img" && tag !== "table" && !outputTags.has(tag);
    })
    .map((element) => element.tagName.toLowerCase());

  const text = textLoss(source, doc);
  const images = countLoss(sourceImages, docImages);
  const tables = countLoss(sourceTables, docTables);
  const styles: ContentLossCategory =
    lostDeclarations.length > 0
      ? { count: lostDeclarations.length, example: shorten(lostDeclarations[0] ?? "") }
      : none();
  const elements: ContentLossCategory =
    lostElements.length > 0
      ? { count: lostElements.length, example: `<${lostElements[0] ?? ""}>` }
      : none();

  return {
    lost: [text, images, tables, styles, elements].some((category) => category.count > 0),
    text,
    images,
    tables,
    styles,
    elements
  };
};
