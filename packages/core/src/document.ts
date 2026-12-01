import { Node as DocNode, type Schema } from "prosemirror-model";

import type { JSONDocument } from "./types.js";

/**
 * Meta key set on the transaction core applies after every internal state rebuild
 * (construction, `setJSON()`, and extension add/remove). Plugins that normalize the document
 * (for example a trailing paragraph) can react to it in `appendTransaction`, so the
 * normalization is applied consistently instead of only after the next edit. The transaction
 * is also tagged `addToHistory: false`.
 */
export const LEXION_INIT_META = "lexion:init";

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Parses a JSON document against `schema` and validates its content (`Node.check()`).
 * Throws `Invalid document: <reason>` when the JSON does not describe a valid document.
 */
export const parseJSONDocument = (schema: Schema, document: JSONDocument): DocNode => {
  let node: DocNode;
  try {
    node = DocNode.fromJSON(schema, document as unknown as Record<string, unknown>);
    node.check();
  } catch (error) {
    throw new Error(`Invalid document: ${describeError(error)}`, { cause: error });
  }
  if (node.type !== schema.topNodeType) {
    throw new Error(
      `Invalid document: expected a "${schema.topNodeType.name}" node at the top level, got "${node.type.name}"`
    );
  }
  return node;
};
