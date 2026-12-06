import { NodeSelection, Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { Extension } from "@lexion-rte/core";

export interface BlurredSelectionOptions {
  /**
   * Class of the decoration over the selected text, and of the selected table cells, while
   * the editor does not have focus. Default `"lexion-blurred-selection"`; `@lexion-rte/web`
   * styles it (`--lexion-blurred-selection-color`).
   */
  readonly className: string;
}

const blurredSelectionKey = new PluginKey<boolean>("lexion-blurred-selection");

/** A table cell selection (`CellSelection`), recognized without importing the table package. */
interface CellsLike {
  forEachCell(callback: (node: { nodeSize: number }, pos: number) => void): void;
}

const isCellSelection = (selection: unknown): selection is CellsLike =>
  typeof (selection as Partial<CellsLike>).forEachCell === "function";

const blurredDecorations = (state: EditorState, className: string): DecorationSet | null => {
  const { selection } = state;
  if (selection.empty) {
    return null;
  }
  if (isCellSelection(selection)) {
    const cells: Decoration[] = [];
    selection.forEachCell((cell, pos) => {
      cells.push(Decoration.node(pos, pos + cell.nodeSize, { class: className }));
    });
    return DecorationSet.create(state.doc, cells);
  }
  // A selected node (an image, a rule) keeps ProseMirror's own `ProseMirror-selectednode`.
  if (selection instanceof NodeSelection) {
    return null;
  }
  return DecorationSet.create(state.doc, [
    Decoration.inline(selection.from, selection.to, { class: className })
  ]);
};

/**
 * Keeps the selection visible while the editor does not have focus: when a toolbar
 * popover, a form field or another part of the page takes focus, the selected text (or the
 * selected table cells) stays highlighted, so it is clear what the next command applies to.
 * The selection itself never changes. Not part of `StarterKit`.
 */
export const BlurredSelection = Extension.create<BlurredSelectionOptions>({
  name: "blurredSelection",
  addOptions: () => ({ className: "lexion-blurred-selection" }),
  addEditorPlugins: ({ options }) => [
    new Plugin<boolean>({
      key: blurredSelectionKey,
      // Whether the view has focus. Starts focused, so nothing shows before the first blur.
      state: {
        init: () => true,
        apply: (tr, focused) => (tr.getMeta(blurredSelectionKey) as boolean | undefined) ?? focused
      },
      props: {
        decorations: (state) =>
          blurredSelectionKey.getState(state) === false
            ? blurredDecorations(state, options.className)
            : null,
        handleDOMEvents: {
          focus: (view) => {
            if (blurredSelectionKey.getState(view.state) === false) {
              view.dispatch(
                view.state.tr.setMeta(blurredSelectionKey, true).setMeta("addToHistory", false)
              );
            }
            return false;
          },
          blur: (view) => {
            view.dispatch(
              view.state.tr.setMeta(blurredSelectionKey, false).setMeta("addToHistory", false)
            );
            return false;
          }
        }
      }
    })
  ]
});
