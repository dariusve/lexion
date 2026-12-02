import { Schema, type MarkSpec, type NodeSpec } from "prosemirror-model";

import {
  applyAttributePruning,
  applyGlobalAttributesToMark,
  applyGlobalAttributesToNode,
  type SchemaBinding
} from "./global-attributes.js";
import { coreSchema } from "./schema.js";
import type { LexionExtension, LexionGlobalAttribute } from "./types.js";

/** Priority used when an extension does not set one. Higher runs (and parses) first. */
export const DEFAULT_EXTENSION_PRIORITY = 100;

const getPriority = (extension: LexionExtension): number =>
  extension.priority ?? DEFAULT_EXTENSION_PRIORITY;

/**
 * Returns the extensions ordered by `priority`, highest first. Extensions with the same
 * priority keep their registration order.
 */
export const sortExtensionsByPriority = <T extends LexionExtension>(
  extensions: readonly T[]
): T[] =>
  extensions
    .map((extension, index) => ({ extension, index }))
    .sort((a, b) => getPriority(b.extension) - getPriority(a.extension) || a.index - b.index)
    .map(({ extension }) => extension);

/**
 * Returns the extensions with their nested `extensions` expanded, depth first: each parent
 * comes right before its children.
 */
export const flattenExtensions = (extensions: readonly LexionExtension[]): LexionExtension[] => {
  const flat: LexionExtension[] = [];
  const visit = (list: readonly LexionExtension[]): void => {
    for (const extension of list) {
      flat.push(extension);
      visit(extension.extensions ?? []);
    }
  };
  visit(extensions);
  return flat;
};

const resolveSchemaValue = (extension: LexionExtension): Schema | undefined => {
  if (!extension.schema) {
    return undefined;
  }
  return typeof extension.schema === "function" ? extension.schema() : extension.schema;
};

/** Whether the extension adds node specs, mark specs or global attributes to the schema. */
export const contributesSchemaSpecs = (extension: LexionExtension): boolean =>
  Object.keys(extension.nodes ?? {}).length > 0 ||
  Object.keys(extension.marks ?? {}).length > 0 ||
  (extension.globalAttributes?.length ?? 0) > 0;

/**
 * Builds the editor schema:
 *
 * 1. The base is `explicitSchema`, else the single extension that provides a full `schema`,
 *    else the core schema (`doc`, `paragraph`, `text`, `hard_break`).
 * 2. The `nodes` and `marks` of every extension are appended to it, in priority order.
 * 3. The `globalAttributes` of every extension are added to the node and mark types they
 *    target (types missing from the schema are skipped).
 *
 * Base node order is kept, so the default block type (the first one `doc` accepts) does
 * not change. A node or mark name that is already defined is an error: it would silently
 * replace another extension's spec. When no extension contributes specs, the base schema
 * instance is returned unchanged.
 */
export const composeSchema = (
  inputExtensions: readonly LexionExtension[],
  explicitSchema?: Schema
): Schema => {
  const extensions = flattenExtensions(inputExtensions);
  // An explicit schema wins over schema-providing extensions (kept for backward compatibility).
  const schemaProviders = explicitSchema
    ? []
    : extensions.filter((extension) => extension.schema !== undefined);
  if (schemaProviders.length > 1) {
    throw new Error(
      "Only one schema provider extension is supported per editor instance; got " +
        schemaProviders.map((extension) => `"${extension.key}"`).join(", ") +
        ". Contribute node and mark specs with `nodes` / `marks` instead."
    );
  }

  const providedSchema = schemaProviders[0] ? resolveSchemaValue(schemaProviders[0]) : undefined;
  const base = explicitSchema ?? providedSchema ?? coreSchema;
  const contributors = sortExtensionsByPriority(extensions.filter(contributesSchemaSpecs));
  if (contributors.length === 0) {
    return base;
  }

  let nodes = base.spec.nodes;
  let marks = base.spec.marks;
  const nodeOwners = new Map<string, string>();
  const markOwners = new Map<string, string>();

  for (const extension of contributors) {
    for (const [name, spec] of Object.entries(extension.nodes ?? {})) {
      const existingNode = nodes.get(name);
      if (existingNode === spec) {
        // The base schema was built from this very spec (e.g. `schema: starterKitSchema`
        // together with the starter-kit extensions): nothing to add.
        continue;
      }
      if (existingNode !== undefined) {
        const owner = nodeOwners.get(name);
        throw new Error(
          `Extension "${extension.key}" defines node "${name}", which is already defined by ` +
            (owner ? `extension "${owner}"` : "the base schema")
        );
      }
      nodes = nodes.addToEnd(name, spec as NodeSpec);
      nodeOwners.set(name, extension.key);
    }

    for (const [name, spec] of Object.entries(extension.marks ?? {})) {
      const existingMark = marks.get(name);
      if (existingMark === spec) {
        continue;
      }
      if (existingMark !== undefined) {
        const owner = markOwners.get(name);
        throw new Error(
          `Extension "${extension.key}" defines mark "${name}", which is already defined by ` +
            (owner ? `extension "${owner}"` : "the base schema")
        );
      }
      marks = marks.addToEnd(name, spec as MarkSpec);
      markOwners.set(name, extension.key);
    }
  }

  // Attributes with `prune`, per type: their parse rules are wrapped once all are added.
  const pruning = new Map<string, Array<[string, LexionGlobalAttribute]>>();
  for (const extension of contributors) {
    for (const { types, attributes } of extension.globalAttributes ?? []) {
      const entries = Object.entries(attributes);
      for (const typeName of types) {
        for (const entry of entries) {
          if (entry[1].prune) {
            pruning.set(typeName, [...(pruning.get(typeName) ?? []), entry]);
          }
        }
      }
      for (const typeName of types) {
        const nodeSpec = nodes.get(typeName);
        if (nodeSpec) {
          nodes = nodes.update(
            typeName,
            applyGlobalAttributesToNode(typeName, nodeSpec, entries, extension.key)
          );
          continue;
        }
        const markSpec = marks.get(typeName);
        if (markSpec) {
          marks = marks.update(
            typeName,
            applyGlobalAttributesToMark(typeName, markSpec, entries, extension.key)
          );
        }
      }
    }
  }

  const binding: SchemaBinding = { schema: null };
  for (const [typeName, entries] of pruning) {
    const nodeSpec = nodes.get(typeName);
    if (nodeSpec) {
      nodes = nodes.update(
        typeName,
        applyAttributePruning("node", typeName, nodeSpec, entries, binding)
      );
      continue;
    }
    const markSpec = marks.get(typeName);
    if (markSpec) {
      marks = marks.update(
        typeName,
        applyAttributePruning("mark", typeName, markSpec, entries, binding)
      );
    }
  }

  const schema = new Schema({ ...base.spec, nodes, marks });
  binding.schema = schema;
  return schema;
};
