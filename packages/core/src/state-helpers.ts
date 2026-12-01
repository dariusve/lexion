import type {
  Attrs,
  Mark as DocMark,
  MarkType,
  Node as DocNode,
  NodeType,
  ResolvedPos
} from "prosemirror-model";
import { NodeSelection, type EditorState } from "prosemirror-state";

const matchesAttributes = (
  values: Readonly<Record<string, unknown>>,
  attributes: Attrs | undefined
): boolean => {
  if (!attributes) {
    return true;
  }
  return Object.entries(attributes).every(([name, value]) => values[name] === value);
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

/** Marks of `markType` that apply to the selection: at the cursor, or on selected text. */
const findMarks = (state: EditorState, markType: MarkType): DocMark[] => {
  const { empty, $from } = state.selection;
  if (empty) {
    return (state.storedMarks ?? $from.marks()).filter((mark) => mark.type === markType);
  }

  const marks: DocMark[] = [];
  for (const range of state.selection.ranges) {
    state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node) => {
      if (node.isInline) {
        marks.push(...node.marks.filter((mark) => mark.type === markType));
      }
      return true;
    });
  }
  return marks;
};

/**
 * Whether `markType` (optionally with `attributes`) is active: in the stored marks or the
 * marks at the cursor for an empty selection, or anywhere in a non-empty selection (the same
 * rule `toggleMark` uses to remove).
 */
export const isMarkActive = (state: EditorState, markType: MarkType, attributes?: Attrs): boolean =>
  findMarks(state, markType).some((mark) => matchesAttributes(mark.attrs, attributes));

/**
 * Whether the selection is in a block of `nodeType` (optionally with `attributes`, e.g.
 * `{ level: 2 }` for headings).
 * - A node selection of that type counts.
 * - Textblock types (paragraph, heading, code block): every selected textblock must match.
 * - Other types (blockquote, lists): the block around the cursor must be inside one.
 */
export const isBlockActive = (
  state: EditorState,
  nodeType: NodeType,
  attributes?: Attrs
): boolean => {
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type === nodeType) {
    return matchesAttributes(selection.node.attrs, attributes);
  }

  if (nodeType.isTextblock) {
    const textblocks = getSelectedTextblocks(state);
    return (
      textblocks.length > 0 &&
      textblocks.every(
        (node) => node.type === nodeType && matchesAttributes(node.attrs, attributes)
      )
    );
  }

  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type === nodeType && matchesAttributes(node.attrs, attributes)) {
      return true;
    }
  }
  return false;
};

/**
 * Whether the node or mark type called `name` (optionally with `attributes`) is active in
 * the selection. See `isMarkActive` and `isBlockActive`. `false` for unknown names.
 */
export const isActive = (state: EditorState, name: string, attributes?: Attrs): boolean => {
  const markType = state.schema.marks[name];
  if (markType) {
    return isMarkActive(state, markType, attributes);
  }
  const nodeType = state.schema.nodes[name];
  return nodeType ? isBlockActive(state, nodeType, attributes) : false;
};

/**
 * Attributes of the node or mark type called `name` at the selection, or `{}` when it is not
 * there:
 * - mark: the first matching mark at the cursor or in the selection
 * - node: the selected node, else the closest ancestor of the selection start, else the
 *   first selected textblock of that type
 */
export const getAttributes = (state: EditorState, name: string): Record<string, unknown> => {
  const markType = state.schema.marks[name];
  if (markType) {
    return { ...(findMarks(state, markType)[0]?.attrs ?? {}) };
  }

  const nodeType = state.schema.nodes[name];
  if (!nodeType) {
    return {};
  }
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type === nodeType) {
    return { ...selection.node.attrs };
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth >= 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type === nodeType) {
      return { ...node.attrs };
    }
  }
  const textblock = getSelectedTextblocks(state).find((node) => node.type === nodeType);
  return { ...(textblock?.attrs ?? {}) };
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
