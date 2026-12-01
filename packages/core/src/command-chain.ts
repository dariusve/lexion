import { Selection, type EditorState, type Transaction } from "prosemirror-state";

/** Reads a transaction's metadata. It is a private field of `Transaction` with no accessor to list it. */
const getMetaEntries = (transaction: Transaction): Array<[string, unknown]> =>
  Object.entries((transaction as unknown as { meta?: Record<string, unknown> }).meta ?? {});

/**
 * One command transaction of a chain, plus the transactions plugins appended to it
 * (`appendTransaction`). Appended transactions contribute steps but not metadata, so their
 * `addToHistory: false` cannot make the whole chain skip the undo history.
 */
export interface ChainStep {
  readonly transaction: Transaction;
  readonly appended: readonly Transaction[];
}

/**
 * Folds the transactions of a command chain into one transaction on `startState`, so the
 * chain is a single update and a single undo event. `endState` is the state after the last
 * step; its selection and stored marks become the result's when a step changed them.
 */
export const combineTransactions = (
  startState: EditorState,
  steps: readonly ChainStep[],
  endState: EditorState
): Transaction => {
  const combined = startState.tr;
  let selectionSet = false;
  let storedMarksSet = false;
  let scrolledIntoView = false;

  for (const { transaction, appended } of steps) {
    for (const part of [transaction, ...appended]) {
      for (const step of part.steps) {
        combined.step(step);
      }
      selectionSet ||= part.selectionSet;
      storedMarksSet ||= part.storedMarksSet;
      scrolledIntoView ||= part.scrolledIntoView;
    }
    for (const [key, value] of getMetaEntries(transaction)) {
      combined.setMeta(key, value);
    }
  }

  if (selectionSet) {
    combined.setSelection(Selection.fromJSON(combined.doc, endState.selection.toJSON()));
  }
  if (storedMarksSet) {
    combined.setStoredMarks(endState.storedMarks);
  }
  if (scrolledIntoView) {
    combined.scrollIntoView();
  }
  return combined;
};
