import type { Attrs, MarkType, Node as DocNode, NodeType, ResolvedPos } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";

const matchesAttributes = (node: DocNode, attributes: Attrs | undefined): boolean => {
  if (!attributes) {
    return true;
  }
  return Object.entries(attributes).every(([name, value]) => node.attrs[name] === value);
};

/** Every textblock touched by the selection (at least the one holding the cursor). */
export const getSelectedTextblocks = (state: EditorState): DocNode[] => {
  const textblocks: DocNode[] = [];
  for (const range of state.selection.ranges) {
    state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node) => {
      if (node.isTextblock) {
        textblocks.push(node);
        return false;
      }
      return true;
    });
  }
  if (textblocks.length === 0 && state.selection.$from.parent.isTextblock) {
    textblocks.push(state.selection.$from.parent);
  }
  return textblocks;
};

/**
 * Whether `markType` is active: in the stored marks or the marks at the cursor for an empty
 * selection, or anywhere in a non-empty selection (the same rule `toggleMark` uses to remove).
 */
export const isMarkActive = (state: EditorState, markType: MarkType): boolean => {
  const { empty, from, to, $from } = state.selection;
  if (empty) {
    return markType.isInSet(state.storedMarks ?? $from.marks()) !== undefined;
  }
  return state.doc.rangeHasMark(from, to, markType);
};

/**
 * Whether the selection is in a block of `nodeType` (optionally with `attributes`, e.g.
 * `{ level: 2 }` for headings).
 * - Textblock types (paragraph, heading, code block): every selected textblock must match.
 * - Wrapper types (blockquote, lists): the block around the cursor must be inside one.
 */
export const isBlockActive = (
  state: EditorState,
  nodeType: NodeType,
  attributes?: Attrs
): boolean => {
  if (nodeType.isTextblock) {
    const textblocks = getSelectedTextblocks(state);
    return (
      textblocks.length > 0 &&
      textblocks.every((node) => node.type === nodeType && matchesAttributes(node, attributes))
    );
  }

  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type === nodeType && matchesAttributes(node, attributes)) {
      return true;
    }
  }
  return false;
};

/**
 * The full range of the `markType` mark touching `$pos` (the text right after it, or right
 * before it at the end of a mark), or `null` when there is none. Adjacent text with an
 * identical mark (same attributes) counts as one range.
 */
export const findMarkRange = (
  $pos: ResolvedPos,
  markType: MarkType
): { readonly from: number; readonly to: number } | null => {
  const parent = $pos.parent;
  const after = parent.childAfter($pos.parentOffset);
  const before = parent.childBefore($pos.parentOffset);
  const candidates = [after, before];

  for (const candidate of candidates) {
    const mark = candidate.node ? markType.isInSet(candidate.node.marks) : undefined;
    if (!candidate.node || !mark) {
      continue;
    }

    const start = $pos.start();
    let from = start + candidate.offset;
    let to = from + candidate.node.nodeSize;
    for (let index = candidate.index - 1; index >= 0; index -= 1) {
      const sibling = parent.child(index);
      if (!mark.isInSet(sibling.marks)) {
        break;
      }
      from -= sibling.nodeSize;
    }
    for (let index = candidate.index + 1; index < parent.childCount; index += 1) {
      const sibling = parent.child(index);
      if (!mark.isInSet(sibling.marks)) {
        break;
      }
      to += sibling.nodeSize;
    }
    return { from, to };
  }

  return null;
};
