import { Fragment, Slice, type Node as DocNode, type MarkType } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { Mark, type PluginLifecycleContext } from "@lexion-rte/core";

import {
  getMarkType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

type LexionEditor = PluginLifecycleContext["editor"];

export interface CommentRange {
  readonly from: number;
  readonly to: number;
}

export interface CommentOptions extends HTMLAttributesOptions {
  /** Class of the active comment's ranges (see `setActiveComment`). Default `"lexion-comment--active"`. */
  readonly activeClass: string;
  /**
   * Keep comment marks in pasted and dropped content. Default `false`: a copied comment id
   * would otherwise point a second range at the same thread.
   */
  readonly keepOnPaste: boolean;
  /** Called with the comment ids at the cursor when they change. Default `null`. */
  readonly onSelectionComments: ((ids: readonly string[], editor: LexionEditor) => void) | null;
}

declare module "@lexion-rte/core" {
  interface LexionCommands {
    setComment: [id: string];
    unsetComment: [id: string];
    setActiveComment: [id: string | null];
  }
}

const commentName = "comment";
const commentKey = new PluginKey<string | null>("lexion-comment");

const idOf = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/**
 * The ranges of every comment in `doc`, by id, in document order. Adjacent text with the
 * same id is one range.
 */
export const findComments = (doc: DocNode, markName = commentName): Map<string, CommentRange[]> => {
  const comments = new Map<string, CommentRange[]>();
  doc.descendants((node, pos) => {
    if (!node.isInline) {
      return true;
    }
    for (const mark of node.marks) {
      const id = mark.type.name === markName ? idOf(mark.attrs["id"]) : null;
      if (!id) {
        continue;
      }
      const ranges = comments.get(id) ?? [];
      const last = ranges[ranges.length - 1];
      if (last && last.to === pos) {
        ranges[ranges.length - 1] = { from: last.from, to: pos + node.nodeSize };
      } else {
        ranges.push({ from: pos, to: pos + node.nodeSize });
      }
      comments.set(id, ranges);
    }
    return false;
  });
  return comments;
};

/**
 * Ids of the comments at `pos` (default: the cursor, or the start of the selection): the
 * comments on the character after it, or before it at the end of a range.
 */
export const getCommentIdsAt = (
  state: EditorState,
  pos = state.selection.from,
  markName = commentName
): string[] => {
  const $pos = state.doc.resolve(pos);
  const marks = [...($pos.nodeAfter?.marks ?? []), ...($pos.nodeBefore?.marks ?? [])];
  const ids = new Set<string>();
  for (const mark of marks) {
    const id = mark.type.name === markName ? idOf(mark.attrs["id"]) : null;
    if (id) {
      ids.add(id);
    }
  }
  return [...ids];
};

const stripMarks = (fragment: Fragment, type: MarkType): Fragment => {
  const nodes: DocNode[] = [];
  fragment.forEach((node) => {
    nodes.push(
      node.isText
        ? node.mark(node.marks.filter((mark) => mark.type !== type))
        : node.copy(stripMarks(node.content, type))
    );
  });
  return Fragment.from(nodes);
};

const sameIds = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * Anchors comments to text: a `comment` mark with an `id` (`<span class="lexion-comment"
 * data-comment-id="…">`). Comments may overlap, and typing at the edge of one does not
 * extend it. Lexion stores only the ids; the comments themselves (text, authors, replies)
 * live in your app. Commands: `setComment(id)`, `unsetComment(id)` (every range of that id),
 * `setActiveComment(id | null)` (highlights one comment). `findComments(doc)` and
 * `getCommentIdsAt(state)` read them. Not part of `StarterKit`.
 */
export const CommentMark = Mark.create<CommentOptions>({
  name: commentName,
  addOptions: () => ({
    activeClass: "lexion-comment--active",
    keepOnPaste: false,
    onSelectionComments: null,
    HTMLAttributes: {}
  }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        attrs: { id: { default: null } },
        excludes: "",
        inclusive: false,
        parseDOM: [
          {
            tag: "span[data-comment-id]",
            getAttrs: (element) => {
              const id = idOf(element.getAttribute("data-comment-id"));
              return id ? { id } : false;
            }
          }
        ],
        toDOM: (mark) => [
          "span",
          { class: "lexion-comment", "data-comment-id": idOf(mark.attrs["id"]) ?? "" },
          0
        ]
      },
      options.HTMLAttributes
    ),
  addCommands: ({ name }) => ({
    setComment: ({ state, dispatch }, id) => {
      const commentId = idOf(id);
      if (!commentId || state.selection.empty) {
        return false;
      }
      if (dispatch) {
        const mark = getMarkType(name, state.schema).create({ id: commentId });
        const tr = state.tr;
        for (const range of state.selection.ranges) {
          tr.addMark(range.$from.pos, range.$to.pos, mark);
        }
        dispatch(tr);
      }
      return true;
    },
    unsetComment: ({ state, dispatch }, id) => {
      const commentId = idOf(id);
      const type = getMarkType(name, state.schema);
      const ranges = commentId ? findComments(state.doc, name).get(commentId) : undefined;
      if (!commentId || !ranges) {
        return false;
      }
      if (dispatch) {
        const tr = state.tr;
        for (const range of ranges) {
          tr.removeMark(range.from, range.to, type.create({ id: commentId }));
        }
        if (commentKey.getState(state) === commentId) {
          tr.setMeta(commentKey, null);
        }
        dispatch(tr);
      }
      return true;
    },
    setActiveComment: ({ state, dispatch }, id) => {
      if (id !== null && !idOf(id)) {
        return false;
      }
      dispatch?.(state.tr.setMeta(commentKey, id).setMeta("addToHistory", false));
      return true;
    }
  }),
  addEditorPlugins: ({ name, options, editor }) => [
    new Plugin<string | null>({
      key: commentKey,
      state: {
        init: () => null,
        apply: (tr, active) => {
          const meta = tr.getMeta(commentKey) as string | null | undefined;
          return meta === undefined ? active : meta;
        }
      },
      props: {
        decorations: (state) => {
          const active = commentKey.getState(state);
          const ranges = active ? findComments(state.doc, name).get(active) : undefined;
          return ranges
            ? DecorationSet.create(
                state.doc,
                ranges.map((range) =>
                  Decoration.inline(range.from, range.to, { class: options.activeClass })
                )
              )
            : null;
        },
        transformPasted: (slice, view) =>
          options.keepOnPaste
            ? slice
            : new Slice(
                stripMarks(slice.content, getMarkType(name, view.state.schema)),
                slice.openStart,
                slice.openEnd
              )
      },
      view: () => {
        let last: readonly string[] = [];
        return {
          update: (view) => {
            const callback = options.onSelectionComments;
            if (!callback) {
              return;
            }
            const ids = getCommentIdsAt(view.state, view.state.selection.from, name);
            if (!sameIds(ids, last)) {
              last = ids;
              callback(ids, editor);
            }
          }
        };
      }
    })
  ]
});
