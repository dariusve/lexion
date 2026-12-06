import { InputRule } from "prosemirror-inputrules";
import type { Node as DocNode } from "prosemirror-model";
import { NodeSelection, TextSelection, type Command } from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";
import { Extension, Node, type CommandHandler } from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

/**
 * Renders `latex` into `element`, e.g. with KaTeX:
 * `(latex, element, { displayMode }) => katex.render(latex, element, { displayMode })`.
 * An error it throws is shown as the LaTeX source with the class `lexion-math--error`.
 */
export type MathRenderer = (
  latex: string,
  element: HTMLElement,
  options: { readonly displayMode: boolean }
) => void;

export interface MathNodeOptions extends HTMLAttributesOptions {
  /** Renders a formula in the editor. Default: shows the LaTeX source as text. */
  readonly render: MathRenderer | null;
  /** Text shown for an empty formula. Default `"Empty formula"`. */
  readonly emptyLabel: string;
}

export interface MathematicsOptions {
  readonly render: MathRenderer | null;
  readonly emptyLabel: string;
  /** `$x^2$` creates inline math, `$$ ` at the start of an empty line block math. Default `true`. */
  readonly inputRules: boolean;
}

declare module "@lexion-rte/core" {
  interface LexionCommands {
    insertInlineMath: [latex: string];
    insertBlockMath: [latex: string];
    updateMath: [latex: string];
  }
}

const inlineName = "inline_math";
const blockName = "block_math";

export const lexionMathClassNames = {
  root: "lexion-math",
  inline: "lexion-math--inline",
  block: "lexion-math--block",
  empty: "lexion-math--empty",
  error: "lexion-math--error",
  editing: "lexion-math--editing",
  source: "lexion-math__source",
  preview: "lexion-math__preview"
} as const;

const names = lexionMathClassNames;

const latexOf = (node: DocNode): string => String(node.attrs["latex"] ?? "");

const renderInto = (
  element: HTMLElement,
  latex: string,
  displayMode: boolean,
  options: Pick<MathNodeOptions, "render" | "emptyLabel">
): void => {
  element.replaceChildren();
  element.classList.remove(names.error, names.empty);
  element.removeAttribute("title");
  if (latex.trim() === "") {
    element.classList.add(names.empty);
    element.textContent = options.emptyLabel;
    return;
  }
  if (!options.render) {
    element.textContent = latex;
    return;
  }
  try {
    options.render(latex, element, { displayMode });
  } catch (error) {
    element.replaceChildren();
    element.classList.add(names.error);
    element.textContent = latex;
    element.title = error instanceof Error ? error.message : String(error);
  }
};

/** A formula: rendered output, and a LaTeX field while it is edited. */
class MathView implements NodeView {
  public readonly dom: HTMLElement;
  private readonly preview: HTMLElement;
  private source: HTMLInputElement | HTMLTextAreaElement | null = null;
  private node: DocNode;

  public constructor(
    node: DocNode,
    private readonly view: EditorView,
    private readonly getPos: () => number | undefined,
    private readonly options: MathNodeOptions,
    private readonly displayMode: boolean
  ) {
    this.node = node;
    const document = view.dom.ownerDocument;
    this.dom = document.createElement(displayMode ? "div" : "span");
    this.dom.className = `${names.root} ${displayMode ? names.block : names.inline}`;
    this.dom.dataset["type"] = displayMode ? "block-math" : "inline-math";
    for (const [name, value] of Object.entries(options.HTMLAttributes)) {
      this.dom.setAttribute(name, value);
    }
    this.preview = document.createElement(displayMode ? "div" : "span");
    this.preview.className = names.preview;
    this.dom.appendChild(this.preview);
    this.dom.addEventListener("dblclick", () => this.edit());
    this.render();
  }

  private render(latex = latexOf(this.node)): void {
    renderInto(this.preview, latex, this.displayMode, this.options);
  }

  /** Shows the LaTeX field. */
  public edit(): void {
    if (this.source || !this.view.editable) {
      return;
    }
    const document = this.dom.ownerDocument;
    const source = this.displayMode
      ? document.createElement("textarea")
      : document.createElement("input");
    source.className = names.source;
    source.value = latexOf(this.node);
    source.setAttribute("aria-label", "LaTeX");
    source.spellcheck = false;
    if (this.displayMode) {
      source.setAttribute("rows", String(Math.max(2, source.value.split("\n").length)));
    }
    source.addEventListener("input", () => this.render(source.value));
    source.addEventListener("keydown", (keydown) => {
      const event = keydown as KeyboardEvent;
      if (event.key === "Escape") {
        event.preventDefault();
        this.stop(false);
      } else if (event.key === "Enter" && (!this.displayMode || event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        this.stop(true);
      }
    });
    source.addEventListener("blur", () => this.stop(true));
    this.source = source;
    this.dom.classList.add(names.editing);
    this.dom.insertBefore(source, this.preview);
    source.focus();
  }

  /** Hides the LaTeX field, saving its value when `save`. */
  private stop(save: boolean): void {
    const source = this.source;
    if (!source) {
      return;
    }
    this.source = null;
    source.remove();
    this.dom.classList.remove(names.editing);
    const pos = this.getPos();
    const latex = source.value;
    if (pos === undefined) {
      return;
    }
    const { state } = this.view;
    const tr = state.tr;
    if (save && latex !== latexOf(this.node)) {
      tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, latex });
    } else {
      this.render();
    }
    // Back to the editor, with the cursor after the formula.
    tr.setSelection(TextSelection.near(tr.doc.resolve(pos + this.node.nodeSize)));
    this.view.dispatch(tr);
    this.view.focus();
  }

  public update(node: DocNode): boolean {
    if (node.type !== this.node.type) {
      return false;
    }
    const changed = latexOf(node) !== latexOf(this.node);
    this.node = node;
    if (changed && !this.source) {
      this.render();
    }
    return true;
  }

  public selectNode(): void {
    this.dom.classList.add("ProseMirror-selectednode");
  }

  public deselectNode(): void {
    this.dom.classList.remove("ProseMirror-selectednode");
  }

  public stopEvent(event: Event): boolean {
    return this.source !== null && event.target === this.source;
  }

  public ignoreMutation(): boolean {
    return true;
  }

  public destroy(): void {
    this.source = null;
  }
}

const mathViews = new WeakMap<globalThis.Node, MathView>();

/** Enter on a selected formula opens its LaTeX field. */
const editSelected: Command = (state, _dispatch, view) => {
  const { selection } = state;
  if (!(selection instanceof NodeSelection) || !view) {
    return false;
  }
  const type = selection.node.type.name;
  if (type !== inlineName && type !== blockName) {
    return false;
  }
  const dom = view.nodeDOM(selection.from);
  const nodeView = dom ? mathViews.get(dom) : undefined;
  if (!nodeView) {
    return false;
  }
  nodeView.edit();
  return true;
};

const createView =
  (options: MathNodeOptions, displayMode: boolean) =>
  (node: DocNode, view: EditorView, getPos: () => number | undefined): MathView => {
    const nodeView = new MathView(node, view, getPos, options, displayMode);
    mathViews.set(nodeView.dom, nodeView);
    return nodeView;
  };

const mathSpecDOM = (tag: "span" | "div", type: string) => ({
  parseDOM: [
    {
      tag: `${tag}[data-type="${type}"]`,
      getAttrs: (element: HTMLElement) => ({
        latex: element.getAttribute("data-latex") ?? element.textContent ?? ""
      })
    }
  ],
  toDOM: (node: DocNode) =>
    [tag, { "data-type": type, "data-latex": latexOf(node) }, latexOf(node)] as const
});

const defaultNodeOptions = (): MathNodeOptions => ({
  render: null,
  emptyLabel: "Empty formula",
  HTMLAttributes: {}
});

/** Inserts a formula of type `name` at the selection. */
const insertMath =
  (name: string): CommandHandler =>
  ({ state, dispatch }, latex) => {
    if (typeof latex !== "string") {
      return false;
    }
    const node = getNodeType(name, state.schema).create({ latex });
    if (node.isInline && !state.selection.$from.parent.inlineContent) {
      return false;
    }
    dispatch?.(state.tr.replaceSelectionWith(node).scrollIntoView());
    return true;
  };

/** Inline formula (`<span data-type="inline-math" data-latex>`), an atom with a `latex` attribute. */
export const InlineMath = Node.create<MathNodeOptions>({
  name: inlineName,
  addOptions: defaultNodeOptions,
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "inline",
        inline: true,
        atom: true,
        attrs: { latex: { default: "" } },
        ...mathSpecDOM("span", "inline-math"),
        leafText: latexOf
      },
      options.HTMLAttributes
    ),
  addCommands: () => ({
    insertInlineMath: insertMath(inlineName)
  }),
  addKeyboardShortcuts: () => ({ Enter: editSelected }),
  addNodeView: ({ options }) => createView(options, false)
});

/** Block formula (`<div data-type="block-math" data-latex>`), shown in display mode. */
export const BlockMath = Node.create<MathNodeOptions>({
  name: blockName,
  addOptions: defaultNodeOptions,
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "block",
        atom: true,
        attrs: { latex: { default: "" } },
        ...mathSpecDOM("div", "block-math")
      },
      options.HTMLAttributes
    ),
  addCommands: () => ({
    insertBlockMath: insertMath(blockName)
  }),
  addKeyboardShortcuts: () => ({ Enter: editSelected }),
  addNodeView: ({ options }) => createView(options, true)
});

/**
 * Inline and block formulas stored as LaTeX (`InlineMath`, `BlockMath`). Lexion does not
 * render LaTeX itself: pass `render` (KaTeX, MathJax…), or the source is shown as text.
 * Double-click a formula, or press Enter while it is selected, to edit its LaTeX; Enter
 * (Mod-Enter in a block) or leaving the field saves it, Escape cancels. Commands:
 * `insertInlineMath(latex)`, `insertBlockMath(latex)`, `updateMath(latex)` (the selected
 * formula). Not part of `StarterKit`.
 */
export const Mathematics = Extension.create<MathematicsOptions>({
  name: "mathematics",
  addOptions: () => ({ render: null, emptyLabel: "Empty formula", inputRules: true }),
  addExtensions: ({ options }) => {
    const nodeOptions = { render: options.render, emptyLabel: options.emptyLabel };
    return [InlineMath.configure(nodeOptions), BlockMath.configure(nodeOptions)];
  },
  addCommands: () => ({
    updateMath: ({ state, dispatch }, latex) => {
      const { selection } = state;
      if (
        typeof latex !== "string" ||
        !(selection instanceof NodeSelection) ||
        (selection.node.type.name !== inlineName && selection.node.type.name !== blockName)
      ) {
        return false;
      }
      if (dispatch) {
        const tr = state.tr.setNodeMarkup(selection.from, undefined, {
          ...selection.node.attrs,
          latex
        });
        dispatch(tr.setSelection(NodeSelection.create(tr.doc, selection.from)));
      }
      return true;
    }
  }),
  addInputRules: ({ options, schema }) => {
    if (!options.inputRules) {
      return [];
    }
    const inline = getNodeType(inlineName, schema);
    const block = getNodeType(blockName, schema);
    return [
      new InputRule(/(^|\s)\$([^\s$](?:[^$]*[^\s$])?)\$$/, (state, match, start, end) => {
        const from = start + (match[1] ?? "").length;
        return state.tr.replaceWith(from, end, inline.create({ latex: match[2] ?? "" }));
      }),
      new InputRule(/^\$\$\s$/, (state, _match, start, end) => {
        const $start = state.doc.resolve(start);
        if ($start.parent.content.size !== end - start) {
          return null;
        }
        const from = $start.before();
        const to = $start.after();
        const tr = state.tr.replaceWith(from, to, block.create());
        return tr.setSelection(NodeSelection.create(tr.doc, from));
      })
    ];
  }
});
