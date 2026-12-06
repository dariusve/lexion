import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { Extension } from "@lexion-rte/core";

export interface InvisibleCharactersOptions {
  /** Whether the marks show when the editor starts. Default `true`. */
  readonly visible: boolean;
  /** Mark spaces (`·`). Default `true`. */
  readonly space: boolean;
  /** Mark non-breaking spaces (`°`). Default `true`. */
  readonly nonBreakingSpace: boolean;
  /** Mark hard breaks (`↵`). Default `true`. */
  readonly hardBreak: boolean;
  /** Mark the end of each paragraph, heading and other text block (`¶`). Default `true`. */
  readonly paragraph: boolean;
}

declare module "@lexion-rte/core" {
  interface LexionCommands {
    toggleInvisibleCharacters: [];
    showInvisibleCharacters: [];
    hideInvisibleCharacters: [];
  }
}

/** Classes of the marks; `@lexion-rte/web` draws them with CSS, so no text is added. */
export const invisibleCharacterClassNames = {
  space: "lexion-invisible-space",
  nonBreakingSpace: "lexion-invisible-nbsp",
  hardBreak: "lexion-invisible-break",
  paragraph: "lexion-invisible-paragraph"
} as const;

interface InvisibleState {
  readonly visible: boolean;
  readonly decorations: DecorationSet;
}

const invisibleCharactersKey = new PluginKey<InvisibleState>("lexion-invisible-characters");

/** Whether the invisible characters are shown. `false` without the extension. */
export const areInvisibleCharactersVisible = (state: EditorState): boolean =>
  invisibleCharactersKey.getState(state)?.visible ?? false;

const widget = (pos: number, className: string, side: number): Decoration => {
  const toDOM = (view: { dom: Element }): Element => {
    const span = view.dom.ownerDocument.createElement("span");
    span.className = className;
    span.setAttribute("aria-hidden", "true");
    return span;
  };
  return Decoration.widget(pos, toDOM, { side, marks: [], key: className, ignoreSelection: true });
};

/** The marks inside the text block `node` at `pos`. */
const blockDecorations = (
  node: DocNode,
  pos: number,
  options: InvisibleCharactersOptions
): Decoration[] => {
  const decorations: Decoration[] = [];
  const start = pos + 1;
  node.descendants((child, offset) => {
    const at = start + offset;
    if (child.isText) {
      const text = child.text ?? "";
      for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        const className =
          char === " " && options.space
            ? invisibleCharacterClassNames.space
            : char === " " && options.nonBreakingSpace
              ? invisibleCharacterClassNames.nonBreakingSpace
              : null;
        if (className) {
          decorations.push(Decoration.inline(at + index, at + index + 1, { class: className }));
        }
      }
    } else if (child.type.name === "hard_break" && options.hardBreak) {
      decorations.push(widget(at, invisibleCharacterClassNames.hardBreak, -1));
    }
    return true;
  });
  if (options.paragraph) {
    decorations.push(widget(start + node.content.size, invisibleCharacterClassNames.paragraph, 1));
  }
  return decorations;
};

const textblocksIn = (
  doc: DocNode,
  from: number,
  to: number,
  found: Map<number, DocNode>
): void => {
  doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
    if (node.isTextblock) {
      found.set(pos, node);
      return false;
    }
    return true;
  });
};

const buildAll = (doc: DocNode, options: InvisibleCharactersOptions): DecorationSet => {
  const blocks = new Map<number, DocNode>();
  textblocksIn(doc, 0, doc.content.size, blocks);
  const decorations: Decoration[] = [];
  blocks.forEach((node, pos) => decorations.push(...blockDecorations(node, pos, options)));
  return DecorationSet.create(doc, decorations);
};

/** Rebuilds the marks of the text blocks that `tr` changed; the rest are mapped. */
const update = (
  decorations: DecorationSet,
  tr: Transaction,
  options: InvisibleCharactersOptions
): DecorationSet => {
  let set = decorations.map(tr.mapping, tr.doc);
  const blocks = new Map<number, DocNode>();
  tr.mapping.maps.forEach((map, index) => {
    const rest = tr.mapping.slice(index + 1);
    map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      textblocksIn(tr.doc, rest.map(newStart, -1), rest.map(newEnd, 1), blocks);
    });
  });
  blocks.forEach((node, pos) => {
    set = set.remove(set.find(pos + 1, pos + node.nodeSize - 1));
    set = set.add(tr.doc, blockDecorations(node, pos, options));
  });
  return set;
};

const setVisible =
  (next: (visible: boolean) => boolean) =>
  ({
    state,
    dispatch
  }: {
    state: EditorState;
    dispatch?: ((tr: Transaction) => void) | undefined;
  }): boolean => {
    const current = invisibleCharactersKey.getState(state);
    if (!current) {
      return false;
    }
    if (dispatch) {
      dispatch(
        state.tr
          .setMeta(invisibleCharactersKey, next(current.visible))
          .setMeta("addToHistory", false)
      );
    }
    return true;
  };

/**
 * Shows spaces (`·`), non-breaking spaces (`°`), hard breaks (`↵`) and paragraph ends (`¶`)
 * as marks drawn by CSS, so they are never part of the document, the HTML or copied text.
 * Commands: `toggleInvisibleCharacters`, `showInvisibleCharacters`,
 * `hideInvisibleCharacters`; `areInvisibleCharactersVisible(state)` reads the state. Not
 * part of `StarterKit`.
 */
export const InvisibleCharacters = Extension.create<InvisibleCharactersOptions>({
  name: "invisibleCharacters",
  addOptions: () => ({
    visible: true,
    space: true,
    nonBreakingSpace: true,
    hardBreak: true,
    paragraph: true
  }),
  addEditorPlugins: ({ options }) => [
    new Plugin<InvisibleState>({
      key: invisibleCharactersKey,
      state: {
        init: (_config, state) => ({
          visible: options.visible,
          decorations: options.visible ? buildAll(state.doc, options) : DecorationSet.empty
        }),
        apply: (tr, value) => {
          const meta = tr.getMeta(invisibleCharactersKey) as boolean | undefined;
          const visible = meta ?? value.visible;
          if (!visible) {
            return value.visible ? { visible, decorations: DecorationSet.empty } : value;
          }
          if (!value.visible) {
            return { visible, decorations: buildAll(tr.doc, options) };
          }
          return tr.docChanged
            ? { visible, decorations: update(value.decorations, tr, options) }
            : value;
        }
      },
      props: {
        decorations: (state) => invisibleCharactersKey.getState(state)?.decorations ?? null
      }
    })
  ],
  addCommands: () => ({
    toggleInvisibleCharacters: setVisible((visible) => !visible),
    showInvisibleCharacters: setVisible(() => true),
    hideInvisibleCharacters: setVisible(() => false)
  })
});
