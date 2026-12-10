import {
  type JSONDocument,
  type LexionEditor,
  type LexionExtension,
  type LexionHTMLConverter
} from "@lexion-rte/core";
import { parseHTML as parseWithLinkedom } from "linkedom";
import { DOMParser as SchemaDOMParser, type Node as DocNode, type Schema } from "prosemirror-model";

import {
  findContentLoss,
  type ContentLossHandler,
  type ContentLossReport
} from "./content-loss.js";
import { renderHTML, schemaFrom } from "./static-html.js";

export interface ServerParseOptions {
  /** Called when the schema dropped content, with a report of what (see `ContentLossReport`). */
  readonly onContentLoss?: ContentLossHandler;
}

/**
 * A standalone DOM `Document` for servers (linkedom: no layout, no scripts, no network).
 * Pass it as `{ document }` to `toHTML` / `fromHTML` from `@lexion-rte/tools`.
 */
export const createServerDocument = (): Document =>
  parseWithLinkedom("<!doctype html><html><head></head><body></body></html>")
    .document as unknown as Document;

const domParsers = new WeakMap<Schema, SchemaDOMParser>();
const getDOMParser = (schema: Schema): SchemaDOMParser => {
  let parser = domParsers.get(schema);
  if (!parser) {
    parser = SchemaDOMParser.fromSchema(schema);
    domParsers.set(schema, parser);
  }
  return parser;
};

/**
 * Parses HTML into a document of `schema` without a browser. Markup is only parsed, never
 * executed: scripts and event handlers do nothing, and the schema decides what is kept.
 */
export const parseHTML = (schema: Schema, html: string, options?: ServerParseOptions): DocNode => {
  const document = createServerDocument();
  document.body.innerHTML = html;
  const doc = getDOMParser(schema).parse(document.body);
  if (options?.onContentLoss) {
    const report = findContentLoss(document.body, doc, document);
    if (report.lost) {
      options.onContentLoss(report);
    }
  }
  return doc;
};

/**
 * What parsing `html` with `source` (extensions or a schema) would drop, without an editor
 * or a browser. Useful to check stored documents before switching editors or extensions.
 */
export const checkHTML = (
  html: string,
  source: Schema | readonly LexionExtension[]
): ContentLossReport => {
  const document = createServerDocument();
  document.body.innerHTML = html;
  const doc = getDOMParser(schemaFrom(source)).parse(document.body);
  return findContentLoss(document.body, doc, document);
};

/** HTML to Lexion JSON without an editor or a browser: `generateJSON(html, [StarterKit])`. */
export const generateJSON = (
  html: string,
  source: Schema | readonly LexionExtension[],
  options?: ServerParseOptions
): JSONDocument => parseHTML(schemaFrom(source), html, options).toJSON() as JSONDocument;

/** Replaces the editor's document with parsed HTML, on the server. */
export const setHTML = (editor: LexionEditor, html: string, options?: ServerParseOptions): void => {
  editor.setDocument(parseHTML(editor.schema, html, options));
};

/**
 * HTML converter for editors on a server: `new LexionEditor({ html: serverHTMLConverter })`
 * makes `editor.getHTML()` and `editor.setContent(html)` work without a browser. Parses like
 * `parseHTML` (honors `onContentLoss`) and writes like `renderHTML`.
 */
export const serverHTMLConverter: LexionHTMLConverter = {
  parse: (html, schema, options) => parseHTML(schema, html, options),
  serialize: (doc) => renderHTML(doc)
};

export type { ContentLossCategory, ContentLossHandler, ContentLossReport } from "./content-loss.js";

export { generateHTML, renderHTML } from "./static-html.js";
