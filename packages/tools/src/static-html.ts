import { composeSchema, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  Fragment,
  Node as DocNode,
  Schema,
  type DOMOutputSpec,
  type Mark
} from "prosemirror-model";

import { htmlHints, leadingHeaderRows, rowsEnd, soleParagraph } from "./html-hints.js";

/** A minimal element tree built from `toDOM` output, turned into a string at the end. */
interface StaticElement {
  readonly tag: string;
  readonly attrs: ReadonlyArray<readonly [string, string]>;
  readonly children: StaticNode[];
}

type StaticNode = StaticElement | { readonly text: string } | { readonly html: string };

const voidElements = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr"
]);

const namePattern = /^[a-zA-Z][a-zA-Z0-9:._-]*$/;

const escapeText = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const escapeAttribute = (value: string): string => escapeText(value).replace(/"/g, "&quot;");

const isPlainAttrs = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  (value as { nodeType?: unknown }).nodeType === undefined;

/** A DOM node returned by `toDOM` (only possible where a DOM exists): kept as its markup. */
const domNodeMarkup = (value: unknown): string | null => {
  const node = value as { nodeType?: unknown; outerHTML?: unknown; textContent?: unknown };
  if (typeof node?.nodeType !== "number") {
    return null;
  }
  if (typeof node.outerHTML === "string") {
    return node.outerHTML;
  }
  return escapeText(typeof node.textContent === "string" ? node.textContent : "");
};

interface Rendered {
  readonly node: StaticNode;
  /** Where the node's content goes (the `0` hole); `null` when the spec has none. */
  readonly content: StaticElement | null;
}

/** Same rules as ProseMirror's `DOMSerializer.renderSpec`, producing a static tree. */
const renderSpec = (spec: DOMOutputSpec): Rendered => {
  if (typeof spec === "string") {
    return { node: { text: spec }, content: null };
  }
  const markup = domNodeMarkup(spec);
  if (markup !== null) {
    return { node: { html: markup }, content: null };
  }
  if (!Array.isArray(spec)) {
    const wrapper = spec as { dom?: unknown; contentDOM?: unknown };
    if (wrapper.dom !== undefined) {
      if (wrapper.contentDOM) {
        throw new Error(
          "toDOM returned DOM nodes with a contentDOM; it cannot be rendered statically"
        );
      }
      return { node: { html: domNodeMarkup(wrapper.dom) ?? "" }, content: null };
    }
    throw new Error("Unsupported toDOM output");
  }
  const [rawTag, ...rest] = spec as readonly unknown[];
  if (typeof rawTag !== "string") {
    throw new Error("toDOM array must start with a tag name");
  }
  // "namespace tag" (e.g. SVG): the tag is the part after the space.
  const tag = rawTag.includes(" ") ? rawTag.slice(rawTag.indexOf(" ") + 1) : rawTag;
  if (!namePattern.test(tag)) {
    throw new Error(`Invalid tag name in toDOM output: ${tag}`);
  }
  const attrs: Array<readonly [string, string]> = [];
  let children = rest;
  if (isPlainAttrs(rest[0])) {
    children = rest.slice(1);
    for (const [rawName, value] of Object.entries(rest[0])) {
      if (value === null || value === undefined) {
        continue;
      }
      const name = rawName.includes(" ") ? rawName.slice(rawName.indexOf(" ") + 1) : rawName;
      if (!namePattern.test(name)) {
        throw new Error(`Invalid attribute name in toDOM output: ${name}`);
      }
      attrs.push([name, String(value)]);
    }
  }
  const element: StaticElement = { tag: tag.toLowerCase(), attrs, children: [] };
  let content: StaticElement | null = null;
  for (const child of children) {
    if (child === 0) {
      if (children.length > 1) {
        throw new RangeError("Content hole must be the only child of its parent node");
      }
      content = element;
      continue;
    }
    const rendered = renderSpec(child as DOMOutputSpec);
    element.children.push(rendered.node);
    if (rendered.content) {
      if (content) {
        throw new RangeError("Multiple content holes");
      }
      content = rendered.content;
    }
  }
  return { node: element, content };
};

const markOutput = (mark: Mark, inline: boolean): Rendered | null => {
  const toDOM = mark.type.spec.toDOM;
  return toDOM ? renderSpec(toDOM(mark, inline)) : null;
};

/** Renders `fragment` into `target`, wrapping inline content in marks like `DOMSerializer`. */
const renderFragment = (fragment: Fragment, target: StaticElement): void => {
  // Open marks, outermost first, with the element their content goes into.
  const active: Array<{ readonly mark: Mark; readonly content: StaticElement }> = [];
  const currentTarget = (): StaticElement => active[active.length - 1]?.content ?? target;

  fragment.forEach((node) => {
    if (node.marks.length > 0 || active.length > 0) {
      let keep = 0;
      let rendered = 0;
      while (keep < active.length && rendered < node.marks.length) {
        const next = node.marks[rendered]!;
        if (!next.type.spec.toDOM) {
          rendered += 1;
          continue;
        }
        if (!next.eq(active[keep]!.mark) || next.type.spec.spanning === false) {
          break;
        }
        keep += 1;
        rendered += 1;
      }
      active.length = keep;
      while (rendered < node.marks.length) {
        const mark = node.marks[rendered]!;
        rendered += 1;
        const output = markOutput(mark, node.isInline);
        if (!output) {
          continue;
        }
        currentTarget().children.push(output.node);
        const content = output.content ?? ("tag" in output.node ? output.node : null);
        if (content) {
          active.push({ mark, content });
        }
      }
    }
    currentTarget().children.push(renderNode(node));
  });
};

/** Finds the element whose children include `target`, searching from `root`. */
const parentOf = (root: StaticNode, target: StaticElement): StaticElement | null => {
  if (!("tag" in root)) {
    return null;
  }
  for (const child of root.children) {
    if (child === target) {
      return root;
    }
    const found = parentOf(child, target);
    if (found) {
      return found;
    }
  }
  return null;
};

/** Renders the content of `node` into `content`, following the node's `lexionHTML` hints. */
const renderContent = (node: DocNode, root: StaticNode, content: StaticElement): void => {
  const hints = htmlHints(node);
  const paragraph = hints.unwrapSingleParagraph
    ? soleParagraph(node, hints.paragraphFollowers)
    : null;
  if (paragraph) {
    const rendered = renderSpec(paragraph.type.spec.toDOM!(paragraph));
    if (
      "tag" in rendered.node &&
      rendered.content === rendered.node &&
      rendered.node.attrs.length === 0
    ) {
      renderFragment(paragraph.content, content);
      if (node.childCount > 1) {
        renderFragment(node.content.cut(paragraph.nodeSize), content);
      }
      return;
    }
  }
  const headerRows = hints.headerRowsInThead ? leadingHeaderRows(node) : 0;
  const section = headerRows > 0 ? parentOf(root, content) : null;
  if (!section) {
    renderFragment(node.content, content);
    return;
  }
  const head: StaticElement = { tag: "thead", attrs: [], children: [] };
  renderFragment(node.content.cut(0, rowsEnd(node, headerRows)), head);
  section.children.splice(section.children.indexOf(content), 0, head);
  if (headerRows < node.childCount) {
    renderFragment(node.content.cut(rowsEnd(node, headerRows)), content);
  } else {
    section.children.splice(section.children.indexOf(content), 1);
  }
};

const renderNode = (node: DocNode): StaticNode => {
  if (node.isText) {
    return { text: node.text ?? "" };
  }
  const toDOM = node.type.spec.toDOM;
  if (!toDOM) {
    throw new Error(`Node type ${node.type.name} has no toDOM`);
  }
  const { node: rendered, content } = renderSpec(toDOM(node));
  if (content) {
    if (node.isLeaf) {
      throw new RangeError("Content hole not allowed in a leaf node spec");
    }
    renderContent(node, rendered, content);
  }
  return rendered;
};

const stringify = (node: StaticNode): string => {
  if ("text" in node) {
    return escapeText(node.text);
  }
  if ("html" in node) {
    return node.html;
  }
  const attrs = node.attrs.map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join("");
  if (voidElements.has(node.tag)) {
    return `<${node.tag}${attrs}>`;
  }
  return `<${node.tag}${attrs}>${node.children.map(stringify).join("")}</${node.tag}>`;
};

/**
 * Renders a document (its content), node or fragment to HTML without a DOM, from the
 * schema's `toDOM` specs. Same output as ProseMirror's `DOMSerializer`, so it works in
 * Node, workers and edge runtimes.
 */
export const renderHTML = (content: DocNode | Fragment): string => {
  const root: StaticElement = { tag: "div", attrs: [], children: [] };
  if (content instanceof Fragment) {
    renderFragment(content, root);
  } else if (content.type === content.type.schema.topNodeType) {
    renderFragment(content.content, root);
  } else {
    renderFragment(Fragment.from(content), root);
  }
  return root.children.map(stringify).join("");
};

const schemaOf = (source: Schema | readonly LexionExtension[]): Schema =>
  source instanceof Schema ? source : composeSchema([...source]);

/**
 * Lexion JSON to HTML without an editor or a DOM, from a schema or the extensions that make
 * one: `generateHTML(json, [StarterKit])`.
 */
export const generateHTML = (
  json: JSONDocument,
  source: Schema | readonly LexionExtension[]
): string => renderHTML(DocNode.fromJSON(schemaOf(source), json));

export { schemaOf as schemaFrom };
