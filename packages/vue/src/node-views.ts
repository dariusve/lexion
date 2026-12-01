import {
  defineComponent,
  h,
  inject,
  provide,
  render,
  type AppContext,
  type Component,
  type InjectionKey,
  type PropType
} from "vue";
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

export type VueNodeViewProps = LexionNodeViewProps;
export type VueNodeViewRendererOptions = LexionNodeViewOptions;

/** App context of the `LexionEditorView` whose mount element holds the view. */
const appContextsByMount = new WeakMap<Element, AppContext>();

/** @internal Used by `LexionEditorView`. */
export const registerNodeViewAppContext = (mount: Element, appContext: AppContext): void => {
  appContextsByMount.set(mount, appContext);
};

const contentDOMKey: InjectionKey<HTMLElement | null> = Symbol("lexion-node-view-content");

const asProp = { type: String, default: "div" };

/** Optional outer element for a node view component. */
export const NodeViewWrapper = defineComponent({
  name: "NodeViewWrapper",
  props: { as: asProp },
  setup(props, { slots }) {
    return () =>
      h(
        props.as,
        { "data-node-view-wrapper": "", style: { whiteSpace: "normal" } },
        slots["default"]?.()
      );
  }
});

/** Where ProseMirror renders the node's content (its editable children). */
export const NodeViewContent = defineComponent({
  name: "NodeViewContent",
  props: { as: asProp },
  setup(props) {
    const contentDOM = inject(contentDOMKey, null);
    const attach = (element: unknown): void => {
      if (element instanceof HTMLElement && contentDOM && contentDOM.parentElement !== element) {
        element.appendChild(contentDOM);
      }
    };
    return () =>
      h(props.as, {
        ref: attach,
        "data-node-view-content-vue": "",
        style: { whiteSpace: "pre-wrap" }
      });
  }
});

/** Provides the content element to `NodeViewContent` and renders the user component. */
const NodeViewRoot = defineComponent({
  name: "LexionNodeViewRoot",
  props: {
    component: { type: [Object, Function] as PropType<Component>, required: true },
    contentDOM: { type: Object as PropType<HTMLElement | null>, default: null },
    nodeViewProps: { type: Object as PropType<VueNodeViewProps>, required: true }
  },
  setup(props) {
    // The content element never changes for a node view, so providing it once is enough.
    provide(contentDOMKey, props.contentDOM);
    return () => h(props.component, { ...props.nodeViewProps });
  }
});

class VueNodeView extends LexionFrameworkNodeView {
  private appContext: AppContext | undefined;

  public constructor(
    private readonly component: Component,
    editor: PluginLifecycleContext["editor"],
    node: DocNode,
    view: EditorView,
    getPos: () => number | undefined,
    decorations: readonly Decoration[],
    innerDecorations: DecorationSource,
    options: VueNodeViewRendererOptions
  ) {
    super(editor, node, view, getPos, decorations, innerDecorations, options);
  }

  public mount(): void {
    const mountElement = this.view.dom.parentElement;
    this.appContext = mountElement ? appContextsByMount.get(mountElement) : undefined;
    this.rerender();
  }

  protected rerender(): void {
    const vnode = h(NodeViewRoot, {
      component: this.component,
      contentDOM: this.contentDOM,
      nodeViewProps: this.props
    });
    if (this.appContext) {
      vnode.appContext = this.appContext;
    }
    render(vnode, this.dom);
  }

  protected unmount(): void {
    render(null, this.dom);
  }
}

/**
 * Renders a node with a Vue component. Use it as a node extension's `addNodeView`:
 *
 * ```ts
 * const Counter = Node.create({
 *   name: "counter",
 *   spec: () => ({ group: "block", atom: true, attrs: { count: { default: 0 } } }),
 *   addNodeView: VueNodeViewRenderer(CounterComponent)
 * });
 * ```
 *
 * The component receives `VueNodeViewProps` as props (`node`, `selected`,
 * `updateAttributes`, `deleteNode`, `editor`…). Inside a `LexionEditorView` it renders with
 * the app's context (global components, `provide` from the app). Use `NodeViewContent` to
 * place the node's editable content.
 */
export const VueNodeViewRenderer =
  (component: Component, options: VueNodeViewRendererOptions = {}) =>
  ({ editor }: PluginLifecycleContext): NodeViewConstructor =>
  (node, view, getPos, decorations, innerDecorations) => {
    const nodeView = new VueNodeView(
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
