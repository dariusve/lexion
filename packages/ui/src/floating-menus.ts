import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

type HookEditor = PluginLifecycleContext["editor"];

export interface MenuShouldShowProps {
  readonly editor: HookEditor;
  readonly view: EditorView;
  readonly state: EditorState;
  readonly from: number;
  readonly to: number;
}

interface MenuOptions {
  /** The menu element (for example a `LexionToolbar` element). Moved to `document.body` if detached. */
  readonly element: HTMLElement | null;
  /** Whether to show the menu for the current state. */
  readonly shouldShow: ((props: MenuShouldShowProps) => boolean) | null;
  /** Distance from the text in pixels. Default `8`. */
  readonly offset: number;
}

export interface BubbleMenuOptions extends MenuOptions {
  /** Above (default) or below the selection; it flips when there is no room. */
  readonly placement: "top" | "bottom";
}

export interface FloatingMenuOptions extends MenuOptions {
  /** Right of the cursor (default) or left of the line. */
  readonly placement: "right" | "left";
}

interface Rect {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Viewport rectangle around the document range `from`–`to`. */
export const getRangeRect = (view: EditorView, from: number, to: number): Rect => {
  const start = view.coordsAtPos(from);
  const end = view.coordsAtPos(to, -1);
  return {
    top: Math.min(start.top, end.top),
    bottom: Math.max(start.bottom, end.bottom),
    left: Math.min(start.left, end.left),
    right: Math.max(start.right, end.right)
  };
};

const isTextSelectionVisible = ({ view, state, from, to }: MenuShouldShowProps): boolean => {
  if (!view.editable || state.selection.empty || state.selection instanceof NodeSelection) {
    return false;
  }
  // Ignore selections without text (e.g. across empty paragraphs).
  return state.doc.textBetween(from, to).length > 0;
};

/** Default `BubbleMenu.shouldShow`: a non-empty text selection in an editable view. */
export const defaultBubbleMenuShouldShow = (props: MenuShouldShowProps): boolean =>
  props.view.hasFocus() && isTextSelectionVisible(props);

/** Default `FloatingMenu.shouldShow`: the cursor in an empty top-level textblock (not code). */
export const defaultFloatingMenuShouldShow = ({ view, state }: MenuShouldShowProps): boolean => {
  const { selection } = state;
  const { $anchor } = selection;
  return (
    view.editable &&
    view.hasFocus() &&
    selection.empty &&
    $anchor.depth === 1 &&
    $anchor.parent.isTextblock &&
    !$anchor.parent.type.spec.code &&
    $anchor.parent.content.size === 0
  );
};

type Placement = BubbleMenuOptions["placement"] | FloatingMenuOptions["placement"];

/**
 * Shows `element` next to the selection while `shouldShow` allows it. The element keeps
 * focus-related clicks: pressing a button in it does not hide it through the editor's blur.
 */
const createMenuPlugin = (
  name: string,
  editor: HookEditor,
  options: MenuOptions & { readonly placement: Placement },
  defaultShouldShow: (props: MenuShouldShowProps) => boolean
): Plugin => {
  // Shared between the plugin view (which owns the element) and the focus handlers.
  const shared: { keepOpen: boolean; refresh?: (view: EditorView) => void; hide?: () => void } = {
    keepOpen: false
  };
  return new Plugin({
    key: new PluginKey(`lexion-${name}`),
    view: (initialView) => {
      const element = options.element;
      if (!element) {
        return {};
      }
      const documentNode = initialView.dom.ownerDocument;
      const attachedByUs = !element.isConnected;
      if (attachedByUs) {
        documentNode.body.appendChild(element);
      }
      element.style.position = "fixed";
      element.style.zIndex = element.style.zIndex || "1000";
      element.hidden = true;
      element.dataset["lexionMenu"] = name;

      // A press inside the menu blurs the editor; keep the menu open for it.
      const onMouseDown = (): void => {
        shared.keepOpen = true;
      };
      element.addEventListener("mousedown", onMouseDown, { capture: true });

      const hide = (): void => {
        element.hidden = true;
      };

      const update = (view: EditorView): void => {
        const { state } = view;
        const { from, to } = state.selection;
        const props = { editor, view, state, from, to };
        if (!(options.shouldShow ?? defaultShouldShow)(props)) {
          hide();
          return;
        }

        element.hidden = false;
        const rect = getRangeRect(view, from, to);
        const width = element.offsetWidth;
        const height = element.offsetHeight;
        const viewportHeight = documentNode.defaultView?.innerHeight ?? Number.POSITIVE_INFINITY;
        let top: number;
        let left: number;

        if (options.placement === "top" || options.placement === "bottom") {
          const above = rect.top - height - options.offset;
          const below = rect.bottom + options.offset;
          const fitsAbove = above >= 0;
          const fitsBelow = below + height <= viewportHeight;
          top =
            options.placement === "top"
              ? fitsAbove || !fitsBelow
                ? above
                : below
              : fitsBelow || !fitsAbove
                ? below
                : above;
          left = (rect.left + rect.right) / 2 - width / 2;
        } else {
          top = rect.top;
          left =
            options.placement === "right"
              ? rect.right + options.offset
              : rect.left - width - options.offset;
        }

        element.style.top = `${Math.round(Math.max(0, top))}px`;
        element.style.left = `${Math.round(Math.max(0, left))}px`;
      };

      shared.refresh = update;
      shared.hide = hide;
      update(initialView);

      return {
        update: (view, previousState) => {
          if (
            previousState &&
            previousState.doc.eq(view.state.doc) &&
            previousState.selection.eq(view.state.selection)
          ) {
            return;
          }
          update(view);
        },
        destroy: () => {
          element.removeEventListener("mousedown", onMouseDown, { capture: true });
          hide();
          delete shared.refresh;
          delete shared.hide;
          if (attachedByUs) {
            element.remove();
          }
        }
      };
    },
    props: {
      handleDOMEvents: {
        focus: (view) => {
          // Re-evaluate on focus: the default `shouldShow` requires it.
          shared.keepOpen = false;
          shared.refresh?.(view);
          return false;
        },
        blur: (_view, event) => {
          const next = (event as FocusEvent).relatedTarget as globalThis.Node | null;
          const movedIntoMenu = Boolean(next && options.element?.contains(next));
          if (shared.keepOpen || movedIntoMenu) {
            shared.keepOpen = false;
            return false;
          }
          shared.hide?.();
          return false;
        }
      }
    }
  });
};

/**
 * A menu over selected text (bold, italic, link…), Tiptap's BubbleMenu. Put any element in
 * it, for example a `LexionToolbar`:
 *
 * ```ts
 * const toolbar = createLexionToolbar({ editor, items: createStarterKitToolbarItems() });
 * editor.use(BubbleMenu.configure({ element: toolbar.element }));
 * ```
 *
 * Without the editor's `schema`, it can be added and removed after construction
 * (`editor.use()` / `editor.removeExtension("bubbleMenu")`), which suits framework components.
 * For several bubble menus, give each a name: `BubbleMenu.extend({ name: "linkMenu" })`.
 */
export const BubbleMenu = Extension.create<BubbleMenuOptions>({
  name: "bubbleMenu",
  addOptions: () => ({ element: null, shouldShow: null, offset: 8, placement: "top" }),
  addEditorPlugins: ({ editor, name, options }) => [
    createMenuPlugin(name, editor, options, defaultBubbleMenuShouldShow)
  ]
});

/**
 * A menu next to an empty line (insert a heading, a list, an image…), Tiptap's FloatingMenu.
 * Works like `BubbleMenu`.
 */
export const FloatingMenu = Extension.create<FloatingMenuOptions>({
  name: "floatingMenu",
  addOptions: () => ({ element: null, shouldShow: null, offset: 8, placement: "right" }),
  addEditorPlugins: ({ editor, name, options }) => [
    createMenuPlugin(name, editor, options, defaultFloatingMenuShouldShow)
  ]
});
