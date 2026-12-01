import { isActive, type LexionEditor } from "@lexion-rte/core";
import { starterKitCommandNames as commandNames } from "@lexion-rte/starter-kit";

import type {
  LexionToolbarActiveCheck,
  LexionToolbarEditor,
  LexionToolbarStateSource
} from "./types.js";

type EditorState = LexionEditor["state"];

/** Pressed when the node or mark type `name` is active (see `isActive` in core). */
const active =
  (name: string): LexionToolbarActiveCheck =>
  (state: EditorState): boolean =>
    isActive(state, name);

/**
 * How the toolbar decides whether a starter-kit command's button is pressed, keyed by
 * command name. Pass `activeChecks` to the toolbar to add or replace entries.
 */
export const starterKitToolbarActiveChecks: Readonly<Record<string, LexionToolbarActiveCheck>> = {
  [commandNames.toggleBold]: active("strong"),
  [commandNames.toggleItalic]: active("em"),
  [commandNames.toggleCode]: active("code"),
  [commandNames.toggleStrike]: active("strike"),
  [commandNames.toggleUnderline]: active("underline"),
  [commandNames.setLink]: active("link"),
  [commandNames.setParagraph]: active("paragraph"),
  [commandNames.toggleHeading]: (state, args) => {
    const level = args[0];
    return typeof level === "number" ? isActive(state, "heading", { level }) : false;
  },
  [commandNames.toggleBlockquote]: active("blockquote"),
  [commandNames.toggleCodeBlock]: active("code_block"),
  [commandNames.wrapBulletList]: active("bullet_list"),
  [commandNames.wrapOrderedList]: active("ordered_list")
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
