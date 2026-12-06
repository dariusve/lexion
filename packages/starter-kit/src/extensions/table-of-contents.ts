import type { Node as DocNode } from "prosemirror-model";
import { TextSelection, type EditorState } from "prosemirror-state";
import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";

type LexionEditor = PluginLifecycleContext["editor"];

export interface TableOfContentsHeading {
  /** The heading's unique id (see `UniqueId`), or `null` when it has none. */
  readonly id: string | null;
  /** Heading level (`1` for `<h1>`). */
  readonly level: number;
  readonly text: string;
  /** Position of the heading node in the current document. */
  readonly pos: number;
  /** Position in the list, from `0`. `scrollToHeading` accepts it. */
  readonly index: number;
  /** The heading of the section that holds the cursor: the last one at or before it. */
  readonly active: boolean;
}

export interface TableOfContentsOptions {
  /** Node types listed. Default `["heading"]`. */
  readonly types: readonly string[];
  /** Attribute read as the heading id, as in `UniqueId`. Default `"id"`. */
  readonly idAttribute: string;
  /**
   * Called with the headings when the list changes (text, level, id or active heading),
   * once when the editor is created and after each such update. Default `null`.
   */
  readonly onUpdate:
    ((headings: readonly TableOfContentsHeading[], editor: LexionEditor) => void) | null;
}

export interface TableOfContentsStorage {
  /** The headings of the current document. */
  readonly headings: readonly TableOfContentsHeading[];
}

declare module "@lexion-rte/core" {
  interface LexionCommands {
    scrollToHeading: [target: string | number];
  }
  interface LexionStorage {
    tableOfContents: TableOfContentsStorage;
  }
}

/**
 * The headings of `doc` (the node types of `options.types`, default `heading`), in document
 * order. `cursor` marks the heading of the section that holds that position as active.
 */
export const getTableOfContents = (
  doc: DocNode,
  options: Partial<Pick<TableOfContentsOptions, "types" | "idAttribute">> = {},
  cursor: number | null = null
): TableOfContentsHeading[] => {
  const types = options.types ?? ["heading"];
  const idAttribute = options.idAttribute ?? "id";
  const found: Omit<TableOfContentsHeading, "active" | "index">[] = [];
  doc.descendants((node, pos) => {
    if (!types.includes(node.type.name)) {
      return !node.isTextblock;
    }
    const id = node.attrs[idAttribute] as unknown;
    const level = node.attrs["level"] as unknown;
    found.push({
      id: typeof id === "string" && id !== "" ? id : null,
      level: typeof level === "number" ? level : 1,
      text: node.textContent,
      pos
    });
    return false;
  });
  let activeIndex = -1;
  if (cursor !== null) {
    found.forEach((heading, index) => {
      if (heading.pos <= cursor) {
        activeIndex = index;
      }
    });
  }
  return found.map((heading, index) => ({ ...heading, index, active: index === activeIndex }));
};

const sameList = (
  a: readonly TableOfContentsHeading[],
  b: readonly TableOfContentsHeading[]
): boolean =>
  a.length === b.length &&
  a.every((heading, index) => {
    const other = b[index];
    return (
      other !== undefined &&
      heading.id === other.id &&
      heading.level === other.level &&
      heading.text === other.text &&
      heading.active === other.active
    );
  });

interface StorageState {
  editor: LexionEditor | null;
  state: EditorState | null;
  headings: readonly TableOfContentsHeading[];
  unsubscribe: (() => void) | null;
}

const storageStates = new WeakMap<object, StorageState>();

/**
 * Keeps a list of the document's headings for a table of contents: read it from
 * `editor.storage.tableOfContents.headings`, or get it in `onUpdate` whenever it changes.
 * Each heading has its level, text, position, index, the unique id of `UniqueId` when that
 * extension is registered, and whether the cursor is in its section. `scrollToHeading(id or
 * index)` moves the cursor to the start of a heading and scrolls it into view. `createTableOfContents` in
 * `@lexion-rte/ui` renders the list. Not part of `StarterKit`.
 */
export const TableOfContents = Extension.create<TableOfContentsOptions, TableOfContentsStorage>({
  name: "tableOfContents",
  addOptions: () => ({ types: ["heading"], idAttribute: "id", onUpdate: null }),
  addStorage: ({ options }) => {
    const internal: StorageState = { editor: null, state: null, headings: [], unsubscribe: null };
    const storage: TableOfContentsStorage = {
      get headings() {
        const state = internal.editor?.state ?? null;
        if (state && state !== internal.state) {
          internal.state = state;
          internal.headings = getTableOfContents(state.doc, options, state.selection.from);
        }
        return internal.headings;
      }
    };
    storageStates.set(storage, internal);
    return storage;
  },
  onCreate: ({ editor, storage, options }) => {
    const internal = storageStates.get(storage);
    if (!internal) {
      return;
    }
    internal.editor = editor;
    const onUpdate = options.onUpdate;
    if (!onUpdate) {
      return;
    }
    let last = storage.headings;
    onUpdate(last, editor);
    internal.unsubscribe = editor.subscribe(() => {
      const next = storage.headings;
      if (!sameList(last, next)) {
        last = next;
        onUpdate(next, editor);
      }
    });
  },
  onDestroy: ({ storage }) => {
    const internal = storageStates.get(storage);
    internal?.unsubscribe?.();
    if (internal) {
      internal.unsubscribe = null;
      internal.editor = null;
    }
  },
  addCommands: ({ options }) => ({
    scrollToHeading: ({ state, dispatch }, target) => {
      const headings = getTableOfContents(state.doc, options);
      const heading =
        typeof target === "number"
          ? headings[target]
          : typeof target === "string"
            ? headings.find((candidate) => candidate.id === target)
            : undefined;
      if (!heading) {
        return false;
      }
      if (dispatch) {
        // The cursor goes to the start of the heading.
        const selection = TextSelection.create(state.doc, heading.pos + 1);
        dispatch(state.tr.setSelection(selection).scrollIntoView());
      }
      return true;
    }
  })
});
