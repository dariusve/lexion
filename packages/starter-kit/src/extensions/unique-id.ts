import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "prosemirror-state";
import { Extension, LEXION_INIT_META } from "@lexion-rte/core";

export interface UniqueIdOptions {
  /** Node type names that get an id. Types the schema does not have are skipped. */
  readonly types: readonly string[];
  /** Attribute name in JSON (default `"id"`). In HTML it is written as `data-<name>`. */
  readonly attributeName: string;
  /** Makes a new id. Default: `crypto.randomUUID()`, or a random string without it. */
  readonly generateId: () => string;
}

const uniqueIdKey = new PluginKey("lexion-unique-id");

const fallbackId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random()
    .toString(36)
    .slice(2, 10)}`;

/** `crypto.randomUUID()` where available (browsers on https or localhost, Node 19+). */
export const defaultGenerateId = (): string => {
  const cryptoObject = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return typeof cryptoObject?.randomUUID === "function" ? cryptoObject.randomUUID() : fallbackId();
};

const isValidId = (value: unknown): value is string => typeof value === "string" && value !== "";

/** Ranges of the document after `transaction` that its steps replaced or inserted. */
const transactionRanges = (transaction: Transaction): [number, number][] => {
  const ranges: [number, number][] = [];
  transaction.mapping.maps.forEach((map, index) => {
    // Positions after this step, mapped through the rest of the transaction.
    const rest = transaction.mapping.slice(index + 1);
    map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      ranges.push([rest.map(newStart, -1), rest.map(newEnd, 1)]);
    });
  });
  return ranges;
};

/** Changed ranges of all `transactions`, in the coordinates of the last document. */
const changedRangesAfter = (transactions: readonly Transaction[]): [number, number][] => {
  const ranges: [number, number][] = [];
  transactions.forEach((transaction, index) => {
    const later = transactions.slice(index + 1);
    for (let [from, to] of transactionRanges(transaction)) {
      for (const next of later) {
        from = next.mapping.map(from, -1);
        to = next.mapping.map(to, 1);
      }
      ranges.push([from, Math.max(from, to)]);
    }
  });
  return ranges;
};

/** True when every range lies inside the content of one textblock (only inline changes). */
const onlyInlineChanges = (doc: DocNode, ranges: readonly [number, number][]): boolean =>
  ranges.every(([from, to]) => {
    if (from < 0 || to > doc.content.size) {
      return false;
    }
    const $from = doc.resolve(from);
    const $to = doc.resolve(to);
    return $from.parent.isTextblock && $from.sameParent($to);
  });

const inRanges = (pos: number, size: number, ranges: readonly [number, number][]): boolean =>
  ranges.some(([from, to]) => pos < to && pos + size > from);

/**
 * Gives every node of `types` a unique id: missing ids are generated; when two nodes share
 * one, the node outside the changed ranges keeps it (else the first in document order) and
 * the others get new ids. `null` when nothing needs to change.
 */
export const assignUniqueIds = (
  state: EditorState,
  options: UniqueIdOptions,
  changed: readonly [number, number][] | null = null
): Transaction | null => {
  const types = new Set(options.types.filter((name) => state.schema.nodes[name]));
  if (types.size === 0) {
    return null;
  }
  const name = options.attributeName;
  const found: { pos: number; node: DocNode; id: unknown }[] = [];
  state.doc.descendants((node, pos) => {
    if (types.has(node.type.name)) {
      found.push({ pos, node, id: node.attrs[name] });
    }
    // Block ids only: inline content is not searched.
    return !node.isTextblock;
  });

  // Who keeps a shared id: the first holder outside the changed ranges, else the first one.
  const keeper = new Map<string, number>();
  for (const [index, entry] of found.entries()) {
    if (!isValidId(entry.id)) {
      continue;
    }
    const current = keeper.get(entry.id);
    const outside = !changed || !inRanges(entry.pos, entry.node.nodeSize, changed);
    if (current === undefined) {
      keeper.set(entry.id, index);
    } else if (outside) {
      const currentEntry = found[current];
      const currentOutside =
        !changed ||
        (currentEntry !== undefined &&
          !inRanges(currentEntry.pos, currentEntry.node.nodeSize, changed));
      if (!currentOutside) {
        keeper.set(entry.id, index);
      }
    }
  }

  const used = new Set(keeper.keys());
  const tr = state.tr;
  for (const [index, entry] of found.entries()) {
    if (isValidId(entry.id) && keeper.get(entry.id) === index) {
      continue;
    }
    let id = options.generateId();
    while (!isValidId(id) || used.has(id)) {
      id = defaultGenerateId();
    }
    used.add(id);
    tr.setNodeAttribute(entry.pos, name, id);
  }
  return tr.docChanged ? tr : null;
};

/**
 * A unique id on every node of the configured types (default: paragraphs and headings), for
 * comments, links to a block, a table of contents or anything else that must point at one
 * node. Ids are generated when content is loaded or created, and duplicates (from splitting
 * a block, or pasting a copy of one) get new ids; the original keeps its id. Kept in HTML as
 * `data-id`. Not part of `StarterKit`.
 *
 * Ids are added by the editor. `generateJSON` / `generateHTML` keep existing ids but add none.
 */
export const UniqueId = Extension.create<UniqueIdOptions>({
  name: "uniqueId",
  addOptions: () => ({
    types: ["paragraph", "heading"],
    attributeName: "id",
    generateId: defaultGenerateId
  }),
  addGlobalAttributes: ({ options }) => {
    const htmlAttribute = `data-${options.attributeName.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    return [
      {
        types: options.types,
        attributes: {
          [options.attributeName]: {
            default: null,
            parseDOM: (element) => element.getAttribute(htmlAttribute) || undefined,
            renderDOM: (value) => (isValidId(value) ? { [htmlAttribute]: value } : null)
          }
        }
      }
    ];
  },
  addEditorPlugins: ({ options }) => [
    new Plugin({
      key: uniqueIdKey,
      appendTransaction: (transactions, _oldState, newState) => {
        const init = transactions.some(
          (transaction) => transaction.getMeta(LEXION_INIT_META) !== undefined
        );
        if (!init && !transactions.some((transaction) => transaction.docChanged)) {
          return null;
        }
        const changed = init ? null : changedRangesAfter(transactions);
        if (changed && onlyInlineChanges(newState.doc, changed)) {
          return null;
        }
        const tr = assignUniqueIds(newState, options, changed);
        if (!tr) {
          return null;
        }
        // Follow the history setting of what triggered it (init and normalization stay out).
        const inHistory = transactions.some(
          (transaction) => transaction.docChanged && transaction.getMeta("addToHistory") !== false
        );
        return inHistory ? tr : tr.setMeta("addToHistory", false);
      }
    })
  ]
});

/** The first node whose id attribute (`attributeName`, default `"id"`) is `id`, with its position. */
export const findNodeById = (
  doc: DocNode,
  id: string,
  attributeName = "id"
): { readonly node: DocNode; readonly pos: number } | null => {
  let result: { node: DocNode; pos: number } | null = null;
  doc.descendants((node, pos) => {
    if (result) {
      return false;
    }
    if (node.attrs[attributeName] === id) {
      result = { node, pos };
      return false;
    }
    return true;
  });
  return result;
};
