import { InputRule } from "prosemirror-inputrules";
import { Extension } from "@lexion-rte/core";

/**
 * The typography rules. Each can be turned off (`false`) or given another replacement:
 * `Typography.configure({ openDoubleQuote: "«", closeDoubleQuote: "»", emDash: false })`.
 */
export interface TypographyOptions {
  readonly emDash: string | false;
  readonly ellipsis: string | false;
  readonly openDoubleQuote: string | false;
  readonly closeDoubleQuote: string | false;
  readonly openSingleQuote: string | false;
  readonly closeSingleQuote: string | false;
  readonly leftArrow: string | false;
  readonly rightArrow: string | false;
  readonly doubleRightArrow: string | false;
  readonly copyright: string | false;
  readonly registeredTrademark: string | false;
  readonly trademark: string | false;
  readonly oneHalf: string | false;
  readonly oneQuarter: string | false;
  readonly threeQuarters: string | false;
  readonly plusMinus: string | false;
  readonly notEqual: string | false;
  readonly lessThanOrEqual: string | false;
  readonly greaterThanOrEqual: string | false;
  readonly laquo: string | false;
  readonly raquo: string | false;
  readonly multiplication: string | false;
}

type RuleName = keyof TypographyOptions;

const quoteOpeners = "(?:^|[\\s{[(<'\"\\u2018\\u201C])";

/**
 * Patterns, in priority order. Group 1 is the text that is replaced; text matched after it
 * (a trailing space, the next digit) is kept.
 */
const patterns: ReadonlyArray<readonly [RuleName, RegExp]> = [
  ["emDash", /(--)$/],
  ["ellipsis", /(\.\.\.)$/],
  ["openDoubleQuote", new RegExp(`${quoteOpeners}(")$`)],
  ["closeDoubleQuote", /(")$/],
  ["openSingleQuote", new RegExp(`${quoteOpeners}(')$`)],
  ["closeSingleQuote", /(')$/],
  ["leftArrow", /(<-)$/],
  ["rightArrow", /(->)$/],
  ["doubleRightArrow", /(=>)$/],
  ["copyright", /(\([cC]\))$/],
  ["registeredTrademark", /(\([rR]\))$/],
  ["trademark", /(\([tT][mM]\))$/],
  ["oneHalf", /(?:^|\s)(1\/2)(\s)$/],
  ["oneQuarter", /(?:^|\s)(1\/4)(\s)$/],
  ["threeQuarters", /(?:^|\s)(3\/4)(\s)$/],
  ["plusMinus", /(\+\/-)$/],
  ["notEqual", /(!=)$/],
  ["lessThanOrEqual", /(<=)$/],
  ["greaterThanOrEqual", /(>=)$/],
  ["laquo", /(<<)$/],
  ["raquo", /(>>)$/],
  ["multiplication", /\d+\s?(x)\s?(\d)$/]
];

/** Replaces group 1 of the match with `replacement`, keeping what follows it. */
const textRule = (find: RegExp, replacement: string): InputRule =>
  new InputRule(
    // `d` gives the group's position in the match.
    new RegExp(find.source, `${find.flags}d`),
    (state, match, start, end) => {
      const group = match.indices?.[1];
      const matchStart = match.indices?.[0]?.[0];
      if (!group || matchStart === undefined) {
        return null;
      }
      const from = group[0] - matchStart;
      const kept = match[0].slice(group[1] - matchStart);
      return state.tr.insertText(replacement + kept, start + from, end);
    },
    { inCodeMark: false }
  );

/**
 * Typographic replacements while typing: `--` → —, `...` → …, smart quotes, arrows
 * (`->`, `<-`, `=>`), `(c)` `(r)` `(tm)`, fractions (`1/2 `), `+/-`, `!=`, `<=`, `>=`, `<<`,
 * `>>`, `2x3` → 2×3. Not in code blocks or code marks; `Backspace` right after a replacement
 * undoes it. Not part of `StarterKit`.
 */
export const Typography = Extension.create<TypographyOptions>({
  name: "typography",
  addOptions: () => ({
    emDash: "—",
    ellipsis: "…",
    openDoubleQuote: "“",
    closeDoubleQuote: "”",
    openSingleQuote: "‘",
    closeSingleQuote: "’",
    leftArrow: "←",
    rightArrow: "→",
    doubleRightArrow: "⇒",
    copyright: "©",
    registeredTrademark: "®",
    trademark: "™",
    oneHalf: "½",
    oneQuarter: "¼",
    threeQuarters: "¾",
    plusMinus: "±",
    notEqual: "≠",
    lessThanOrEqual: "≤",
    greaterThanOrEqual: "≥",
    laquo: "«",
    raquo: "»",
    multiplication: "×"
  }),
  addInputRules: ({ options }) =>
    patterns.flatMap(([name, find]) => {
      const replacement = options[name];
      return typeof replacement === "string" ? [textRule(find, replacement)] : [];
    })
});
