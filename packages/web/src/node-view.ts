import type { PluginLifecycleContext } from "@lexion-rte/core";
import type { Node as DocNode } from "prosemirror-model";
import type {
  Decoration,
  DecorationSource,
  EditorView,
  NodeView,
  ViewMutationRecord
} from "prosemirror-view";

/** The editor as extension hooks see it (`addNodeView` receives it in its context). */
type HookEditor = PluginLifecycleContext["editor"];

/** What a framework node view component receives. */
export interface LexionNodeViewProps {
  readonly editor: HookEditor;
  readonly view: EditorView;
  readonly node: DocNode;
  readonly decorations: readonly Decoration[];
  readonly innerDecorations: DecorationSource;
  /** Whether the node is selected as a node (a `NodeSelection` on it). */
  readonly selected: boolean;
  /** The node's current position, `undefined` once it is no longer in the document. */
  readonly getPos: () => number | undefined;
  /** Merges `attributes` into the node's attributes. */
  readonly updateAttributes: (attributes: Readonly<Record<string, unknown>>) => void;
  /** Removes the node from the document. */
  readonly deleteNode: () => void;
}

export interface LexionNodeViewOptions {
  /** Tag of the outer element. Default `span` for inline nodes, `div` otherwise. */
  readonly as?: string;
  /** Extra class for the outer element (it always has `lexion-node-view`). */
  readonly className?: string;
  /**
   * Tag of the element ProseMirror renders the node's content into. Default `span` for
   * inline nodes, `div` otherwise. Leaf nodes have no content element.
   */
  readonly contentAs?: string;
  /**
   * Whether the editor should ignore `event`. Default: events on form controls and
   * other interactive elements outside the content element.
   */
  readonly stopEvent?: (event: Event, props: LexionNodeViewProps) => boolean;
  /** Whether a DOM mutation is ignored by ProseMirror. Default: mutations outside the content. */
  readonly ignoreMutation?: (mutation: ViewMutationRecord, props: LexionNodeViewProps) => boolean;
}

const interactiveSelector =
  'input, textarea, select, button, option, label, [contenteditable="true"], [data-node-view-interactive]';

/**
 * Base of the framework node views (`ReactNodeViewRenderer`, `VueNodeViewRenderer`…): the
 * ProseMirror side (DOM, selection, mutations, events, node updates) without any framework.
 * Subclasses render the component into `dom` and give it `contentDOM` for the content.
 */
export abstract class LexionFrameworkNodeView implements NodeView {
  public readonly dom: HTMLElement;
  public readonly contentDOM: HTMLElement | null;
  protected node: DocNode;
  protected decorations: readonly Decoration[];
  protected innerDecorations: DecorationSource;
  protected selected = false;

  protected constructor(
    protected readonly editor: HookEditor,
    node: DocNode,
    protected readonly view: EditorView,
    protected readonly getPos: () => number | undefined,
    decorations: readonly Decoration[],
    innerDecorations: DecorationSource,
    protected readonly options: LexionNodeViewOptions = {}
  ) {
    this.node = node;
    this.decorations = decorations;
    this.innerDecorations = innerDecorations;

    const document = view.dom.ownerDocument;
    const inline = node.isInline;
    this.dom = document.createElement(options.as ?? (inline ? "span" : "div"));
    this.dom.className = ["lexion-node-view", options.className].filter(Boolean).join(" ");
    this.dom.dataset["nodeViewType"] = node.type.name;

    if (node.isLeaf) {
      this.contentDOM = null;
    } else {
      this.contentDOM = document.createElement(options.contentAs ?? (inline ? "span" : "div"));
      this.contentDOM.dataset["nodeViewContent"] = "";
      this.contentDOM.style.whiteSpace = "inherit";
    }
  }

  /** Renders the component the first time. Called by the renderer right after construction. */
  public abstract mount(): void;
  /** Renders again with new props. */
  protected abstract rerender(): void;
  /** Removes the rendered component. */
  protected abstract unmount(): void;

  public get props(): LexionNodeViewProps {
    return {
      editor: this.editor,
      view: this.view,
      node: this.node,
      decorations: this.decorations,
      innerDecorations: this.innerDecorations,
      selected: this.selected,
      getPos: this.getPos,
      updateAttributes: (attributes) => {
        const pos = this.getPos();
        if (pos === undefined) {
          return;
        }
        this.view.dispatch(
          this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, ...attributes })
        );
      },
      deleteNode: () => {
        const pos = this.getPos();
        if (pos === undefined) {
          return;
        }
        this.view.dispatch(this.view.state.tr.delete(pos, pos + this.node.nodeSize));
      }
    };
  }

  public update(
    node: DocNode,
    decorations: readonly Decoration[],
    innerDecorations: DecorationSource
  ): boolean {
    if (node.type !== this.node.type) {
      return false;
    }
    if (
      node === this.node &&
      decorations === this.decorations &&
      innerDecorations === this.innerDecorations
    ) {
      return true;
    }
    this.node = node;
    this.decorations = decorations;
    this.innerDecorations = innerDecorations;
    this.rerender();
    return true;
  }

  public selectNode(): void {
    this.selected = true;
    this.dom.classList.add("ProseMirror-selectednode");
    this.rerender();
  }

  public deselectNode(): void {
    this.selected = false;
    this.dom.classList.remove("ProseMirror-selectednode");
    this.rerender();
  }

  public stopEvent(event: Event): boolean {
    if (this.options.stopEvent) {
      return this.options.stopEvent(event, this.props);
    }
    const target = event.target as HTMLElement | null;
    if (!target || !this.dom.contains(target) || this.contentDOM?.contains(target)) {
      return false;
    }
    // Only elements inside the node view count: the editor root itself is contenteditable.
    const interactive =
      typeof target.closest === "function" ? target.closest(interactiveSelector) : null;
    return interactive !== null && this.dom.contains(interactive);
  }

  public ignoreMutation(mutation: ViewMutationRecord): boolean {
    if (this.options.ignoreMutation) {
      return this.options.ignoreMutation(mutation, this.props);
    }
    if (mutation.type === "selection") {
      return this.node.isLeaf || this.node.isAtom;
    }
    if (!this.contentDOM) {
      return true;
    }
    if (mutation.target === this.contentDOM && mutation.type === "attributes") {
      return true;
    }
    return !this.contentDOM.contains(mutation.target);
  }

  public destroy(): void {
    this.unmount();
  }
}
