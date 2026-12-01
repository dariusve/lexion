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

const defaultWordCounter = (text: string): number =>
  text.split(/\s+/).filter((word) => word.length > 0).length;

// Leaf nodes (images, mentions…) count as one character; blocks are separated for word counts.
const textOf = (node: DocNode): string => node.textBetween(0, node.content.size, " ", " ");

const countCharacters = (
  node: DocNode,
  mode: CharacterCountMode,
  options: CharacterCountOptions
): number =>
  mode === "nodeSize"
    ? node.nodeSize
    : options.textCounter(node.textBetween(0, node.content.size, undefined, " "));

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
        return doc ? options.wordCounter(textOf(doc)) : 0;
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
    if (!options.statusBar) {
      return [];
    }
    const characters = countCharacters(doc, options.mode, options);
    const words = options.wordCounter(textOf(doc));
    const limit = options.limit === null ? "" : ` / ${options.limit}`;
    return [
      {
        key: "character-count",
        align: "end",
        className: "lexion-character-count",
        text: `${characters}${limit} characters · ${words} ${words === 1 ? "word" : "words"}`
      }
    ];
  }
});
