import { InputRule } from "prosemirror-inputrules";
import { Extension } from "@lexion-rte/core";

import { createSuggestionPlugin, type SuggestionRenderer } from "../suggestion.js";
import type { SuggestionBehaviorOptions } from "./mention.js";

export interface EmojiItem {
  /** The emoji itself, inserted as text. */
  readonly emoji: string;
  /** A readable name ("thumbs up"). */
  readonly name: string;
  /** Shortcodes without colons (`["+1", "thumbsup"]`); the first one is the main one. */
  readonly shortcodes: readonly string[];
  /** Extra search words. */
  readonly tags?: readonly string[];
}

/** The emoji list, or a function that loads it (called once, on first use). */
export type EmojiSource = readonly EmojiItem[] | (() => Promise<readonly EmojiItem[]>);

export interface EmojiOptions {
  /** Trigger character. Default `":"`. */
  readonly char: string;
  /**
   * The emoji to offer. `@lexion-rte/starter-kit/emoji` has a set of common ones; load it on
   * first use with `() => import("@lexion-rte/starter-kit/emoji").then((m) => m.emojis)`.
   * Default: none.
   */
  readonly emojis: EmojiSource;
  /** Characters to type after the trigger before suggestions show. Default `2`. */
  readonly minQueryLength: number;
  /** Most suggestions shown. Default `8`. */
  readonly limit: number;
  /** Replace a typed `:shortcode:` with its emoji. Default `true`. */
  readonly shortcodes: boolean;
  /** Shows the items; see `createEmojiMenu` in `@lexion-rte/ui`. */
  readonly render: (() => SuggestionRenderer<EmojiItem>) | undefined;
  readonly suggestion: SuggestionBehaviorOptions;
}

/**
 * Emoji matching `query`, best first: a shortcode that starts with it, then a shortcode or
 * name that contains it, then a search word that starts with it.
 */
export const searchEmojis = (
  emojis: readonly EmojiItem[],
  query: string,
  limit = Infinity
): EmojiItem[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return emojis.slice(0, limit);
  }
  const rank = (item: EmojiItem): number => {
    if (item.shortcodes.some((code) => code.startsWith(needle))) {
      return 0;
    }
    if (
      item.shortcodes.some((code) => code.includes(needle)) ||
      item.name.toLowerCase().includes(needle)
    ) {
      return 1;
    }
    return (item.tags ?? []).some((tag) => tag.startsWith(needle)) ? 2 : 3;
  };
  return emojis
    .map((item, index) => ({ item, index, rank: rank(item) }))
    .filter((entry) => entry.rank < 3)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.item);
};

export interface EmojiStorage {
  /** The emoji list once loaded, else `null`. */
  readonly emojis: readonly EmojiItem[] | null;
  /** Loads the list (once) and returns it. */
  load(): Promise<readonly EmojiItem[]>;
}

declare module "@lexion-rte/core" {
  interface LexionStorage {
    emoji: EmojiStorage;
  }
}

const createStorage = (source: EmojiSource): EmojiStorage => {
  let emojis: readonly EmojiItem[] | null = typeof source === "function" ? null : source;
  let loading: Promise<readonly EmojiItem[]> | null = null;
  return {
    get emojis() {
      return emojis;
    },
    load() {
      if (emojis) {
        return Promise.resolve(emojis);
      }
      loading ??= (typeof source === "function" ? source() : Promise.resolve(source)).then(
        (list) => (emojis = list),
        (error: unknown) => {
          // Try again next time.
          loading = null;
          throw error;
        }
      );
      return loading;
    }
  };
};

/**
 * `:name` emoji suggestions. Typing the trigger and at least `minQueryLength` characters
 * (`:smi`) offers matching emoji; picking one inserts the character itself (no node), so
 * the document and its HTML hold plain text. A complete `:shortcode:` is replaced as it is
 * typed. The list comes from `emojis`, loaded on first use when it is a function
 * (`editor.storage.emoji`). Not part of `StarterKit`.
 */
export const Emoji = Extension.create<EmojiOptions, EmojiStorage>({
  name: "emoji",
  addOptions: () => ({
    char: ":",
    emojis: [],
    minQueryLength: 2,
    limit: 8,
    shortcodes: true,
    render: undefined,
    suggestion: {}
  }),
  addStorage: ({ options }) => createStorage(options.emojis),
  addEditorPlugins: ({ editor, options, storage }) => [
    createSuggestionPlugin<EmojiItem>({
      ...options.suggestion,
      editor,
      char: options.char,
      allow: (props) =>
        props.range.to - props.range.from - options.char.length >= options.minQueryLength &&
        (options.suggestion.allow?.(props) ?? true),
      items: async ({ query }) => searchEmojis(await storage.load(), query, options.limit),
      ...(options.render ? { render: options.render } : {}),
      command: ({ range, props }) => {
        editor.dispatchTransaction(
          editor.state.tr.insertText(props.emoji, range.from, range.to).scrollIntoView()
        );
        editor.view?.focus();
      }
    })
  ],
  addInputRules: ({ options, storage }) =>
    options.shortcodes
      ? [
          new InputRule(/(?:^|\s):([a-z0-9_+-]+):$/i, (state, match, start, end) => {
            const list = storage.emojis;
            if (!list) {
              // Load now, so the next shortcode converts.
              storage.load().catch(() => undefined);
              return null;
            }
            const code = (match[1] ?? "").toLowerCase();
            const item = list.find((candidate) => candidate.shortcodes.includes(code));
            if (!item) {
              return null;
            }
            const from = start + match[0].length - code.length - 2;
            return state.tr.insertText(item.emoji, from, end);
          })
        ]
      : []
});
