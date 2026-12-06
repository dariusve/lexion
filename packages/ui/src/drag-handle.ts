import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";
import type { Node as DocNode } from "prosemirror-model";
import { NodeSelection, Plugin, PluginKey } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

type HookEditor = PluginLifecycleContext["editor"];

export interface DragHandleTarget {
  readonly editor: HookEditor;
  /** The top-level block under the pointer, or `null` when the handle is hidden. */
  readonly node: DocNode | null;
  /** Its position (before the node). */
  readonly pos: number | null;
}

export interface DragHandleOptions {
  /**
   * The handle element. Default: a `div.lexion-drag-handle` with a `ri-draggable` icon.
   * Moved to `document.body` if detached.
   */
  readonly element: HTMLElement | null;
  /** Gap in pixels between the handle and the block. Default `8`. */
  readonly offset: number;
  /** Called when the hovered block changes (e.g. to update a block menu). */
  readonly onNodeChange: ((target: DragHandleTarget) => void) | null;
}

export const lexionDragHandleClassName = "lexion-drag-handle";

/** Default styles for the built-in handle element. */
export const lexionDragHandleStyles = `
.${lexionDragHandleClassName} {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.5rem;
  border-radius: 4px;
  color: var(--lexion-drag-handle-color, #9ca3af);
  cursor: grab;
  user-select: none;
}

/* The handle hides itself with the \`hidden\` attribute; \`display: flex\` above would override it. */
.${lexionDragHandleClassName}[hidden] {
  display: none;
}

.${lexionDragHandleClassName}:hover {
  background: var(--lexion-drag-handle-hover-background, #f3f4f6);
}

.${lexionDragHandleClassName}:active {
  cursor: grabbing;
}
`;

const createDefaultHandle = (documentNode: Document): HTMLElement => {
  const element = documentNode.createElement("div");
  element.className = lexionDragHandleClassName;
  const icon = documentNode.createElement("i");
  icon.className = "ri-draggable";
  icon.setAttribute("aria-hidden", "true");
  element.appendChild(icon);
  return element;
};

const asElement = (node: globalThis.Node | null): HTMLElement | null =>
  node?.nodeType === 1 ? (node as HTMLElement) : null;

/** The top-level block at viewport coordinates, if any. */
export const blockAtCoords = (
  view: EditorView,
  coords: { readonly left: number; readonly top: number }
): { readonly node: DocNode; readonly pos: number } | null => {
  const hit = view.posAtCoords(coords);
  if (!hit) {
    return null;
  }
  const { doc } = view.state;
  // `inside` is the position before the innermost node at the point (-1 when at the top).
  const $pos = doc.resolve(hit.inside >= 0 ? hit.inside : hit.pos);
  const pos =
    $pos.depth >= 1 ? $pos.before(1) : hit.inside >= 0 ? hit.inside : $pos.nodeAfter ? hit.pos : -1;
  const node = pos >= 0 ? doc.nodeAt(pos) : null;
  return node ? { node, pos } : null;
};

/**
 * A handle next to the top-level block under the pointer. Dragging it moves the block (hold
 * the platform's copy modifier to copy it). Not part of `StarterKit`; works with any schema.
 *
 * ```ts
 * new LexionEditor({ extensions: [StarterKit, DragHandle] });
 * injectLexionDragHandleStyles(); // styles for the default handle
 * ```
 */
export const DragHandle = Extension.create<DragHandleOptions>({
  name: "dragHandle",
  addOptions: () => ({ element: null, offset: 8, onNodeChange: null }),
  addEditorPlugins: ({ editor, options }) => [
    new Plugin({
      key: new PluginKey("lexion-drag-handle"),
      view: (view) => {
        const documentNode = view.dom.ownerDocument;
        const element = options.element ?? createDefaultHandle(documentNode);
        const attachedByUs = !element.isConnected;
        if (attachedByUs) {
          documentNode.body.appendChild(element);
        }
        element.draggable = true;
        element.dataset["dragHandle"] = "";
        if (!element.hasAttribute("aria-label")) {
          element.setAttribute("aria-label", "Drag to move");
        }
        element.style.position = "fixed";
        element.style.zIndex = element.style.zIndex || "1000";
        element.hidden = true;

        let current: { node: DocNode; pos: number } | null = null;

        const setCurrent = (next: { node: DocNode; pos: number } | null): void => {
          if (current?.pos === next?.pos && current?.node === next?.node) {
            return;
          }
          current = next;
          options.onNodeChange?.({ editor, node: next?.node ?? null, pos: next?.pos ?? null });
        };

        const hide = (): void => {
          element.hidden = true;
          setCurrent(null);
        };

        const showAt = (target: { node: DocNode; pos: number }): void => {
          const dom = asElement(view.nodeDOM(target.pos));
          if (!dom) {
            hide();
            return;
          }
          setCurrent(target);
          element.hidden = false;
          const rect = dom.getBoundingClientRect();
          const left = rect.left - element.offsetWidth - options.offset;
          element.style.top = `${Math.round(rect.top)}px`;
          element.style.left = `${Math.round(Math.max(0, left))}px`;
        };

        const onMouseMove = (event: MouseEvent): void => {
          if (!view.editable) {
            hide();
            return;
          }
          // Look at the block's content area even when the pointer is in the left margin.
          const box = view.dom.getBoundingClientRect();
          const left = Math.max(event.clientX, box.left + 1);
          const target = blockAtCoords(view, { left, top: event.clientY });
          if (target) {
            showAt(target);
          } else {
            hide();
          }
        };

        const onMouseLeave = (event: MouseEvent): void => {
          const next = event.relatedTarget as globalThis.Node | null;
          if (!next || !element.contains(next)) {
            hide();
          }
        };

        const onHandleLeave = (event: MouseEvent): void => {
          const next = event.relatedTarget as globalThis.Node | null;
          if (!next || !view.dom.contains(next)) {
            hide();
          }
        };

        const onDragStart = (event: DragEvent): void => {
          if (!current || !view.editable) {
            event.preventDefault();
            return;
          }
          const selection = NodeSelection.create(view.state.doc, current.pos);
          view.dispatch(view.state.tr.setSelection(selection));
          const slice = selection.content();
          if (event.dataTransfer) {
            const { dom, text } = view.serializeForClipboard(slice);
            event.dataTransfer.clearData();
            event.dataTransfer.setData("text/html", dom.innerHTML);
            event.dataTransfer.setData("text/plain", text);
            event.dataTransfer.effectAllowed = "copyMove";
            const nodeDOM = asElement(view.nodeDOM(current.pos));
            if (nodeDOM) {
              event.dataTransfer.setDragImage(nodeDOM, 0, 0);
            }
          }
          // ProseMirror's drop handler moves the selected node when this is set.
          view.dragging = { slice, move: true };
        };

        const onDragEnd = (): void => {
          const dragging = view.dragging;
          // Same delay as ProseMirror: the drop handler may still need `dragging`.
          documentNode.defaultView?.setTimeout(() => {
            if (view.dragging === dragging) {
              view.dragging = null;
            }
          }, 50);
          hide();
        };

        view.dom.addEventListener("mousemove", onMouseMove);
        view.dom.addEventListener("mouseleave", onMouseLeave);
        element.addEventListener("mouseleave", onHandleLeave);
        element.addEventListener("dragstart", onDragStart);
        element.addEventListener("dragend", onDragEnd);

        return {
          update: (updated, previousState) => {
            // Typing moves blocks around; show the handle again on the next mouse move.
            if (!previousState.doc.eq(updated.state.doc) || !updated.editable) {
              hide();
            }
          },
          destroy: () => {
            view.dom.removeEventListener("mousemove", onMouseMove);
            view.dom.removeEventListener("mouseleave", onMouseLeave);
            element.removeEventListener("mouseleave", onHandleLeave);
            element.removeEventListener("dragstart", onDragStart);
            element.removeEventListener("dragend", onDragEnd);
            element.hidden = true;
            if (attachedByUs) {
              element.remove();
            }
          }
        };
      }
    })
  ]
});

/** Injects `lexionDragHandleStyles` once per document. */
export const injectLexionDragHandleStyles = (
  documentNode: Document = document
): HTMLStyleElement => {
  const id = "lexion-drag-handle-styles";
  const existing = documentNode.getElementById(id);
  if (existing?.tagName.toLowerCase() === "style") {
    return existing as HTMLStyleElement;
  }
  const style = documentNode.createElement("style");
  style.id = id;
  style.textContent = lexionDragHandleStyles;
  documentNode.head.appendChild(style);
  return style;
};
