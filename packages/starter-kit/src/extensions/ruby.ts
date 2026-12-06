import type { DOMOutputSpec, Node as DocNode } from "prosemirror-model";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { Node } from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

/** A base text and its annotation (`漢` / `かん`). */
export interface RubyPair {
  readonly base: string;
  readonly text: string;
}

export interface RubyOptions extends HTMLAttributesOptions {
  /** Write `<rp>(</rp>` / `<rp>)</rp>` around each annotation, for readers without ruby. Default `false`. */
  readonly parentheses: boolean;
}

declare module "@lexion-rte/core" {
  interface LexionCommands {
    setRuby: [text: string];
    unsetRuby: [];
  }
}

/** Valid pairs from an attribute value; anything else is dropped. */
export const rubyPairsOf = (value: unknown): RubyPair[] =>
  Array.isArray(value)
    ? value.flatMap((pair: unknown) => {
        const candidate = pair as Partial<Record<keyof RubyPair, unknown>> | null;
        return candidate &&
          typeof candidate.base === "string" &&
          typeof candidate.text === "string" &&
          candidate.base !== ""
          ? [{ base: candidate.base, text: candidate.text }]
          : [];
      })
    : [];

const baseText = (node: DocNode): string =>
  rubyPairsOf(node.attrs["pairs"])
    .map((pair) => pair.base)
    .join("");

/**
 * Pairs of a `<ruby>` element: each run of base text (text and elements other than `rt` /
 * `rp`) with the `<rt>` after it. A base without `<rt>` gets an empty annotation.
 */
const parsePairs = (element: HTMLElement): RubyPair[] => {
  const pairs: RubyPair[] = [];
  let base = "";
  for (const child of Array.from(element.childNodes)) {
    const name = child.nodeName.toLowerCase();
    if (name === "rp") {
      continue;
    }
    if (name === "rt") {
      if (base.trim() !== "") {
        pairs.push({ base: base.trim(), text: (child.textContent ?? "").trim() });
      }
      base = "";
      continue;
    }
    base += child.textContent ?? "";
  }
  if (base.trim() !== "") {
    pairs.push({ base: base.trim(), text: "" });
  }
  return pairs;
};

/**
 * Ruby annotations (`<ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby>`): an inline node holding
 * base / annotation pairs, so per-character annotations survive a round trip. Its text in
 * plain-text output is the base. Commands: `setRuby(text)` annotates the selected text (or
 * replaces the annotation of a selected ruby), `unsetRuby()` turns a selected ruby back
 * into its base text. Not part of `StarterKit`.
 */
export const Ruby = Node.create<RubyOptions>({
  name: "ruby",
  addOptions: () => ({ parentheses: false, HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "inline",
        inline: true,
        atom: true,
        attrs: { pairs: { default: [] } },
        parseDOM: [
          {
            tag: "ruby",
            getAttrs: (element) => {
              const pairs = parsePairs(element);
              return pairs.length > 0 ? { pairs } : false;
            }
          }
        ],
        toDOM: (node) => {
          const children: DOMOutputSpec[] = [];
          for (const pair of rubyPairsOf(node.attrs["pairs"])) {
            children.push(pair.base);
            if (options.parentheses) {
              children.push(["rp", "("], ["rt", pair.text], ["rp", ")"]);
            } else {
              children.push(["rt", pair.text]);
            }
          }
          return ["ruby", {}, ...children] as DOMOutputSpec;
        },
        leafText: baseText
      },
      options.HTMLAttributes
    ),
  addCommands: ({ name }) => ({
    setRuby: ({ state, dispatch }, text) => {
      if (typeof text !== "string" || text.trim() === "") {
        return false;
      }
      const type = getNodeType(name, state.schema);
      const { selection } = state;
      if (selection instanceof NodeSelection && selection.node.type === type) {
        const node = type.create(
          { pairs: [{ base: baseText(selection.node), text: text.trim() }] },
          null,
          selection.node.marks
        );
        if (dispatch) {
          const tr = state.tr.replaceWith(selection.from, selection.to, node);
          dispatch(tr.setSelection(NodeSelection.create(tr.doc, selection.from)));
        }
        return true;
      }
      const { $from, $to, from, to, empty } = selection;
      if (empty || !$from.sameParent($to) || !$from.parent.inlineContent) {
        return false;
      }
      // Plain text only: other inline nodes (images, mentions) cannot be annotated.
      let plain = true;
      state.doc.nodesBetween(from, to, (node) => {
        if (node.isInline && !node.isText) {
          plain = false;
        }
      });
      const base = state.doc.textBetween(from, to);
      if (!plain || base.trim() === "") {
        return false;
      }
      if (dispatch) {
        const node = type.create(
          { pairs: [{ base, text: text.trim() }] },
          null,
          state.doc.nodeAt(from)?.marks ?? $from.marks()
        );
        const tr = state.tr.replaceWith(from, to, node);
        dispatch(tr.setSelection(NodeSelection.create(tr.doc, from)).scrollIntoView());
      }
      return true;
    },
    unsetRuby: ({ state, dispatch }) => {
      const { selection } = state;
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== name) {
        return false;
      }
      const base = baseText(selection.node);
      if (dispatch) {
        const tr = state.tr.replaceWith(
          selection.from,
          selection.to,
          state.schema.text(base, selection.node.marks)
        );
        dispatch(
          tr.setSelection(
            TextSelection.create(tr.doc, selection.from, selection.from + base.length)
          )
        );
      }
      return true;
    }
  })
});
