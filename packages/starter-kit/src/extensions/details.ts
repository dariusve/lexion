import {
  DOMParser as SchemaDOMParser,
  Fragment,
  type Node as DocNode,
  type ResolvedPos,
  type Schema
} from "prosemirror-model";
import {
  Plugin,
  PluginKey,
  TextSelection,
  type Command,
  type EditorState,
  type Transaction
} from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";
import { Node } from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

export interface DetailsOptions extends HTMLAttributesOptions {
  /** Accessible name of the open/close button in the editor. Default `"Toggle details"`. */
  readonly toggleLabel: string;
}

declare module "@lexion-rte/core" {
  interface LexionCommands {
    setDetails: [];
    unsetDetails: [];
    toggleDetails: [];
  }
}

const detailsName = "details";
const summaryName = "details_summary";
const contentName = "details_content";

/** The innermost details around `$pos`: its depth, or `null`. */
const findDetails = ($pos: ResolvedPos, schema: Schema): number | null => {
  const details = schema.nodes[detailsName];
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type === details) {
      return depth;
    }
  }
  return null;
};

/** Wraps the selected blocks in an open details with an empty summary; the cursor goes there. */
const setDetails: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const range = $from.blockRange($to);
  if (!range) {
    return false;
  }
  const schema = state.schema;
  const details = getNodeType(detailsName, schema);
  const contentType = getNodeType(contentName, schema);
  const blocks = state.doc.slice(range.start, range.end).content;
  if (
    !contentType.validContent(blocks) ||
    !range.parent.canReplaceWith(range.startIndex, range.endIndex, details)
  ) {
    return false;
  }
  const node = details.create({ open: true }, [
    getNodeType(summaryName, schema).create(),
    contentType.create(null, blocks)
  ]);
  if (dispatch) {
    const tr = state.tr.replaceWith(range.start, range.end, node);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, range.start + 2)).scrollIntoView());
  }
  return true;
};

/** Replaces the details around the cursor with its summary (as a paragraph) and content. */
const unsetDetails: Command = (state, dispatch) => {
  const depth = findDetails(state.selection.$from, state.schema);
  if (depth === null) {
    return false;
  }
  const $from = state.selection.$from;
  const node = $from.node(depth);
  const summary = node.firstChild;
  const content = node.lastChild;
  const blocks: DocNode[] = [];
  if (summary && summary.content.size > 0) {
    blocks.push(getNodeType("paragraph", state.schema).create(null, summary.content));
  }
  content?.forEach((block) => blocks.push(block));
  const start = $from.before(depth);
  const parent = $from.node(depth - 1);
  const index = $from.index(depth - 1);
  if (blocks.length === 0 || !parent.canReplace(index, index + 1, Fragment.from(blocks))) {
    return false;
  }
  if (dispatch) {
    const tr = state.tr.replaceWith(start, start + node.nodeSize, blocks);
    dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(start + 1))).scrollIntoView());
  }
  return true;
};

/** Opens or closes `node` at `pos`; closing moves a cursor inside the content to the summary. */
const setOpen = (state: EditorState, pos: number, node: DocNode, open: boolean): Transaction => {
  const tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, open });
  const summary = node.firstChild;
  const contentStart = pos + 1 + (summary?.nodeSize ?? 0);
  const { from } = state.selection;
  if (!open && from > contentStart && from < pos + node.nodeSize) {
    tr.setSelection(TextSelection.create(tr.doc, contentStart - 1));
  }
  return tr;
};

const toggleDetails: Command = (state, dispatch) => {
  const $from = state.selection.$from;
  const depth = findDetails($from, state.schema);
  if (depth === null) {
    return false;
  }
  const node = $from.node(depth);
  dispatch?.(setOpen(state, $from.before(depth), node, !node.attrs["open"]).scrollIntoView());
  return true;
};

/** Enter in a summary opens the details and moves to the start of its content. */
const enterContent: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type.name !== summaryName) {
    return false;
  }
  const depth = $from.depth - 1;
  const details = $from.node(depth);
  const pos = $from.before(depth);
  if (dispatch) {
    const tr = state.tr.setNodeMarkup(pos, undefined, { ...details.attrs, open: true });
    const contentStart = pos + 1 + (details.firstChild?.nodeSize ?? 0);
    dispatch(
      tr.setSelection(TextSelection.near(tr.doc.resolve(contentStart + 1))).scrollIntoView()
    );
  }
  return true;
};

/** Backspace at the start of a summary removes the details, keeping its text and content. */
const backspaceSummary: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type.name !== summaryName || $from.parentOffset > 0) {
    return false;
  }
  return unsetDetails(state, dispatch);
};

/** Open/close button and body; works in every adapter. */
class DetailsView implements NodeView {
  public readonly dom: HTMLElement;
  public readonly contentDOM: HTMLElement;
  private readonly button: HTMLButtonElement;
  private node: DocNode;
  /** Open state shown while the view is read-only (toggling does not change the document). */
  private localOpen: boolean | null = null;

  public constructor(
    node: DocNode,
    private readonly view: EditorView,
    private readonly getPos: () => number | undefined,
    options: DetailsOptions
  ) {
    this.node = node;
    const document = view.dom.ownerDocument;
    this.dom = document.createElement("div");
    this.dom.className = "lexion-details";
    this.dom.dataset["type"] = "details";
    for (const [name, value] of Object.entries(options.HTMLAttributes)) {
      this.dom.setAttribute(name, value);
    }
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "lexion-details__toggle";
    this.button.contentEditable = "false";
    this.button.setAttribute("aria-label", options.toggleLabel);
    this.button.addEventListener("mousedown", (event) => event.preventDefault());
    this.button.addEventListener("click", () => this.toggle());
    this.dom.appendChild(this.button);
    this.contentDOM = document.createElement("div");
    this.contentDOM.className = "lexion-details__body";
    this.dom.appendChild(this.contentDOM);
    this.sync();
  }

  private toggle(): void {
    const pos = this.getPos();
    if (!this.view.editable || pos === undefined) {
      this.localOpen = !this.isOpen();
      this.sync();
      return;
    }
    const open = !this.node.attrs["open"];
    this.view.dispatch(setOpen(this.view.state, pos, this.node, open));
  }

  private isOpen(): boolean {
    return this.localOpen ?? Boolean(this.node.attrs["open"]);
  }

  private sync(): void {
    const open = this.isOpen();
    this.dom.toggleAttribute("data-open", open);
    this.button.setAttribute("aria-expanded", String(open));
  }

  public update(node: DocNode): boolean {
    if (node.type !== this.node.type) {
      return false;
    }
    if (node.attrs["open"] !== this.node.attrs["open"]) {
      this.localOpen = null;
    }
    this.node = node;
    this.sync();
    return true;
  }

  public stopEvent(event: Event): boolean {
    return event.target === this.button;
  }

  public ignoreMutation(mutation: {
    readonly target: globalThis.Node;
    readonly type: string;
  }): boolean {
    return mutation.type !== "selection" && !this.contentDOM.contains(mutation.target);
  }
}

/**
 * The state with the DOM caret as its selection: a `beforeinput` can come before ProseMirror has
 * read a caret that just moved.
 */
const withDOMCaret = (view: EditorView): EditorState => {
  const selection = view.dom.ownerDocument.getSelection();
  const node = selection?.anchorNode;
  if (!selection?.isCollapsed || !node || !view.dom.contains(node)) {
    return view.state;
  }
  const pos = view.posAtDOM(node, selection.anchorOffset);
  const { state } = view;
  if (pos === state.selection.head || pos < 0 || pos > state.doc.content.size) {
    return state;
  }
  return state.apply(state.tr.setSelection(TextSelection.near(state.doc.resolve(pos))));
};

/** Opens closed details when the cursor gets into their content (arrow keys, find, undo). */
const openAroundSelection = (state: EditorState): Transaction | null => {
  const { $from } = state.selection;
  let tr: Transaction | null = null;
  for (let depth = $from.depth; depth > 1; depth -= 1) {
    const node = $from.node(depth);
    const parent = $from.node(depth - 1);
    if (node.type.name === contentName && !parent.attrs["open"]) {
      tr ??= state.tr;
      tr.setNodeMarkup($from.before(depth - 1), undefined, { ...parent.attrs, open: true });
    }
  }
  return tr;
};

/**
 * Content of a parsed `<details>`: its `<summary>` (or an empty one) and the other children
 * as the content, whether or not they are wrapped in `div[data-type="detailsContent"]`.
 */
const parseDetailsContent = (element: HTMLElement, schema: Schema): Fragment => {
  const parser = SchemaDOMParser.fromSchema(schema);
  const summaryType = getNodeType(summaryName, schema);
  const contentType = getNodeType(contentName, schema);
  const children = Array.from(element.childNodes);
  const summaryElement = children.find(
    (child): child is HTMLElement => child.nodeName.toLowerCase() === "summary"
  );
  const body = element.ownerDocument.createElement("div");
  for (const child of children) {
    if (child === summaryElement) {
      continue;
    }
    const wrapper =
      child.nodeType === 1 && (child as HTMLElement).getAttribute("data-type") === "detailsContent";
    for (const node of wrapper ? Array.from(child.childNodes) : [child]) {
      body.appendChild(node.cloneNode(true));
    }
  }
  const summary = summaryElement
    ? parser.parse(summaryElement, { topNode: summaryType.create() })
    : summaryType.create();
  const content = parser.parse(body, { topNode: contentType.create() });
  return Fragment.from([summary, content]);
};

/** The summary of a `Details` (`<summary>`): one line of text. */
export const DetailsSummary = Node.create<HTMLAttributesOptions>({
  name: summaryName,
  addOptions: () => ({ HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        content: "inline*",
        defining: true,
        isolating: true,
        parseDOM: [{ tag: "summary" }],
        toDOM: () => ["summary", 0]
      },
      options.HTMLAttributes
    )
});

/** The content of a `Details`, shown while it is open. */
export const DetailsContent = Node.create<HTMLAttributesOptions>({
  name: contentName,
  addOptions: () => ({ HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        content: "block+",
        defining: true,
        isolating: true,
        parseDOM: [{ tag: 'div[data-type="detailsContent"]' }],
        toDOM: () => ["div", { "data-type": "detailsContent" }, 0]
      },
      options.HTMLAttributes
    )
});

/**
 * Collapsible section (`<details>` with a `<summary>`), with an `open` attribute. Registers
 * `DetailsSummary` and `DetailsContent`. Commands: `setDetails` (wrap the selected blocks),
 * `unsetDetails`, `toggleDetails`. In the editor a button opens and closes it; Enter in the
 * summary moves to the content, and Backspace at its start removes the details. Not part of
 * `StarterKit`.
 */
export const Details = Node.create<DetailsOptions>({
  name: detailsName,
  addOptions: () => ({ HTMLAttributes: {}, toggleLabel: "Toggle details" }),
  addExtensions: () => [DetailsSummary, DetailsContent],
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "block",
        content: `${summaryName} ${contentName}`,
        defining: true,
        attrs: { open: { default: false } },
        parseDOM: [
          {
            tag: "details",
            getAttrs: (element) => ({ open: element.hasAttribute("open") }),
            getContent: (element, schema) => parseDetailsContent(element as HTMLElement, schema)
          }
        ],
        toDOM: (node) => ["details", node.attrs["open"] ? { open: "" } : {}, 0]
      },
      options.HTMLAttributes
    ),
  addCommands: () => ({
    setDetails: (context) => setDetails(context.state, context.dispatch),
    unsetDetails: (context) => unsetDetails(context.state, context.dispatch),
    toggleDetails: (context) => toggleDetails(context.state, context.dispatch)
  }),
  addKeyboardShortcuts: () => ({ Enter: enterContent, Backspace: backspaceSummary }),
  addEditorPlugins: () => [
    new Plugin({
      key: new PluginKey("lexion-details"),
      appendTransaction: (transactions, _old, state) =>
        transactions.some((tr) => tr.docChanged || tr.selectionSet)
          ? openAroundSelection(state)
          : null,
      props: {
        handleDOMEvents: {
          // Android Chrome leaves Enter to the browser, and ProseMirror reads the change from the
          // DOM afterwards. A native split inside `<summary>` cannot be read back as one, so the
          // paragraph request is handled here before the browser changes anything.
          beforeinput: (view, event) => {
            if (
              event.inputType !== "insertParagraph" ||
              !enterContent(withDOMCaret(view), view.dispatch)
            ) {
              return false;
            }
            event.preventDefault();
            return true;
          }
        }
      }
    })
  ],
  addNodeView:
    ({ options }) =>
    (node, view, getPos) =>
      new DetailsView(node, view, getPos, options)
});
