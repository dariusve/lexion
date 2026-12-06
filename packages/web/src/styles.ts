import { lexionStatusBarStyles } from "./status-bar.js";

export interface LexionWebEditorStyleInjectionOptions {
  readonly document?: Document;
  readonly id?: string;
  readonly target?: HTMLElement;
}

/**
 * Inline style ProseMirror requires on its root element. It is set as an attribute (not only
 * via the stylesheet) so the view works even when stylesheet injection is disabled, and so
 * ProseMirror does not warn about a missing `prosemirror.css`.
 */
export const EDITOR_REQUIRED_STYLE_ATTRIBUTE =
  "white-space: pre-wrap !important; word-wrap: break-word !important; -webkit-font-variant-ligatures: none; font-variant-ligatures: none;";

/** @deprecated Use `EDITOR_REQUIRED_STYLE_ATTRIBUTE` instead. */
export const PROSEMIRROR_REQUIRED_STYLE_ATTRIBUTE = EDITOR_REQUIRED_STYLE_ATTRIBUTE;

export const lexionWebEditorStyles = `
.ProseMirror {
  position: relative;
  white-space: pre-wrap;
  word-wrap: break-word;
  -webkit-font-variant-ligatures: none;
  font-variant-ligatures: none;
}

.ProseMirror:focus {
  outline: none;
}

.ProseMirror pre {
  white-space: pre-wrap;
}

/* BlurredSelection: the selection while the editor does not have focus. */
.ProseMirror .lexion-blurred-selection {
  background-color: var(--lexion-blurred-selection-color, rgba(59, 130, 246, 0.25));
}

/* InvisibleCharacters: marks drawn by CSS, never part of the text. */
.ProseMirror .lexion-invisible-space,
.ProseMirror .lexion-invisible-nbsp {
  position: relative;
}

.ProseMirror .lexion-invisible-space::before,
.ProseMirror .lexion-invisible-nbsp::before,
.ProseMirror .lexion-invisible-break::before,
.ProseMirror .lexion-invisible-paragraph::before {
  color: var(--lexion-invisible-characters-color, #9ca3af);
  font-style: normal;
  font-weight: normal;
  pointer-events: none;
  user-select: none;
}

.ProseMirror .lexion-invisible-space::before,
.ProseMirror .lexion-invisible-nbsp::before {
  position: absolute;
  inset: 0;
  text-align: center;
}

.ProseMirror .lexion-invisible-space::before {
  content: "\\00B7";
}

.ProseMirror .lexion-invisible-nbsp::before {
  content: "\\00B0";
}

.ProseMirror .lexion-invisible-break::before {
  content: "\\21B5";
}

.ProseMirror .lexion-invisible-paragraph::before {
  content: "\\00B6";
}

/* Details: collapsible sections. */
.ProseMirror .lexion-details {
  display: flex;
  gap: 4px;
  margin: 0.5em 0;
}

.ProseMirror .lexion-details__toggle {
  flex: none;
  width: 1.5em;
  height: 1.5em;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  cursor: pointer;
}

.ProseMirror .lexion-details__toggle::before {
  content: "\\25B8";
  display: inline-block;
  transition: transform 0.15s;
}

.ProseMirror .lexion-details[data-open] > .lexion-details__toggle::before {
  transform: rotate(90deg);
}

.ProseMirror .lexion-details__toggle:hover {
  background: var(--lexion-details-toggle-hover-background, rgba(0, 0, 0, 0.06));
}

.ProseMirror .lexion-details__body {
  flex: 1;
  min-width: 0;
}

.ProseMirror .lexion-details summary {
  display: block;
  font-weight: 600;
}

.ProseMirror .lexion-details:not([data-open]) > .lexion-details__body > [data-type="detailsContent"] {
  display: none;
}

/* Mathematics: formulas rendered by the app's renderer. */
.ProseMirror .lexion-math {
  cursor: pointer;
  border-radius: 4px;
}

.ProseMirror .lexion-math--block {
  display: block;
  margin: 0.75em 0;
  text-align: center;
}

.ProseMirror .lexion-math--empty,
.ProseMirror .lexion-math--error {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9em;
}

.ProseMirror .lexion-math--empty {
  opacity: 0.6;
}

.ProseMirror .lexion-math--error {
  color: var(--lexion-math-error-color, #b91c1c);
}

.ProseMirror .lexion-math.ProseMirror-selectednode {
  outline: 2px solid var(--lexion-selection-color, #3b82f6);
}

.ProseMirror .lexion-math__source {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9em;
}

.ProseMirror .lexion-math--block .lexion-math__source {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-bottom: 0.5em;
}

/* Video and Audio: the first click selects, the next ones reach the player. */
.ProseMirror .lexion-video {
  margin: 0.75em 0;
}

.ProseMirror .lexion-video iframe {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  height: auto;
  border: 0;
}

.ProseMirror[contenteditable="true"] .lexion-video:not(.ProseMirror-selectednode) iframe {
  pointer-events: none;
}

.ProseMirror .lexion-audio {
  display: block;
  width: 100%;
  margin: 0.75em 0;
}

.ProseMirror .lexion-video.ProseMirror-selectednode,
.ProseMirror .lexion-audio.ProseMirror-selectednode {
  outline: 2px solid var(--lexion-selection-color, #3b82f6);
}

/* CommentMark: commented text, and the active comment. */
.ProseMirror .lexion-comment {
  background-color: var(--lexion-comment-color, rgba(250, 204, 21, 0.25));
  border-bottom: 2px solid var(--lexion-comment-border-color, rgba(202, 138, 4, 0.6));
}

.ProseMirror .lexion-comment--active {
  background-color: var(--lexion-comment-active-color, rgba(250, 204, 21, 0.55));
}

/* Image extension. */
.ProseMirror img {
  max-width: 100%;
  height: auto;
}

.ProseMirror img.ProseMirror-selectednode {
  outline: 2px solid var(--lexion-selection-color, #3b82f6);
}

.ProseMirror .lexion-image-uploading {
  display: inline-block;
  width: 3em;
  height: 2em;
  vertical-align: middle;
  border-radius: 4px;
  background: var(--lexion-image-uploading-color, #e5e7eb);
  animation: lexion-image-uploading 1s ease-in-out infinite alternate;
}

@keyframes lexion-image-uploading {
  to {
    opacity: 0.4;
  }
}

/* Table extension (prosemirror-tables). */
.ProseMirror .tableWrapper {
  overflow-x: auto;
}

.ProseMirror table {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  overflow: hidden;
}

.ProseMirror td,
.ProseMirror th {
  position: relative;
  box-sizing: border-box;
  vertical-align: top;
  padding: 0.25em 0.5em;
  border: 1px solid var(--lexion-table-border-color, #d1d5db);
}

.ProseMirror td:not([data-colwidth]):not(.column-resize-dragging),
.ProseMirror th:not([data-colwidth]):not(.column-resize-dragging) {
  min-width: var(--default-cell-min-width);
}

.ProseMirror th {
  font-weight: 600;
  text-align: left;
  background: var(--lexion-table-header-background, #f3f4f6);
}

.ProseMirror td > :first-child,
.ProseMirror th > :first-child {
  margin-top: 0;
}

.ProseMirror td > :last-child,
.ProseMirror th > :last-child {
  margin-bottom: 0;
}

.ProseMirror .column-resize-handle {
  position: absolute;
  top: 0;
  right: -2px;
  bottom: 0;
  width: 4px;
  z-index: 20;
  pointer-events: none;
  background: var(--lexion-table-resize-handle-color, #3b82f6);
}

.ProseMirror.resize-cursor {
  cursor: col-resize;
}

.ProseMirror .selectedCell::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background: var(--lexion-table-selected-cell-background, rgba(59, 130, 246, 0.15));
}

/* Task list extension. */
.ProseMirror ul[data-type="taskList"] {
  list-style: none;
  padding-left: 0.25em;
}

.ProseMirror li[data-type="taskItem"] {
  display: flex;
  align-items: flex-start;
  gap: 0.5em;
}

.ProseMirror li[data-type="taskItem"] > label {
  flex: 0 0 auto;
  user-select: none;
}

.ProseMirror li[data-type="taskItem"] > div {
  flex: 1 1 auto;
  min-width: 0;
}

/* Placeholder extension: empty nodes carry their text in data-placeholder. */
.ProseMirror [data-placeholder]::before {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
  color: var(--lexion-placeholder-color, #9ca3af);
}

.ProseMirror[contenteditable="false"] [data-placeholder-editable-only]::before {
  content: none;
}

/* FindReplace extension: every match, and the current one. */
.ProseMirror .lexion-find-match {
  background: var(--lexion-find-match-color, #fde68a);
}

.ProseMirror .lexion-find-match--active {
  background: var(--lexion-find-active-match-color, #f59e0b);
}
${lexionStatusBarStyles}`;

const getDefaultDocument = (): Document => {
  if (typeof document !== "undefined") {
    return document;
  }

  throw new Error(
    "A DOM Document is required. Pass { document } when running outside the browser."
  );
};

export const injectLexionWebEditorStyles = (
  options: LexionWebEditorStyleInjectionOptions = {}
): HTMLStyleElement => {
  const documentNode = options.document ?? getDefaultDocument();
  const styleId = options.id ?? "lexion-web-editor-styles";
  const existing = documentNode.getElementById(styleId);
  if (existing && existing.tagName.toLowerCase() === "style") {
    return existing as HTMLStyleElement;
  }

  const style = documentNode.createElement("style");
  style.id = styleId;
  style.textContent = lexionWebEditorStyles;
  // Insert first so user stylesheets that follow take precedence on equal specificity.
  const target = options.target ?? documentNode.head ?? documentNode.documentElement;
  target.insertBefore(style, target.firstChild);
  return style;
};
