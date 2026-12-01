import { baseKeymap, chainCommands, exitCode, setBlockType } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history, redo, undo } from "prosemirror-history";
import { undoInputRule } from "prosemirror-inputrules";
import { liftListItem, sinkListItem, splitListItem } from "prosemirror-schema-list";
import type { Command } from "prosemirror-state";
import { Extension } from "@lexion-rte/core";

import { starterKitCommandNames } from "../command-names.js";
import { asEditorCommand, getNodeType, insertNode, isMac } from "../extension-helpers.js";
import { createTrailingNodePlugin } from "../trailing-node.js";

/**
 * Priority of the catch-all plugins (base keymap, cursors, trailing node). Lower than the
 * default `100`, so key bindings from other extensions run before `baseKeymap`.
 */
export const STARTER_KIT_FALLBACK_PRIORITY = 50;

/** `setParagraph` command and `Mod-Alt-0`. The `paragraph` node itself comes from core. */
export const Paragraph = Extension.create({
  name: "paragraph",
  addCommands: () => ({
    [starterKitCommandNames.setParagraph]: (context) =>
      setBlockType(getNodeType("paragraph", context.schema))(context.state, context.dispatch)
  }),
  addKeyboardShortcuts: ({ schema }) => {
    const paragraph = schema.nodes["paragraph"];
    return paragraph ? { "Mod-Alt-0": setBlockType(paragraph) } : {};
  }
});

/**
 * `insertHardBreak` command, `Mod-Enter` and `Shift-Enter`. The `hard_break` node itself
 * comes from core.
 */
export const HardBreak = Extension.create({
  name: "hardBreak",
  addCommands: () => ({
    [starterKitCommandNames.insertHardBreak]: (context) =>
      insertNode(getNodeType("hard_break", context.schema))(context)
  }),
  addKeyboardShortcuts: ({ schema }) => {
    const hardBreak = schema.nodes["hard_break"];
    if (!hardBreak) {
      return {};
    }
    const insertHardBreak = chainCommands(exitCode, (state, dispatch) => {
      dispatch?.(state.tr.replaceSelectionWith(hardBreak.create()).scrollIntoView());
      return true;
    });
    return { "Mod-Enter": insertHardBreak, "Shift-Enter": insertHardBreak };
  }
});

export interface HistoryOptions {
  /** Maximum number of undo events kept. Default `100`. */
  readonly depth: number;
  /** Milliseconds between changes that still group into one undo event. Default `500`. */
  readonly newGroupDelay: number;
}

/** Undo history with `undo` / `redo` commands, `Mod-z`, `Shift-Mod-z` and (not macOS) `Mod-y`. */
export const History = Extension.create<HistoryOptions>({
  name: "history",
  addOptions: () => ({ depth: 100, newGroupDelay: 500 }),
  addCommands: () => ({
    [starterKitCommandNames.undo]: asEditorCommand(undo),
    [starterKitCommandNames.redo]: asEditorCommand(redo)
  }),
  addKeyboardShortcuts: () => {
    const bindings: Record<string, Command> = { "Mod-z": undo, "Shift-Mod-z": redo };
    if (!isMac()) {
      bindings["Mod-y"] = redo;
    }
    return bindings;
  },
  addEditorPlugins: ({ options }) => [
    history({ depth: options.depth, newGroupDelay: options.newGroupDelay })
  ]
});

/** `Enter` splits, `Tab` sinks and `Shift-Tab` lifts list items. */
export const ListKeymap = Extension.create({
  name: "listKeymap",
  addKeyboardShortcuts: ({ schema }) => {
    const listItem = schema.nodes["list_item"];
    if (!listItem) {
      return {};
    }
    return {
      Enter: splitListItem(listItem),
      Tab: sinkListItem(listItem),
      "Shift-Tab": liftListItem(listItem)
    };
  }
});

/**
 * ProseMirror's `baseKeymap` (Enter, Backspace, Delete, select all…). `Backspace` right
 * after an input rule fired undoes the rule first (typing `# ` then Backspace gives back
 * the `# ` text instead of a heading).
 */
export const BaseKeymap = Extension.create({
  name: "baseKeymap",
  priority: STARTER_KIT_FALLBACK_PRIORITY,
  addKeyboardShortcuts: () => {
    const backspace = baseKeymap["Backspace"];
    return {
      ...baseKeymap,
      Backspace: backspace ? chainCommands(undoInputRule, backspace) : undoInputRule
    };
  }
});

/** Lets the cursor sit where no text can go (e.g. before a leading horizontal rule). */
export const Gapcursor = Extension.create({
  name: "gapcursor",
  priority: STARTER_KIT_FALLBACK_PRIORITY,
  addEditorPlugins: () => [gapCursor()]
});

export interface DropcursorOptions {
  readonly color: string | false;
  readonly width: number;
  readonly class: string | undefined;
}

/** Shows where dragged content will be dropped. */
export const Dropcursor = Extension.create<DropcursorOptions>({
  name: "dropcursor",
  priority: STARTER_KIT_FALLBACK_PRIORITY,
  addOptions: () => ({ color: "black", width: 1, class: undefined }),
  addEditorPlugins: ({ options }) => [
    dropCursor({
      color: options.color,
      width: options.width,
      ...(options.class ? { class: options.class } : {})
    })
  ]
});

/** Keeps an empty paragraph at the end of the document so the user can always type after the last block. */
export const TrailingNode = Extension.create({
  name: "trailingNode",
  priority: STARTER_KIT_FALLBACK_PRIORITY,
  addEditorPlugins: () => [createTrailingNodePlugin()]
});
