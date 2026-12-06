/**
 * Document comparison: `diffDocuments(a, b)` lists what changed between two versions of a
 * document, with positions in both, for a "compare versions" view, a change summary or a
 * server-side check. It works on ProseMirror nodes of the same schema
 * (`editor.schema.nodeFromJSON(json)`), without a DOM.
 */
import type { Mark, Node as DocNode } from "prosemirror-model";

/**
 * - `insert` / `delete`: content only in `b` / only in `a`.
 * - `replace`: text or inline content replaced by other content.
 * - `format`: the same text with other marks (bold, links, colors…).
 * - `block`: a block whose type or attributes changed (a paragraph that became a heading,
 *   other alignment, moved into a list), or a changed leaf block such as an image.
 */
export type DocumentChangeType = "insert" | "delete" | "replace" | "format" | "block";

export interface DocumentChange {
  readonly type: DocumentChangeType;
  /** The changed range in `a` (`fromA === toA` for an insertion). */
  readonly fromA: number;
  readonly toA: number;
  /** The changed range in `b` (`fromB === toB` for a deletion). */
  readonly fromB: number;
  readonly toB: number;
  /** Text of the range in `a` (leaf nodes as `￼`, blocks separated by `\n`). */
  readonly textA: string;
  readonly textB: string;
}

export interface DocumentDiff {
  /** Whether the documents are equal (same content, marks and attributes). */
  readonly equal: boolean;
  /** Changes in document order. */
  readonly changes: readonly DocumentChange[];
}

/* ---------- Generic sequence diff (Myers) ---------- */

type Op = { readonly kind: "equal" | "delete" | "insert"; readonly a: number; readonly b: number };

/**
 * Edit script turning `a` into `b`: `equal` (a[a] = b[b]), `delete` (a[a]) and `insert`
 * (b[b]) steps in order. Common prefix and suffix are matched first.
 */
const diffSequences = <T>(
  a: readonly T[],
  b: readonly T[],
  same: (x: T, y: T) => boolean
): Op[] => {
  let start = 0;
  while (start < a.length && start < b.length && same(a[start] as T, b[start] as T)) {
    start += 1;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && same(a[endA - 1] as T, b[endB - 1] as T)) {
    endA -= 1;
    endB -= 1;
  }
  const ops: Op[] = [];
  for (let index = 0; index < start; index += 1) {
    ops.push({ kind: "equal", a: index, b: index });
  }
  const n = endA - start;
  const m = endB - start;
  const max = n + m;
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = n === 0 && m === 0;
  for (let d = 0; d <= max && !found; d += 1) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && (v[offset + k - 1] ?? 0) < (v[offset + k + 1] ?? 0))
          ? (v[offset + k + 1] ?? 0)
          : (v[offset + k - 1] ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && same(a[start + x] as T, b[start + y] as T)) {
        x += 1;
        y += 1;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = true;
        break;
      }
    }
  }
  // Walk back through the trace.
  const middle: Op[] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d -= 1) {
    const vd = trace[d] as Int32Array;
    const k = x - y;
    const previousK =
      k === -d || (k !== d && (vd[offset + k - 1] ?? 0) < (vd[offset + k + 1] ?? 0))
        ? k + 1
        : k - 1;
    const previousX = d === 0 ? 0 : (vd[offset + previousK] ?? 0);
    const previousY = previousX - previousK;
    while (x > previousX && y > previousY) {
      x -= 1;
      y -= 1;
      middle.push({ kind: "equal", a: start + x, b: start + y });
    }
    if (d > 0) {
      if (x === previousX) {
        y -= 1;
        middle.push({ kind: "insert", a: start + x, b: start + y });
      } else {
        x -= 1;
        middle.push({ kind: "delete", a: start + x, b: start + y });
      }
    }
  }
  while (x > 0 && y > 0) {
    x -= 1;
    y -= 1;
    middle.push({ kind: "equal", a: start + x, b: start + y });
  }
  ops.push(...middle.reverse());
  for (let index = 0; index < a.length - endA; index += 1) {
    ops.push({ kind: "equal", a: endA + index, b: endB + index });
  }
  return ops;
};

/* ---------- Blocks ---------- */

interface Block {
  readonly node: DocNode;
  readonly pos: number;
  /** Ancestor types and attributes: a block moved into a list or quote is a `block` change. */
  readonly path: string;
}

const attrsKey = (node: DocNode): string => `${node.type.name}${JSON.stringify(node.attrs)}`;

/** Textblocks and leaf blocks (images, rules) in document order. */
const blocksOf = (doc: DocNode): Block[] => {
  const blocks: Block[] = [];
  const walk = (node: DocNode, pos: number, path: string): void => {
    node.forEach((child, offset) => {
      const childPos = pos + offset;
      if (child.isTextblock || (child.isBlock && child.isLeaf) || child.isAtom) {
        blocks.push({ node: child, pos: childPos, path });
      } else if (child.isBlock) {
        walk(child, childPos + 1, `${path}/${attrsKey(child)}`);
      }
    });
  };
  walk(doc, 0, "");
  return blocks;
};

const sameBlock = (x: Block, y: Block): boolean => x.path === y.path && x.node.eq(y.node);

/* ---------- Inline tokens ---------- */

interface Token {
  /** Text, or `￼` for an inline leaf. */
  readonly text: string;
  readonly marks: readonly Mark[];
  /** Inline leaf node, compared by equality. */
  readonly leaf: DocNode | null;
  readonly from: number;
  readonly to: number;
}

// Words, single CJK characters, whitespace runs, and single other characters.
const tokenPattern =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}\p{M}_]+|\s+|[^]/gu;

const tokensOf = (block: DocNode, blockPos: number): Token[] => {
  const tokens: Token[] = [];
  const start = blockPos + 1;
  block.forEach((child, offset) => {
    const pos = start + offset;
    if (child.isText) {
      for (const match of (child.text ?? "").matchAll(tokenPattern)) {
        const from = pos + (match.index ?? 0);
        tokens.push({
          text: match[0],
          marks: child.marks,
          leaf: null,
          from,
          to: from + match[0].length
        });
      }
    } else {
      tokens.push({
        text: "￼",
        marks: child.marks,
        leaf: child,
        from: pos,
        to: pos + child.nodeSize
      });
    }
  });
  return tokens;
};

const sameMarks = (x: readonly Mark[], y: readonly Mark[]): boolean =>
  x.length === y.length && x.every((mark, index) => mark.eq(y[index] as Mark));

const sameText = (x: Token, y: Token): boolean =>
  x.leaf || y.leaf ? Boolean(x.leaf && y.leaf && x.leaf.eq(y.leaf)) : x.text === y.text;

const sameToken = (x: Token, y: Token): boolean => sameText(x, y) && sameMarks(x.marks, y.marks);

/* ---------- Building changes ---------- */

const textOf = (doc: DocNode, from: number, to: number): string =>
  from >= to ? "" : doc.textBetween(from, to, "\n", "￼");

class ChangeList {
  public readonly changes: DocumentChange[] = [];

  public constructor(
    private readonly a: DocNode,
    private readonly b: DocNode
  ) {}

  public add(
    type: DocumentChangeType,
    fromA: number,
    toA: number,
    fromB: number,
    toB: number
  ): void {
    this.changes.push({
      type,
      fromA,
      toA,
      fromB,
      toB,
      textA: textOf(this.a, fromA, toA),
      textB: textOf(this.b, fromB, toB)
    });
  }
}

/** Changes inside two textblocks with the same position in the structure. */
const diffInline = (list: ChangeList, x: Block, y: Block): void => {
  const tokensA = tokensOf(x.node, x.pos);
  const tokensB = tokensOf(y.node, y.pos);
  const ops = diffSequences(tokensA, tokensB, sameToken);
  // Position where the next insertion goes, in each document.
  let cursorA = x.pos + 1;
  let cursorB = y.pos + 1;
  let index = 0;
  while (index < ops.length) {
    const op = ops[index] as Op;
    if (op.kind === "equal") {
      cursorA = (tokensA[op.a] as Token).to;
      cursorB = (tokensB[op.b] as Token).to;
      index += 1;
      continue;
    }
    const deleted: Token[] = [];
    const inserted: Token[] = [];
    while (index < ops.length && (ops[index] as Op).kind !== "equal") {
      const step = ops[index] as Op;
      if (step.kind === "delete") {
        deleted.push(tokensA[step.a] as Token);
      } else {
        inserted.push(tokensB[step.b] as Token);
      }
      index += 1;
    }
    const fromA = deleted[0]?.from ?? cursorA;
    const toA = deleted[deleted.length - 1]?.to ?? cursorA;
    const fromB = inserted[0]?.from ?? cursorB;
    const toB = inserted[inserted.length - 1]?.to ?? cursorB;
    const formatOnly =
      deleted.length === inserted.length &&
      deleted.every((token, position) => sameText(token, inserted[position] as Token));
    list.add(
      deleted.length === 0
        ? "insert"
        : inserted.length === 0
          ? "delete"
          : formatOnly
            ? "format"
            : "replace",
      fromA,
      toA,
      fromB,
      toB
    );
    cursorA = toA;
    cursorB = toB;
  }
};

/** Two blocks in the same place: a `block` change when they differ as blocks, plus their text. */
const diffPair = (list: ChangeList, x: Block, y: Block): void => {
  const sameShell = x.path === y.path && attrsKey(x.node) === attrsKey(y.node);
  if (x.node.isTextblock && y.node.isTextblock) {
    if (!sameShell) {
      list.add("block", x.pos, x.pos + x.node.nodeSize, y.pos, y.pos + y.node.nodeSize);
    }
    diffInline(list, x, y);
    return;
  }
  if (x.node.type === y.node.type) {
    list.add("block", x.pos, x.pos + x.node.nodeSize, y.pos, y.pos + y.node.nodeSize);
    return;
  }
  list.add("delete", x.pos, x.pos + x.node.nodeSize, y.pos, y.pos);
  list.add(
    "insert",
    x.pos + x.node.nodeSize,
    x.pos + x.node.nodeSize,
    y.pos,
    y.pos + y.node.nodeSize
  );
};

/**
 * What changed from `a` to `b`. Blocks (paragraphs, headings, list items' paragraphs,
 * table cells' paragraphs, images…) are matched first; changed blocks in the same place are
 * compared word by word (CJK character by character), so a typo fix is one small
 * `replace`, not a replaced paragraph. Both documents must use the same schema.
 *
 * ```ts
 * const { equal, changes } = diffDocuments(
 *   editor.schema.nodeFromJSON(savedJson),
 *   editor.state.doc
 * );
 * ```
 */
export const diffDocuments = (a: DocNode, b: DocNode): DocumentDiff => {
  const list = new ChangeList(a, b);
  if (a.eq(b)) {
    return { equal: true, changes: [] };
  }
  const blocksA = blocksOf(a);
  const blocksB = blocksOf(b);
  const ops = diffSequences(blocksA, blocksB, sameBlock);
  // Where an inserted block goes in `a`, and a deleted one was in `b`.
  let cursorA = 0;
  let cursorB = 0;
  let index = 0;
  while (index < ops.length) {
    const op = ops[index] as Op;
    if (op.kind === "equal") {
      const x = blocksA[op.a] as Block;
      const y = blocksB[op.b] as Block;
      cursorA = x.pos + x.node.nodeSize;
      cursorB = y.pos + y.node.nodeSize;
      index += 1;
      continue;
    }
    const deleted: Block[] = [];
    const inserted: Block[] = [];
    while (index < ops.length && (ops[index] as Op).kind !== "equal") {
      const step = ops[index] as Op;
      if (step.kind === "delete") {
        deleted.push(blocksA[step.a] as Block);
      } else {
        inserted.push(blocksB[step.b] as Block);
      }
      index += 1;
    }
    // Pair the run in order: the blocks that took each other's place.
    const paired = Math.min(deleted.length, inserted.length);
    for (let position = 0; position < paired; position += 1) {
      const x = deleted[position] as Block;
      const y = inserted[position] as Block;
      diffPair(list, x, y);
      cursorA = x.pos + x.node.nodeSize;
      cursorB = y.pos + y.node.nodeSize;
    }
    for (const x of deleted.slice(paired)) {
      list.add("delete", x.pos, x.pos + x.node.nodeSize, cursorB, cursorB);
      cursorA = x.pos + x.node.nodeSize;
    }
    for (const y of inserted.slice(paired)) {
      list.add("insert", cursorA, cursorA, y.pos, y.pos + y.node.nodeSize);
      cursorB = y.pos + y.node.nodeSize;
    }
  }
  // Structure-only differences (e.g. an empty list item) leave no block change: report the
  // documents as different all the same.
  return { equal: false, changes: list.changes };
};
