import { type JSONDocument, type LexionEditor, type LexionExtension } from "@lexion-rte/core";
import { parseHTML as parseWithLinkedom } from "linkedom";
import { DOMParser as SchemaDOMParser, type Node as DocNode, type Schema } from "prosemirror-model";

import { schemaFrom } from "./static-html.js";

/**
 * A standalone DOM `Document` for servers (linkedom: no layout, no scripts, no network).
 * Pass it as `{ document }` to `toHTML` / `fromHTML` from `@lexion-rte/tools`.
 */
export const createServerDocument = (): Document =>
  parseWithLinkedom("<!doctype html><html><head></head><body></body></html>")
    .document as unknown as Document;

/**
 * Parses HTML into a document of `schema` without a browser. Markup is only parsed, never
 * executed: scripts and event handlers do nothing, and the schema decides what is kept.
 */
export const parseHTML = (schema: Schema, html: string): DocNode => {
  const document = createServerDocument();
  document.body.innerHTML = html;
  return SchemaDOMParser.fromSchema(schema).parse(document.body);
};

/** HTML to Lexion JSON without an editor or a browser: `generateJSON(html, [StarterKit])`. */
export const generateJSON = (
  html: string,
  source: Schema | readonly LexionExtension[]
): JSONDocument => parseHTML(schemaFrom(source), html).toJSON() as JSONDocument;

/** Replaces the editor's document with parsed HTML, on the server. */
export const setHTML = (editor: LexionEditor, html: string): void => {
  editor.setJSON(parseHTML(editor.schema, html).toJSON() as JSONDocument);
};

export { generateHTML, renderHTML } from "./static-html.js";
