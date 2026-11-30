import type { LexionEditor } from "@lexion-rte/core";
import {
  isBlockActive,
  isMarkActive,
  starterKitCommandNames as commandNames
} from "@lexion-rte/starter-kit";

import type {
  LexionToolbarActiveCheck,
  LexionToolbarEditor,
  LexionToolbarStateSource
} from "./types.js";

type EditorState = LexionEditor["state"];

const markActive =
  (markName: string): LexionToolbarActiveCheck =>
  (state: EditorState): boolean => {
    const markType = state.schema.marks[markName];
    return markType !== undefined && isMarkActive(state, markType);
  };

const blockActive =
  (nodeName: string): LexionToolbarActiveCheck =>
  (state: EditorState): boolean => {
    const nodeType = state.schema.nodes[nodeName];
    return nodeType !== undefined && isBlockActive(state, nodeType);
  };

/**
 * How the toolbar decides whether a starter-kit command's button is pressed, keyed by
 * command name. Pass `activeChecks` to the toolbar to add or replace entries.
 */
export const starterKitToolbarActiveChecks: Readonly<Record<string, LexionToolbarActiveCheck>> = {
  [commandNames.toggleBold]: markActive("strong"),
  [commandNames.toggleItalic]: markActive("em"),
  [commandNames.toggleCode]: markActive("code"),
  [commandNames.toggleStrike]: markActive("strike"),
  [commandNames.toggleUnderline]: markActive("underline"),
  [commandNames.setLink]: markActive("link"),
  [commandNames.setParagraph]: blockActive("paragraph"),
  [commandNames.toggleHeading]: (state, args) => {
    const heading = state.schema.nodes["heading"];
    const level = args[0];
    return heading !== undefined && typeof level === "number"
      ? isBlockActive(state, heading, { level })
      : false;
  },
  [commandNames.toggleBlockquote]: blockActive("blockquote"),
  [commandNames.toggleCodeBlock]: blockActive("code_block"),
  [commandNames.wrapBulletList]: blockActive("bullet_list"),
  [commandNames.wrapOrderedList]: blockActive("ordered_list")
};

const isStateSource = (value: unknown): value is LexionToolbarStateSource => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<Record<keyof LexionToolbarStateSource, unknown>>;
  return typeof candidate.can === "function" && typeof candidate.subscribe === "function";
};

/**
 * Where the toolbar reads state from: the editor itself when it is a `LexionEditor`
 * (it has `state`, `can` and `subscribe`), or its `editor` property (e.g. a `LexionWebEditor`).
 */
export const resolveToolbarStateSource = (
  editor: LexionToolbarEditor | null
): LexionToolbarStateSource | null => {
  if (editor === null) {
    return null;
  }
  if (isStateSource(editor)) {
    return editor;
  }
  return isStateSource(editor.editor) ? editor.editor : null;
};
