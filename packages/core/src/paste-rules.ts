import type { Attrs, MarkType } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "prosemirror-state";

export interface PasteRuleContext {
  /** The state after the paste. */
  readonly state: EditorState;
  /** Transaction to add changes to. Positions in `range` are already mapped through it. */
  readonly tr: Transaction;
  readonly match: RegExpExecArray;
  readonly range: { readonly from: number; readonly to: number };
}

/**
 * Runs on pasted text: every match of `find` inside the pasted range of a textblock (not
 * code blocks) calls `handler`. Matches are handled last to first.
 */
export interface PasteRule {
  readonly find: RegExp;
  readonly handler: (context: PasteRuleContext) => void;
}

interface FoundMatch {
  readonly rule: PasteRule;
  readonly match: RegExpExecArray;
  readonly from: number;
  readonly to: number;
}

const isPaste = (transaction: Transaction): boolean =>
  transaction.getMeta("uiEvent") === "paste" || transaction.getMeta("paste") === true;

/** Ranges in `newState.doc` that the pasting transactions inserted. */
const pastedRanges = (transactions: readonly Transaction[]): Array<[number, number]> => {
  const ranges: Array<[number, number]> = [];
  transactions.forEach((transaction, index) => {
    if (!isPaste(transaction)) {
      return;
    }
    const maps = transaction.mapping.maps;
    maps.forEach((map, stepIndex) => {
      map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
        let from = newStart;
        let to = newEnd;
        const rest = transaction.mapping.slice(stepIndex + 1);
        from = rest.map(from, -1);
        to = rest.map(to, 1);
        for (const later of transactions.slice(index + 1)) {
          from = later.mapping.map(from, -1);
          to = later.mapping.map(to, 1);
        }
        if (to > from) {
          ranges.push([from, to]);
        }
      });
    });
  });
  return ranges;
};

const globalPattern = (pattern: RegExp): RegExp =>
  pattern.global
    ? new RegExp(pattern.source, pattern.flags)
    : new RegExp(pattern.source, `${pattern.flags}g`);

const findMatches = (
  state: EditorState,
  rules: readonly PasteRule[],
  ranges: ReadonlyArray<[number, number]>
): FoundMatch[] => {
  const found: FoundMatch[] = [];
  const seen = new Set<string>();

  for (const [rangeFrom, rangeTo] of ranges) {
    state.doc.nodesBetween(rangeFrom, rangeTo, (node, pos) => {
      if (!node.isTextblock) {
        return true;
      }
      if (node.type.spec.code) {
        return false;
      }
      // One character per position: inline leaf nodes become U+FFFC.
      const text = node.textBetween(0, node.content.size, undefined, "￼");
      const start = pos + 1;
      for (const rule of rules) {
        const pattern = globalPattern(rule.find);
        for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
          if (match[0].length === 0) {
            pattern.lastIndex += 1;
            continue;
          }
          const from = start + match.index;
          const to = from + match[0].length;
          const key = `${rules.indexOf(rule)}:${from}:${to}`;
          if (to > rangeFrom && from < rangeTo && !seen.has(key)) {
            seen.add(key);
            found.push({ rule, match, from, to });
          }
        }
      }
      return false;
    });
  }

  return found.sort((a, b) => b.from - a.from);
};

/** Builds the plugin that applies `rules` to pasted content. */
export const createPasteRulesPlugin = (rules: readonly PasteRule[]): Plugin =>
  new Plugin({
    key: new PluginKey("lexion-paste-rules"),
    appendTransaction: (transactions, _oldState, state) => {
      const ranges = pastedRanges(transactions);
      if (ranges.length === 0) {
        return null;
      }
      const matches = findMatches(state, rules, ranges);
      if (matches.length === 0) {
        return null;
      }

      const tr = state.tr;
      for (const { rule, match, from, to } of matches) {
        const range = { from: tr.mapping.map(from), to: tr.mapping.map(to) };
        rule.handler({ state, tr, match, range });
      }
      return tr.docChanged || tr.storedMarksSet ? tr : null;
    }
  });

export interface MarkPasteRuleOptions {
  readonly find: RegExp;
  /** Mark type or mark name. */
  readonly type: MarkType | string;
  readonly getAttributes?: (match: RegExpExecArray) => Attrs | null | false;
}

/**
 * Adds a mark to pasted text matching `find`. When `find` has capture groups, only the last
 * group is kept and marked: with the pattern `[*][*]([^*]+)[*][*]`, pasted `**bold**` becomes
 * a marked `bold`. Without groups the whole match is marked. `getAttributes` returning
 * `false` skips the match.
 */
export const markPasteRule = ({ find, type, getAttributes }: MarkPasteRuleOptions): PasteRule => ({
  find,
  handler: ({ state, tr, match, range }) => {
    const markType = typeof type === "string" ? state.schema.marks[type] : type;
    const attributes = getAttributes ? getAttributes(match) : null;
    if (!markType || attributes === false) {
      return;
    }

    const groupText = match.length > 1 ? match[match.length - 1] : undefined;
    if (groupText === undefined) {
      tr.addMark(range.from, range.to, markType.create(attributes));
      return;
    }

    const offset = match[0].lastIndexOf(groupText);
    const textFrom = range.from + offset;
    const textTo = textFrom + groupText.length;
    tr.delete(textTo, range.to);
    tr.delete(range.from, textFrom);
    tr.addMark(range.from, range.from + groupText.length, markType.create(attributes));
  }
});
