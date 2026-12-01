import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";

export interface PlaceholderContext {
  readonly editor: PluginLifecycleContext["editor"];
  /** The empty node the placeholder is for. */
  readonly node: DocNode;
  readonly pos: number;
  /** Whether the cursor is in this node. */
  readonly hasAnchor: boolean;
}

export interface PlaceholderOptions {
  /** Text, or a function choosing it per node (e.g. one text for headings, one for paragraphs). */
  readonly placeholder: string | ((context: PlaceholderContext) => string);
  /** Class added to empty nodes that show a placeholder. Default `"is-empty"`. */
  readonly emptyNodeClass: string;
  /** Class added as well when the whole document is empty. Default `"is-editor-empty"`. */
  readonly emptyEditorClass: string;
  /**
   * Only show placeholders while the view is editable. Default `true`. Done in CSS (the
   * default stylesheet hides them in a `contenteditable="false"` root), so toggling read-only
   * takes effect immediately.
   */
  readonly showOnlyWhenEditable: boolean;
  /** Only show the placeholder of the node holding the cursor. Default `true`. */
  readonly showOnlyCurrent: boolean;
  /** Also look for empty nodes inside other nodes (list items, quotes…). Default `false`. */
  readonly includeChildren: boolean;
}

const isEmptyNode = (node: DocNode): boolean => !node.isLeaf && node.content.size === 0;

const isEmptyDocument = (state: EditorState): boolean => {
  const { doc } = state;
  // The starter kit keeps a trailing paragraph, so a document of empty textblocks counts.
  let empty = true;
  doc.forEach((child) => {
    if (!child.isTextblock || child.content.size > 0) {
      empty = false;
    }
  });
  return empty;
};

/**
 * Shows placeholder text in empty nodes, through a `data-placeholder` attribute that the
 * default `@lexion-rte/web` stylesheet renders with `::before` (the document is not changed).
 * Not part of `StarterKit`: add it with your own text.
 *
 * ```ts
 * Placeholder.configure({
 *   placeholder: ({ node }) => (node.type.name === "heading" ? "Title" : "Write something…")
 * })
 * ```
 */
export const Placeholder = Extension.create<PlaceholderOptions>({
  name: "placeholder",
  addOptions: () => ({
    placeholder: "Write something…",
    emptyNodeClass: "is-empty",
    emptyEditorClass: "is-editor-empty",
    showOnlyWhenEditable: true,
    showOnlyCurrent: true,
    includeChildren: false
  }),
  addEditorPlugins: ({ editor, options }) => {
    return [
      new Plugin({
        key: new PluginKey("lexion-placeholder"),
        props: {
          decorations: (state) => {
            const anchor = state.selection.anchor;
            const editorEmpty = isEmptyDocument(state);
            const decorations: Decoration[] = [];

            state.doc.descendants((node, pos) => {
              const hasAnchor = anchor >= pos && anchor <= pos + node.nodeSize;
              if ((hasAnchor || !options.showOnlyCurrent) && isEmptyNode(node)) {
                const text =
                  typeof options.placeholder === "function"
                    ? options.placeholder({ editor, node, pos, hasAnchor })
                    : options.placeholder;
                if (text) {
                  const classes = editorEmpty
                    ? [options.emptyNodeClass, options.emptyEditorClass]
                    : [options.emptyNodeClass];
                  decorations.push(
                    Decoration.node(pos, pos + node.nodeSize, {
                      class: classes.join(" "),
                      "data-placeholder": text,
                      // Hidden by the stylesheet while the view is read-only.
                      ...(options.showOnlyWhenEditable
                        ? { "data-placeholder-editable-only": "" }
                        : {})
                    })
                  );
                }
              }
              return options.includeChildren;
            });

            return DecorationSet.create(state.doc, decorations);
          }
        }
      })
    ];
  }
});
