import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { Extension } from "@lexion-rte/core";

/** A highlighted range of a code block's text (offsets into the text). */
export interface CodeToken {
  readonly from: number;
  readonly to: number;
  /** Class(es) for the range, e.g. `"hljs-keyword"`. */
  readonly className?: string;
  /** Inline style for the range, e.g. `"color: #d73a49"` (Shiki themes). */
  readonly style?: string;
}

/**
 * Turns a code block's text into tokens. Return `null` to leave the block unhighlighted
 * (unknown language, highlighter not loaded yet…). Called again only for blocks whose
 * text or language changed.
 */
export type CodeHighlighter = (
  code: string,
  language: string | null
) => readonly CodeToken[] | null;

export interface CodeBlockHighlightOptions {
  /** The highlighter, e.g. `createLowlightHighlighter(lowlight)`. Default `null` (none). */
  readonly highlighter: CodeHighlighter | null;
  /** Name of the code block node type. Default `"code_block"`. */
  readonly nodeName: string;
}

interface HighlightState {
  readonly decorations: DecorationSet;
  readonly cache: WeakMap<DocNode, readonly CodeToken[] | null>;
}

const highlightKey = new PluginKey<HighlightState>("lexion-code-highlight");
const refreshMeta = "refresh";

const decorateBlock = (
  node: DocNode,
  pos: number,
  highlighter: CodeHighlighter,
  cache: WeakMap<DocNode, readonly CodeToken[] | null>,
  out: Decoration[]
): void => {
  let tokens = cache.get(node);
  if (tokens === undefined) {
    try {
      tokens = highlighter(node.textContent, (node.attrs["language"] as string | null) ?? null);
    } catch {
      tokens = null;
    }
    cache.set(node, tokens);
  }
  const size = node.content.size;
  for (const token of tokens ?? []) {
    const from = Math.max(0, token.from);
    const to = Math.min(size, token.to);
    if (to <= from || (!token.className && !token.style)) {
      continue;
    }
    out.push(
      Decoration.inline(pos + 1 + from, pos + 1 + to, {
        ...(token.className ? { class: token.className } : {}),
        ...(token.style ? { style: token.style } : {})
      })
    );
  }
};

const decorate = (
  doc: DocNode,
  options: CodeBlockHighlightOptions,
  cache: WeakMap<DocNode, readonly CodeToken[] | null>
): DecorationSet => {
  const highlighter = options.highlighter;
  if (!highlighter) {
    return DecorationSet.empty;
  }
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === options.nodeName) {
      decorateBlock(node, pos, highlighter, cache, decorations);
      return false;
    }
    // Textblocks other than code blocks hold no code blocks.
    return !node.isTextblock;
  });
  return DecorationSet.create(doc, decorations);
};

/**
 * Syntax highlighting for code blocks, as decorations (the document is not changed). Bring
 * any highlighter; for lowlight (highlight.js):
 *
 * ```ts
 * import { common, createLowlight } from "lowlight";
 * CodeBlockHighlight.configure({ highlighter: createLowlightHighlighter(createLowlight(common)) })
 * ```
 *
 * Pair it with a highlight.js theme stylesheet. When a highlighter becomes ready later (an
 * async Shiki setup), run `editor.commands.refreshCodeHighlighting()`.
 */
export const CodeBlockHighlight = Extension.create<CodeBlockHighlightOptions>({
  name: "codeBlockHighlight",
  addOptions: () => ({ highlighter: null, nodeName: "code_block" }),
  addCommands: () => ({
    refreshCodeHighlighting: (context) => {
      context.dispatch?.(context.state.tr.setMeta(highlightKey, refreshMeta));
      return true;
    }
  }),
  addEditorPlugins: ({ options }) => [
    new Plugin<HighlightState>({
      key: highlightKey,
      state: {
        init: (_config, state) => {
          const cache = new WeakMap<DocNode, readonly CodeToken[] | null>();
          return { cache, decorations: decorate(state.doc, options, cache) };
        },
        apply: (tr, previous) => {
          if (tr.getMeta(highlightKey) === refreshMeta) {
            const cache = new WeakMap<DocNode, readonly CodeToken[] | null>();
            return { cache, decorations: decorate(tr.doc, options, cache) };
          }
          if (!tr.docChanged || !options.highlighter) {
            return previous;
          }
          // Map unchanged decorations and re-decorate only code blocks touched by `tr`.
          let set = previous.decorations.map(tr.mapping, tr.doc);
          const touched = new Map<number, DocNode>();
          const maps = tr.mapping.maps;
          const collectAt = (from: number, to: number): void => {
            tr.doc.nodesBetween(
              Math.max(0, from - 1),
              Math.min(tr.doc.content.size, to + 1),
              (node, pos) => {
                if (node.type.name === options.nodeName) {
                  touched.set(pos, node);
                  return false;
                }
                return !node.isTextblock;
              }
            );
          };
          for (let i = 0; i < maps.length; i += 1) {
            const rest = tr.mapping.slice(i + 1);
            let mapped = false;
            maps[i]!.forEach((_os, _oe, newStart, newEnd) => {
              mapped = true;
              collectAt(rest.map(newStart, -1), rest.map(newEnd, 1));
            });
            // `AttrStep` (e.g. changing `language`) has an empty StepMap and carries `pos`.
            const stepPos = (tr.steps[i] as { readonly pos?: unknown } | undefined)?.pos;
            if (!mapped && typeof stepPos === "number") {
              const at = rest.map(stepPos, 1);
              collectAt(at, at);
            }
          }
          if (touched.size === 0) {
            return { cache: previous.cache, decorations: set };
          }
          const toRemove: Decoration[] = [];
          const toAdd: Decoration[] = [];
          for (const [pos, node] of touched) {
            toRemove.push(...set.find(pos, pos + node.nodeSize));
            decorateBlock(node, pos, options.highlighter, previous.cache, toAdd);
          }
          if (toRemove.length > 0) set = set.remove(toRemove);
          if (toAdd.length > 0) set = set.add(tr.doc, toAdd);
          return { cache: previous.cache, decorations: set };
        }
      },
      props: {
        decorations: (state) => highlightKey.getState(state)?.decorations
      }
    })
  ]
});

/** The parts of a lowlight instance (`createLowlight(...)`) the adapter uses. */
export interface LowlightLike {
  highlight(language: string, value: string): HastParent;
  highlightAuto(value: string): HastParent;
  registered(language: string): boolean;
}

interface HastNode {
  readonly type: string;
  readonly value?: string;
  readonly properties?: { readonly className?: unknown };
  readonly children?: readonly HastNode[];
}

type HastParent = HastNode;

export interface LowlightHighlighterOptions {
  /** Guess the language of blocks without a (registered) language. Default `false`. */
  readonly autoDetect?: boolean;
}

const classNameOf = (node: HastNode): string | null => {
  const className = node.properties?.className;
  if (Array.isArray(className)) {
    const names = className.filter((name): name is string => typeof name === "string");
    return names.length > 0 ? names.join(" ") : null;
  }
  return typeof className === "string" && className.length > 0 ? className : null;
};

/** Flattens a lowlight (hast) tree into tokens; nested spans give nested tokens. */
const hastTokens = (root: HastNode): CodeToken[] => {
  const tokens: CodeToken[] = [];
  let offset = 0;
  const walk = (node: HastNode): void => {
    if (node.type === "text") {
      offset += node.value?.length ?? 0;
      return;
    }
    const start = offset;
    for (const child of node.children ?? []) {
      walk(child);
    }
    const className = node.type === "element" ? classNameOf(node) : null;
    if (className && offset > start) {
      tokens.push({ from: start, to: offset, className });
    }
  };
  walk(root);
  return tokens;
};

/** A `CodeHighlighter` from a lowlight instance (highlight.js classes such as `hljs-keyword`). */
export const createLowlightHighlighter =
  (
    lowlight: LowlightLike,
    { autoDetect = false }: LowlightHighlighterOptions = {}
  ): CodeHighlighter =>
  (code, language) => {
    if (language && lowlight.registered(language)) {
      return hastTokens(lowlight.highlight(language, code));
    }
    return autoDetect && code.trim().length > 0 ? hastTokens(lowlight.highlightAuto(code)) : null;
  };

// Typed `editor.execute()` / `editor.commands` for the highlighting command.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    refreshCodeHighlighting: [];
  }
}
