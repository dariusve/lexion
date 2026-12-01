import type { Node as DocNode, NodeType } from "prosemirror-model";
import { LEXION_INIT_META } from "@lexion-rte/core";
import { Plugin, PluginKey, type EditorState, type Transaction } from "prosemirror-state";

const trailingNodePluginKey = new PluginKey("starter-kit-trailing-node");

const needsTrailingParagraph = (document: DocNode, paragraph: NodeType): boolean => {
  const lastChild = document.lastChild;
  return !lastChild || lastChild.type !== paragraph;
};

export const createTrailingParagraphTransaction = (state: EditorState): Transaction | null => {
  const paragraph = state.schema.nodes["paragraph"];
  if (!paragraph || !needsTrailingParagraph(state.doc, paragraph)) {
    return null;
  }

  // Normalization, not a user edit: undo must never land on (or remove) it.
  return state.tr.insert(state.doc.content.size, paragraph.create()).setMeta("addToHistory", false);
};

/**
 * Keeps a paragraph at the end of the document. Applied after every document change and
 * after core's init transaction (`LEXION_INIT_META`), so it also holds right after
 * construction, `setJSON()` and extension changes.
 */
export const createTrailingNodePlugin = (): Plugin =>
  new Plugin({
    key: trailingNodePluginKey,
    appendTransaction: (transactions, _oldState, newState) => {
      const shouldCheck = transactions.some(
        (transaction) =>
          transaction.docChanged || transaction.getMeta(LEXION_INIT_META) !== undefined
      );
      if (!shouldCheck) {
        return null;
      }

      return createTrailingParagraphTransaction(newState);
    }
  });
