import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { Extension } from "@lexion-rte/core";

export interface FocusOptions {
  /** Class added to the focused node(s). Default `"has-focus"`. */
  readonly className: string;
  /**
   * Which nodes around the selection get the class: `"all"` (every block from the top level
   * down), `"shallowest"` (top-level blocks only) or `"deepest"` (the innermost ones).
   * Default `"all"`.
   */
  readonly mode: "all" | "shallowest" | "deepest";
  /** Only while the editor has focus. Default `true`. */
  readonly onlyWhenFocused: boolean;
}

const focusKey = new PluginKey<boolean>("lexion-focus");

/**
 * Adds a class (`has-focus`) to the nodes holding the selection, e.g. to dim everything
 * else for a "focus mode". Not part of `StarterKit`.
 */
export const Focus = Extension.create<FocusOptions>({
  name: "focus",
  addOptions: () => ({ className: "has-focus", mode: "all", onlyWhenFocused: true }),
  addEditorPlugins: ({ options }) => [
    new Plugin<boolean>({
      key: focusKey,
      // Whether the view has focus, updated by the focus/blur handlers below.
      state: {
        init: () => false,
        apply: (tr, focused) => (tr.getMeta(focusKey) as boolean | undefined) ?? focused
      },
      props: {
        decorations: (state) => {
          if (options.onlyWhenFocused && !focusKey.getState(state)) {
            return null;
          }
          const { from, to, $from } = state.selection;
          if (from === to) {
            // Fast path for collapsed cursor: only ancestors of `$from` hold the selection.
            if ($from.depth === 0) {
              return null;
            }
            const decorations: Decoration[] = [];
            const startDepth = options.mode === "deepest" ? $from.depth : 1;
            const endDepth = options.mode === "shallowest" ? 1 : $from.depth;
            for (let depth = startDepth; depth <= endDepth; depth += 1) {
              decorations.push(
                Decoration.node($from.before(depth), $from.after(depth), {
                  class: options.className
                })
              );
            }
            return DecorationSet.create(state.doc, decorations);
          }
          const nodes: Array<{
            readonly pos: number;
            readonly end: number;
            readonly depth: number;
          }> = [];
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (node.isText) {
              return false;
            }
            nodes.push({ pos, end: pos + node.nodeSize, depth: state.doc.resolve(pos).depth });
            return true;
          });
          if (nodes.length === 0) {
            return null;
          }
          const depths = nodes.map((node) => node.depth);
          const wanted =
            options.mode === "shallowest"
              ? Math.min(...depths)
              : options.mode === "deepest"
                ? Math.max(...depths)
                : null;
          const decorations = nodes
            .filter((node) => wanted === null || node.depth === wanted)
            .map((node) => Decoration.node(node.pos, node.end, { class: options.className }));
          return DecorationSet.create(state.doc, decorations);
        },
        handleDOMEvents: {
          focus: (view) => {
            view.dispatch(view.state.tr.setMeta(focusKey, true).setMeta("addToHistory", false));
            return false;
          },
          blur: (view) => {
            view.dispatch(view.state.tr.setMeta(focusKey, false).setMeta("addToHistory", false));
            return false;
          }
        }
      }
    })
  ]
});
