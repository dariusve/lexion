import type { HeadingAttributes, InsertLinkAttributes, LinkAttributes } from "./types.js";

export const starterKitCommandNames = {
  setParagraph: "setParagraph",
  toggleHeading: "toggleHeading",
  toggleBold: "toggleBold",
  toggleItalic: "toggleItalic",
  toggleCode: "toggleCode",
  toggleStrike: "toggleStrike",
  toggleUnderline: "toggleUnderline",
  toggleBlockquote: "toggleBlockquote",
  toggleCodeBlock: "toggleCodeBlock",
  wrapBulletList: "wrapBulletList",
  wrapOrderedList: "wrapOrderedList",
  liftListItem: "liftListItem",
  sinkListItem: "sinkListItem",
  setLink: "setLink",
  unsetLink: "unsetLink",
  insertLink: "insertLink",
  insertHorizontalRule: "insertHorizontalRule",
  insertHardBreak: "insertHardBreak",
  undo: "undo",
  redo: "redo"
} as const;

// Typed `editor.execute()` / `editor.can()` for the starter-kit commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    setParagraph: [];
    toggleHeading: [level: HeadingAttributes["level"]];
    toggleBold: [];
    toggleItalic: [];
    toggleCode: [];
    toggleStrike: [];
    toggleUnderline: [];
    toggleBlockquote: [];
    toggleCodeBlock: [attributes?: { readonly language?: string | null }];
    wrapBulletList: [];
    wrapOrderedList: [];
    liftListItem: [];
    sinkListItem: [];
    setLink: [attributes: LinkAttributes];
    unsetLink: [];
    insertLink: [attributes: InsertLinkAttributes];
    insertHorizontalRule: [];
    insertHardBreak: [];
    undo: [];
    redo: [];
  }
}
