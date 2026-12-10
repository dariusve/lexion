import type { Node as DocNode } from "prosemirror-model";
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction
} from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { Extension, type EditorCommandContext } from "@lexion-rte/core";

export interface FindOptions {
  /** Match upper and lower case exactly. Default `false`. */
  readonly caseSensitive?: boolean;
  /** Only match whole words (not `cat` in `concatenate`). Default `false`. */
  readonly wholeWord?: boolean;
  /**
   * Treat the query as a regular expression; `replace` text can then use `$1`, `$&`…
   * An invalid expression finds nothing. Default `false`.
   */
  readonly regex?: boolean;
}

export interface FindMatch {
  readonly from: number;
  readonly to: number;
}

export interface FindState {
  /** The current search, `""` when none. */
  readonly query: string;
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
  readonly regex: boolean;
  /** Matches in document order. Matches never cross block boundaries. */
  readonly matches: readonly FindMatch[];
  /** Index in `matches` of the current match, or `-1`. */
  readonly activeIndex: number;
}

export interface FindReplaceOptions {
  /** Class of every match. Default `"lexion-find-match"`. */
  readonly className: string;
  /** Class added to the current match. Default `"lexion-find-match--active"`. */
  readonly activeClassName: string;
}

const emptyFindState: FindState = {
  query: "",
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  matches: [],
  activeIndex: -1
};

type FindMeta =
  | { readonly type: "find"; readonly query: string; readonly options: FindOptions }
  | { readonly type: "activate"; readonly index: number }
  | { readonly type: "clear" };

const findReplaceKey = new PluginKey<FindState>("lexion-find-replace");

// Letters, digits and underscore count as word characters, in any script.
const wordBoundaryBefore = "(?<![\\p{L}\\p{N}_])";
const wordBoundaryAfter = "(?![\\p{L}\\p{N}_])";

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The regular expression for a search, or `null` when it is empty or invalid. */
const searchPattern = (
  query: string,
  options: FindOptions,
  flags: "g" | "" = "g"
): RegExp | null => {
  if (query.length === 0) {
    return null;
  }
  const source = options.regex === true ? query : escapeRegExp(query);
  const wrapped =
    options.wholeWord === true ? `${wordBoundaryBefore}(?:${source})${wordBoundaryAfter}` : source;
  try {
    return new RegExp(wrapped, `${flags}u${options.caseSensitive === true ? "" : "i"}`);
  } catch {
    return null;
  }
};

// Stands for an inline node that is not text (image, hard break, mention…).
const objectReplacement = "￼";

/** Finds the matches of `query` in the text of each textblock of `doc`. */
export const findMatches = (
  doc: DocNode,
  query: string,
  options: FindOptions = {}
): readonly FindMatch[] => {
  const pattern = searchPattern(query, options);
  if (!pattern) {
    return [];
  }
  const matches: FindMatch[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) {
      return true;
    }
    if (node.content.size === 0) {
      return false;
    }
    // Fast path: when a textblock has only text children, string indices map 1:1 to positions.
    let hasNonText = false;
    for (let i = 0; i < node.childCount; i += 1) {
      if (!node.child(i).isText) {
        hasNonText = true;
        break;
      }
    }
    if (!hasNonText) {
      const text = node.textContent;
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(text)) !== null) {
        if (match[0].length === 0) {
          pattern.lastIndex += 1;
          continue;
        }
        const from = pos + 1 + match.index;
        matches.push({ from, to: from + match[0].length });
      }
      return false;
    }
    // Non-text inline nodes (images, hard breaks, mentions…) become one replacement character.
    const text = node.textBetween(0, node.content.size, undefined, objectReplacement);
    pattern.lastIndex = 0;
    let firstMatch = pattern.exec(text);
    if (!firstMatch) {
      return false;
    }
    const starts: number[] = [];
    const ends: number[] = [];
    node.forEach((child, offset) => {
      const start = pos + 1 + offset;
      if (child.isText) {
        const len = child.text?.length ?? 0;
        for (let index = 0; index < len; index += 1) {
          starts.push(start + index);
          ends.push(start + index + 1);
        }
      } else {
        starts.push(start);
        ends.push(start + child.nodeSize);
      }
    });
    for (let match: RegExpExecArray | null = firstMatch; match; match = pattern.exec(text)) {
      if (match[0].length === 0) {
        pattern.lastIndex += 1;
        continue;
      }
      const from = starts[match.index];
      const to = ends[match.index + match[0].length - 1];
      if (from !== undefined && to !== undefined) {
        matches.push({ from, to });
      }
    }
    return false;
  });
  return matches;
};

/** Index of the first match at or after `pos` (wrapping to the first), or `-1`. */
const indexFrom = (matches: readonly FindMatch[], pos: number): number => {
  if (matches.length === 0) {
    return -1;
  }
  const index = matches.findIndex((match) => match.from >= pos);
  return index === -1 ? 0 : index;
};

const searchOptions = (state: FindState): FindOptions => ({
  caseSensitive: state.caseSensitive,
  wholeWord: state.wholeWord,
  regex: state.regex
});

/** The search state of an editor with `FindReplace` (empty without it). */
export const getFindState = (state: EditorState): FindState =>
  findReplaceKey.getState(state) ?? emptyFindState;

const applyFindMeta = (
  meta: FindMeta | undefined,
  tr: Transaction,
  previous: FindState
): FindState => {
  if (meta?.type === "clear") {
    return emptyFindState;
  }
  if (meta?.type === "find") {
    const next = {
      query: meta.query,
      caseSensitive: meta.options.caseSensitive === true,
      wholeWord: meta.options.wholeWord === true,
      regex: meta.options.regex === true
    };
    const matches = findMatches(tr.doc, next.query, next);
    return { ...next, matches, activeIndex: indexFrom(matches, tr.selection.from) };
  }
  if (previous.query.length === 0) {
    return previous;
  }
  if (!tr.docChanged) {
    return meta?.type === "activate" ? { ...previous, activeIndex: meta.index } : previous;
  }
  // The document changed: search again, keeping the current match where it moved to.
  const matches = findMatches(tr.doc, previous.query, searchOptions(previous));
  if (meta?.type === "activate") {
    return { ...previous, matches, activeIndex: meta.index };
  }
  const active = previous.matches[previous.activeIndex];
  const anchor = active ? tr.mapping.map(active.from, -1) : tr.selection.from;
  return { ...previous, matches, activeIndex: indexFrom(matches, anchor) };
};

const selectMatch = (tr: Transaction, match: FindMatch, index: number): Transaction =>
  tr
    .setSelection(TextSelection.create(tr.doc, match.from, match.to))
    .setMeta(findReplaceKey, { type: "activate", index } satisfies FindMeta)
    .scrollIntoView();

const step =
  (direction: 1 | -1) =>
  ({ state, dispatch }: EditorCommandContext): boolean => {
    const search = getFindState(state);
    const count = search.matches.length;
    if (count === 0) {
      return false;
    }
    if (dispatch) {
      // From the current match; without one, from the selection.
      let index: number;
      if (search.activeIndex === -1) {
        const start = indexFrom(search.matches, state.selection.from);
        index = direction === 1 ? start : (start - 1 + count) % count;
      } else {
        const current = search.matches[search.activeIndex];
        // A current match the selection is not on yet is selected first.
        const onIt =
          current !== undefined &&
          state.selection.from === current.from &&
          state.selection.to === current.to;
        index = onIt ? (search.activeIndex + direction + count) % count : search.activeIndex;
      }
      const match = search.matches[index];
      if (match) {
        dispatch(selectMatch(state.tr, match, index));
      }
    }
    return true;
  };

/** The text that replaces `match`: `$1`, `$&`… are expanded for regular expressions. */
const replacementFor = (
  state: EditorState,
  search: FindState,
  match: FindMatch,
  replacement: string
): string => {
  if (!search.regex) {
    return replacement;
  }
  const pattern = searchPattern(search.query, searchOptions(search), "");
  const text = state.doc.textBetween(match.from, match.to, undefined, objectReplacement);
  return pattern ? text.replace(pattern, replacement) : replacement;
};

declare module "@lexion-rte/core" {
  interface LexionCommands {
    find: [query: string, options?: FindOptions];
    findNext: [];
    findPrevious: [];
    replace: [replacement: string];
    replaceAll: [replacement: string];
    clearFind: [];
  }
}

/**
 * Find and replace. `find(query, options)` highlights every match (`lexion-find-match`, the
 * current one also `lexion-find-match--active`); `findNext()` / `findPrevious()` select the
 * next or previous match, wrapping around; `replace(text)` replaces the current match and
 * moves to the next one; `replaceAll(text)` replaces every match in one undo step;
 * `clearFind()` removes the highlights. Read the matches with `getFindState(editor.state)`.
 * Matches never cross block boundaries. Not part of `StarterKit`; the `@lexion-rte/ui`
 * find item adds a search box (`Mod-f`).
 *
 * ```ts
 * editor.commands.find("colour", { wholeWord: true });
 * editor.commands.replaceAll("color");
 * ```
 */
export const FindReplace = Extension.create<FindReplaceOptions>({
  name: "findReplace",
  addOptions: () => ({
    className: "lexion-find-match",
    activeClassName: "lexion-find-match--active"
  }),
  addCommands: () => ({
    find: ({ state, dispatch }, query, options) => {
      if (typeof query !== "string") {
        return false;
      }
      if (dispatch) {
        const meta: FindMeta = {
          type: "find",
          query,
          options: (options ?? {}) as FindOptions
        };
        dispatch(state.tr.setMeta(findReplaceKey, meta).setMeta("addToHistory", false));
      }
      return true;
    },
    findNext: step(1),
    findPrevious: step(-1),
    replace: ({ state, dispatch }, replacement) => {
      const search = getFindState(state);
      if (typeof replacement !== "string") {
        return false;
      }
      // The current match, or the first one from the selection.
      const index =
        search.activeIndex === -1
          ? indexFrom(search.matches, state.selection.from)
          : search.activeIndex;
      const match = search.matches[index];
      if (!match) {
        return false;
      }
      if (dispatch) {
        const text = replacementFor(state, search, match, replacement);
        const tr = state.tr.insertText(text, match.from, match.to);
        // Move on to the first match after the replaced text.
        const after = match.from + text.length;
        const matches = findMatches(tr.doc, search.query, searchOptions(search));
        const nextIndex = matches.findIndex((candidate) => candidate.from >= after);
        const nextMatch = matches[nextIndex === -1 ? 0 : nextIndex];
        if (nextMatch) {
          dispatch(selectMatch(tr, nextMatch, nextIndex === -1 ? 0 : nextIndex));
        } else {
          dispatch(tr.setSelection(TextSelection.create(tr.doc, after)));
        }
      }
      return true;
    },
    replaceAll: ({ state, dispatch }, replacement) => {
      const search = getFindState(state);
      if (typeof replacement !== "string" || search.matches.length === 0) {
        return false;
      }
      if (dispatch) {
        const tr = state.tr;
        // From the end, so earlier positions stay valid.
        for (const match of [...search.matches].reverse()) {
          tr.insertText(replacementFor(state, search, match, replacement), match.from, match.to);
        }
        dispatch(tr.scrollIntoView());
      }
      return true;
    },
    clearFind: ({ state, dispatch }) => {
      if (getFindState(state).query.length === 0) {
        return false;
      }
      if (dispatch) {
        const meta: FindMeta = { type: "clear" };
        dispatch(state.tr.setMeta(findReplaceKey, meta).setMeta("addToHistory", false));
      }
      return true;
    }
  }),
  addEditorPlugins: ({ options }) => [
    new Plugin<FindState>({
      key: findReplaceKey,
      state: {
        init: () => emptyFindState,
        apply: (tr, previous) =>
          applyFindMeta(tr.getMeta(findReplaceKey) as FindMeta | undefined, tr, previous)
      },
      props: {
        decorations: (state) => {
          const { matches, activeIndex } = getFindState(state);
          if (matches.length === 0) {
            return null;
          }
          return DecorationSet.create(
            state.doc,
            matches.map((match, index) =>
              Decoration.inline(match.from, match.to, {
                class:
                  index === activeIndex
                    ? `${options.className} ${options.activeClassName}`
                    : options.className
              })
            )
          );
        }
      }
    })
  ]
});
