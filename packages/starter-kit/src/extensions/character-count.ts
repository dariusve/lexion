import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Extension, type LexionStatusBarItem, type PluginLifecycleContext } from "@lexion-rte/core";

export type CharacterCountMode = "textSize" | "nodeSize";

export interface CharacterCountOptions {
  /** Maximum number of characters; edits that would go over it are blocked. Default `null`. */
  readonly limit: number | null;
  /**
   * `"textSize"` (default) counts text (leaf nodes such as images count as one, blocks are
   * not counted); `"nodeSize"` counts ProseMirror positions.
   */
  readonly mode: CharacterCountMode;
  /** Counts the characters of a text. Default `text.length` (UTF-16 code units). */
  readonly textCounter: (text: string) => number;
  /** Counts the words of a text. Default: runs of non-whitespace. */
  readonly wordCounter: (text: string) => number;
  /** Show a `"12 characters · 3 words"` item in the status bar. Default `true`. */
  readonly statusBar: boolean;
}

export interface CharacterCountStorage {
  /** Characters of the editor document (or of `node`), counted with the options' mode. */
  characters(options?: { readonly node?: DocNode; readonly mode?: CharacterCountMode }): number;
  /** Words of the editor document (or of `node`). */
  words(options?: { readonly node?: DocNode }): number;
}

type HookEditor = PluginLifecycleContext["editor"];

const wordRe = /\S+/g;
const defaultWordCounter = (text: string): number => {
  let count = 0;
  wordRe.lastIndex = 0;
  while (wordRe.exec(text) !== null) count += 1;
  return count;
};

// Leaf nodes (images, mentions…) count as one character; blocks are separated for word counts.
const textOf = (node: DocNode): string => node.textBetween(0, node.content.size, " ", " ");

interface CachedCounts {
  doc: DocNode;
  c?: number;
  w?: number;
  s?: readonly LexionStatusBarItem[];
}

const countCaches = new WeakMap<CharacterCountOptions, CachedCounts>();

const cached = (options: CharacterCountOptions, doc: DocNode): CachedCounts => {
  let entry = countCaches.get(options);
  if (entry?.doc !== doc) countCaches.set(options, (entry = { doc }));
  return entry;
};

const countCharacters = (
  node: DocNode,
  mode: CharacterCountMode,
  options: CharacterCountOptions
): number => {
  if (mode === "nodeSize") return node.nodeSize;
  const entry = mode === options.mode ? cached(options, node) : null;
  if (entry?.c !== undefined) return entry.c;
  const count = options.textCounter(node.textBetween(0, node.content.size, undefined, " "));
  if (entry) entry.c = count;
  return count;
};

const countWords = (node: DocNode, options: CharacterCountOptions): number => {
  const entry = cached(options, node);
  return (entry.w ??= options.wordCounter(textOf(node)));
};

// Storage objects are per editor; their editor is known once the editor is created.
const storageEditors = new WeakMap<object, HookEditor>();

/**
 * Counts characters and words, optionally enforcing a `limit`. Read the counts from
 * `editor.storage.characterCount` (`characters()`, `words()`); the web status bar shows them.
 *
 * ```ts
 * new LexionEditor({ extensions: [StarterKit, CharacterCount.configure({ limit: 280 })] });
 * (editor.storage.characterCount as CharacterCountStorage).characters();
 * ```
 */
export const CharacterCount = Extension.create<CharacterCountOptions, CharacterCountStorage>({
  name: "characterCount",
  addOptions: () => ({
    limit: null,
    mode: "textSize",
    textCounter: (text) => text.length,
    wordCounter: defaultWordCounter,
    statusBar: true
  }),
  addStorage: ({ options }) => {
    const storage: CharacterCountStorage = {
      characters: ({ node, mode } = {}) => {
        const doc = node ?? storageEditors.get(storage)?.state.doc;
        return doc ? countCharacters(doc, mode ?? options.mode, options) : 0;
      },
      words: ({ node } = {}) => {
        const doc = node ?? storageEditors.get(storage)?.state.doc;
        return doc ? countWords(doc, options) : 0;
      }
    };
    return storage;
  },
  onCreate: ({ editor, storage }) => {
    storageEditors.set(storage, editor);
  },
  addEditorPlugins: ({ options }) => {
    const limit = options.limit;
    if (limit === null || !Number.isFinite(limit) || limit < 0) {
      return [];
    }
    return [
      new Plugin({
        key: new PluginKey("lexion-character-count"),
        filterTransaction: (tr, state) => {
          if (!tr.docChanged) {
            return true;
          }
          const next = countCharacters(tr.doc, options.mode, options);
          // Allow edits that stay within the limit or do not grow an over-limit document.
          return next <= limit || next <= countCharacters(state.doc, options.mode, options);
        }
      })
    ];
  },
  addStatusBarItems: ({ options, doc }): readonly LexionStatusBarItem[] => {
    if (!options.statusBar) return [];
    const entry = cached(options, doc);
    if (entry.s !== undefined) return entry.s;
    const characters = countCharacters(doc, options.mode, options);
    const words = countWords(doc, options);
    const limit = options.limit === null ? "" : ` / ${options.limit}`;
    return (entry.s = [
      {
        key: "character-count",
        align: "end",
        className: "lexion-character-count",
        text: `${characters}${limit} characters · ${words} ${words === 1 ? "word" : "words"}`
      }
    ]);
  }
});
