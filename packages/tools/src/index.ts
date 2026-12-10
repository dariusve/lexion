import {
  type LexionEditor,
  type LexionHTMLConverter,
  type LexionHTMLParseOptions
} from "@lexion-rte/core";
import { DOMParser as SchemaDOMParser, type Node as DocNode, type Schema } from "prosemirror-model";

import {
  findContentLoss,
  type ContentLossHandler,
  type ContentLossReport
} from "./content-loss.js";
import { createHTMLSerializer } from "./html-hints.js";
import { renderHTML } from "./static-html.js";

export { generateHTML, renderHTML } from "./static-html.js";
export type { LexionHTMLHints } from "./html-hints.js";
export { findContentLoss } from "./content-loss.js";
export type { ContentLossCategory, ContentLossHandler, ContentLossReport } from "./content-loss.js";
export {
  camelCaseAttributeNames,
  camelCaseMarkNames,
  camelCaseNodeNames,
  fromCamelCaseJSON,
  getCamelCaseJSON,
  setCamelCaseJSON,
  toCamelCaseJSON,
  type CamelCaseJSONOptions,
  // Deprecated names.
  fromTiptapJSON,
  getTiptapJSON,
  setTiptapJSON,
  tiptapAttributeNames,
  tiptapMarkNames,
  tiptapNodeNames,
  toTiptapJSON,
  type TiptapJSONOptions
} from "./camel-case-json.js";

export interface ToolsDOMContext {
  readonly document?: Document;
}

export interface FromHTMLOptions extends ToolsDOMContext {
  /**
   * Called after parsing when the schema dropped content (text, images, tables, styles or
   * elements), with a report of what. Not called when nothing was lost. See
   * `ContentLossReport`.
   */
  readonly onContentLoss?: ContentLossHandler;
}

const getDocument = (context?: ToolsDOMContext): Document => {
  if (context?.document) {
    return context.document;
  }

  if (typeof document !== "undefined") {
    return document;
  }

  throw new Error(
    "A DOM Document is required. Pass { document } when running outside the browser."
  );
};

/**
 * Returns a document that is not attached to any browsing context. Markup parsed into it is
 * inert: scripts do not run, `onerror`/`onload` handlers never fire and images are not fetched.
 * Setting `innerHTML` on an element of the live document is NOT safe, even when the element
 * is detached, because `<img src=x onerror=...>` still loads and runs its handler.
 */
const createInertDocument = (context?: ToolsDOMContext): Document => {
  const source = getDocument(context);
  // Server DOMs such as linkedom have no `implementation`; they never run scripts or load
  // resources, so a fresh element of the given document is just as inert there.
  return (source.implementation as DOMImplementation | undefined)?.createHTMLDocument("") ?? source;
};

/** A detached container to parse markup in (see `createInertDocument`). */
const createInertContainer = (context?: ToolsDOMContext): HTMLElement =>
  createInertDocument(context).createElement("div");

const domParsers = new WeakMap<Schema, SchemaDOMParser>();
const getDOMParser = (schema: Schema): SchemaDOMParser => {
  let parser = domParsers.get(schema);
  if (!parser) {
    parser = SchemaDOMParser.fromSchema(schema);
    domParsers.set(schema, parser);
  }
  return parser;
};

const setEditorDocument = (editor: LexionEditor, documentNode: DocNode): void => {
  editor.setDocument(documentNode);
};

/** Writes `doc` as HTML, following the schema's `lexionHTML` output hints. */
const serializeHTML = (doc: DocNode, schema: Schema, context?: ToolsDOMContext): string => {
  if (!context?.document && typeof document === "undefined") {
    return renderHTML(doc);
  }
  const target = createInertDocument(context);
  const serializer = createHTMLSerializer(schema, target);
  const fragment = serializer.serializeFragment(doc.content, { document: target });
  const container = target.createElement("div");
  container.appendChild(fragment);
  return container.innerHTML;
};

/** Parses `html` into a document of `schema` in an inert container (see `createInertDocument`). */
const parseHTMLDocument = (html: string, schema: Schema, options?: FromHTMLOptions): DocNode => {
  const container = createInertContainer(options);
  container.innerHTML = html;
  const parsedDocument = getDOMParser(schema).parse(container);
  if (options?.onContentLoss) {
    const report = findContentLoss(container, parsedDocument, container.ownerDocument);
    if (report.lost) {
      options.onContentLoss(report);
    }
  }
  return parsedDocument;
};

/**
 * An HTML converter for `editor.getHTML()` / `editor.setContent(html)` that uses a DOM: the
 * page's `document`, or the one passed as `{ document }`. Writes the same HTML as `toHTML`,
 * and without any `Document` falls back to `renderHTML`. `@lexion-rte/web` sets one on the
 * editors it mounts; on a server use `serverHTMLConverter` from `@lexion-rte/tools/server`.
 */
export const createHTMLConverter = (context?: ToolsDOMContext): LexionHTMLConverter => ({
  parse: (html: string, schema: Schema, options?: LexionHTMLParseOptions) =>
    parseHTMLDocument(html, schema, { ...context, ...options }),
  serialize: (doc: DocNode, schema: Schema) => serializeHTML(doc, schema, context)
});

/**
 * The editor's document as HTML. Uses the DOM serializer when a `Document` is available (the
 * browser, or `{ document }`), and the DOM-free `renderHTML` otherwise (servers).
 */
export const toHTML = (editor: LexionEditor, context?: ToolsDOMContext): string =>
  serializeHTML(editor.doc, editor.schema, context);

export const toText = (editor: LexionEditor): string =>
  editor.doc.textBetween(0, editor.doc.content.size, "\n\n", "\n");

export const fromHTML = (editor: LexionEditor, html: string, options?: FromHTMLOptions): void => {
  // Reported after the document is set, so the handler sees the editor with the new content.
  let report: ContentLossReport | null = null;
  const parsed = parseHTMLDocument(html, editor.schema, {
    ...options,
    ...(options?.onContentLoss ? { onContentLoss: (lost) => (report = lost) } : {})
  });
  setEditorDocument(editor, parsed);
  if (report) {
    options?.onContentLoss?.(report);
  }
};

const requireNodeType = (schema: Schema, name: string) => {
  const nodeType = schema.nodes[name];
  if (!nodeType) {
    throw new Error(`Schema is missing required node type: ${name}`);
  }
  return nodeType;
};

const createParagraphNode = (schema: Schema, value: string): DocNode => {
  const paragraphType = requireNodeType(schema, "paragraph");
  const hardBreakType = schema.nodes["hard_break"];
  const lines = value.split("\n");
  const inlineNodes: DocNode[] = [];

  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      if (hardBreakType) {
        inlineNodes.push(hardBreakType.create());
      } else if (line.length > 0) {
        inlineNodes.push(schema.text(" "));
      }
    }

    if (line.length > 0) {
      inlineNodes.push(schema.text(line));
    }
  }

  return inlineNodes.length > 0 ? paragraphType.create(null, inlineNodes) : paragraphType.create();
};

export const fromText = (editor: LexionEditor, text: string): void => {
  const schema = editor.schema;
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  const chunks = normalized.length === 0 ? [""] : normalized.split(/\n{2,}/);
  const paragraphNodes = chunks.map((chunk) => createParagraphNode(schema, chunk));

  const documentNode = schema.topNodeType.createAndFill(null, paragraphNodes);
  if (!documentNode) {
    throw new Error("Unable to create document from text for the current schema");
  }

  setEditorDocument(editor, documentNode);
};
