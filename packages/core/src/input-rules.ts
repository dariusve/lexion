import { InputRule } from "prosemirror-inputrules";
import type { Attrs, MarkType } from "prosemirror-model";

export interface MarkInputRuleOptions {
  /**
   * Pattern ending with `$`, matched against the text before the cursor plus the typed
   * character. Its last capture group is the text to mark; everything else in the match is
   * removed. Use a lookbehind for context that must stay, e.g. `(?<=^|\s)`.
   */
  readonly find: RegExp;
  /** Mark type or mark name. */
  readonly type: MarkType | string;
  /** Mark attributes; returning `false` skips the match. */
  readonly getAttributes?: (match: RegExpMatchArray) => Attrs | null | false;
}

/**
 * Applies a mark when its Markdown-like syntax is typed: with
 * `find: /(?<=^|\s)[*][*]([^*]+)[*][*]$/`, typing `**bold**` leaves a bold `bold`. The mark
 * is not kept for the text typed next. Does not fire in code blocks or inside code marks,
 * and Backspace right after it (with `undoInputRule`) restores the typed text.
 */
export const markInputRule = ({ find, type, getAttributes }: MarkInputRuleOptions): InputRule =>
  new InputRule(
    find,
    (state, match, start, end) => {
      const markType = typeof type === "string" ? state.schema.marks[type] : type;
      const content = match[match.length - 1];
      const attributes = getAttributes ? getAttributes(match) : null;
      if (!markType || !content || match.length < 2 || attributes === false) {
        return null;
      }

      const contentStart = start + match[0].indexOf(content);
      const contentEnd = contentStart + content.length;
      // The last typed character is not in the document yet (`end` is the cursor), and
      // returning a transaction keeps it out.
      const tr = state.tr;
      if (contentEnd < end) {
        tr.delete(contentEnd, end);
      }
      if (contentStart > start) {
        tr.delete(start, contentStart);
      }
      tr.addMark(start, start + content.length, markType.create(attributes));
      tr.removeStoredMark(markType);
      return tr;
    },
    { inCodeMark: false }
  );
