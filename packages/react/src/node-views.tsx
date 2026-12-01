import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ComponentType,
  type HTMLAttributes,
  type ReactElement,
  type ReactPortal
} from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import type { PluginLifecycleContext } from "@lexion-rte/core";
import {
  LexionFrameworkNodeView,
  type LexionNodeViewOptions,
  type LexionNodeViewProps
} from "@lexion-rte/web";
import type { Node as DocNode } from "prosemirror-model";
import type {
  Decoration,
  DecorationSource,
  EditorView,
  NodeViewConstructor
} from "prosemirror-view";

export type ReactNodeViewProps = LexionNodeViewProps;
export type ReactNodeViewRendererOptions = LexionNodeViewOptions;

/**
 * Portals of the node views mounted inside one `LexionEditorView`. Rendering through it keeps
 * node view components inside the app's React tree, so they see its context providers.
 */
export class NodeViewPortalRegistry {
  private portals: readonly ReactPortal[] = [];
  private readonly listeners = new Set<() => void>();

  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public readonly getSnapshot = (): readonly ReactPortal[] => this.portals;

  public set(portal: ReactPortal): void {
    const index = this.portals.findIndex((existing) => existing.key === portal.key);
    this.portals =
      index >= 0
        ? this.portals.map((existing, position) => (position === index ? portal : existing))
        : [...this.portals, portal];
    this.notify();
  }

  public remove(key: string): void {
    this.portals = this.portals.filter((portal) => portal.key !== key);
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) {
      listener();
    }
  }
}

/** Registry of the `LexionEditorView` whose mount element holds the view. */
const registriesByMount = new WeakMap<Element, NodeViewPortalRegistry>();

/** @internal Used by `LexionEditorView`. */
export const registerNodeViewHost = (mount: Element, registry: NodeViewPortalRegistry): void => {
  registriesByMount.set(mount, registry);
};

/** @internal Used by `LexionEditorView`. */
export const NodeViewPortals = ({ registry }: { readonly registry: NodeViewPortalRegistry }) => {
  const portals = useSyncExternalStore(
    registry.subscribe,
    registry.getSnapshot,
    registry.getSnapshot
  );
  return <>{portals}</>;
};

interface NodeViewContextValue {
  readonly contentDOM: HTMLElement | null;
}

const NodeViewContext = createContext<NodeViewContextValue>({ contentDOM: null });

type ElementProps = HTMLAttributes<HTMLElement> & { readonly as?: string };

/** Optional outer element for a node view component. */
export const NodeViewWrapper = ({ as = "div", style, ...props }: ElementProps): ReactElement =>
  createElement(as, {
    ...props,
    "data-node-view-wrapper": "",
    style: { whiteSpace: "normal", ...style }
  });

/** Where ProseMirror renders the node's content (its editable children). */
export const NodeViewContent = ({ as = "div", style, ...props }: ElementProps): ReactElement => {
  const { contentDOM } = useContext(NodeViewContext);
  const attach = useCallback(
    (element: HTMLElement | null) => {
      if (element && contentDOM && contentDOM.parentElement !== element) {
        element.appendChild(contentDOM);
      }
    },
    [contentDOM]
  );
  return createElement(as, {
    ...props,
    ref: attach,
    "data-node-view-content-react": "",
    style: { whiteSpace: "pre-wrap", ...style }
  });
};

let nextNodeViewId = 0;

class ReactNodeView extends LexionFrameworkNodeView {
  private readonly key = `lexion-node-view-${(nextNodeViewId += 1)}`;
  private registry: NodeViewPortalRegistry | undefined;
  private root: Root | undefined;

  public constructor(
    private readonly component: ComponentType<ReactNodeViewProps>,
    editor: PluginLifecycleContext["editor"],
    node: DocNode,
    view: EditorView,
    getPos: () => number | undefined,
    decorations: readonly Decoration[],
    innerDecorations: DecorationSource,
    options: ReactNodeViewRendererOptions
  ) {
    super(editor, node, view, getPos, decorations, innerDecorations, options);
  }

  public mount(): void {
    const mountElement = this.view.dom.parentElement;
    this.registry = mountElement ? registriesByMount.get(mountElement) : undefined;
    if (!this.registry) {
      // Not inside a `LexionEditorView` (e.g. the web adapter): render into an own root.
      this.root = createRoot(this.dom);
    }
    this.rerender();
  }

  protected rerender(): void {
    const element = (
      <NodeViewContext.Provider value={{ contentDOM: this.contentDOM }}>
        {createElement(this.component, this.props)}
      </NodeViewContext.Provider>
    );
    if (this.registry) {
      this.registry.set(createPortal(element, this.dom, this.key));
    } else {
      this.root?.render(element);
    }
  }

  protected unmount(): void {
    if (this.registry) {
      this.registry.remove(this.key);
      return;
    }
    const root = this.root;
    this.root = undefined;
    // Unmounting a root synchronously while React renders (e.g. from an effect) warns.
    setTimeout(() => root?.unmount(), 0);
  }
}

/**
 * Renders a node with a React component. Use it as a node extension's `addNodeView`:
 *
 * ```tsx
 * const Counter = Node.create({
 *   name: "counter",
 *   spec: () => ({ group: "block", atom: true, attrs: { count: { default: 0 } } }),
 *   addNodeView: ReactNodeViewRenderer(({ node, updateAttributes }) => (
 *     <NodeViewWrapper>
 *       <button onClick={() => updateAttributes({ count: node.attrs.count + 1 })}>
 *         {node.attrs.count}
 *       </button>
 *     </NodeViewWrapper>
 *   ))
 * });
 * ```
 *
 * Inside a `LexionEditorView` the component renders through a portal, so it sees the app's
 * React context. Elsewhere it gets its own React root. Use `NodeViewContent` to place the
 * node's editable content.
 */
export const ReactNodeViewRenderer =
  (component: ComponentType<ReactNodeViewProps>, options: ReactNodeViewRendererOptions = {}) =>
  ({ editor }: PluginLifecycleContext): NodeViewConstructor =>
  (node, view, getPos, decorations, innerDecorations) => {
    const nodeView = new ReactNodeView(
      component,
      editor,
      node,
      view,
      getPos,
      decorations,
      innerDecorations,
      options
    );
    nodeView.mount();
    return nodeView;
  };
