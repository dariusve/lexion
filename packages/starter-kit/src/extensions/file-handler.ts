import { Plugin, PluginKey } from "prosemirror-state";
import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";

/** The editor the handlers receive. */
type LexionEditor = PluginLifecycleContext["editor"];

export interface FileHandlerOptions {
  /**
   * MIME types to handle; `type/*` wildcards work (`["image/*", "application/pdf"]`).
   * `null` (default) handles every file. Other files are ignored; when none is left, the
   * event goes on to the editor.
   */
  readonly allowedMimeTypes: readonly string[] | null;
  /**
   * Files pasted from the clipboard, with the clipboard's HTML (`null` without it). Return
   * `false` to let the editor paste normally instead. Default `null`: pastes are left alone.
   */
  readonly onPaste:
    ((editor: LexionEditor, files: File[], html: string | null) => boolean | void) | null;
  /**
   * Files dropped on the editor, with the document position under the pointer. Return
   * `false` to let the editor handle the drop. Default `null`: drops are left alone.
   */
  readonly onDrop: ((editor: LexionEditor, files: File[], pos: number) => boolean | void) | null;
  /**
   * Also call `onPaste` when the clipboard holds HTML next to the files. Office apps and
   * browsers put a picture of the copied content there, so by default (`false`) such a paste
   * is left to the editor, which pastes the HTML.
   */
  readonly pasteWithHTML: boolean;
}

/** Whether `file` matches `allowed` (`null` matches everything; `type/*` wildcards). */
export const isAllowedMimeType = (file: File, allowed: readonly string[] | null): boolean => {
  if (allowed === null) {
    return true;
  }
  const type = file.type.toLowerCase();
  return allowed.some((entry) => {
    const pattern = entry.toLowerCase();
    return pattern.endsWith("/*") ? type.startsWith(pattern.slice(0, -1)) : type === pattern;
  });
};

const allowedFiles = (list: FileList | null | undefined, options: FileHandlerOptions): File[] =>
  Array.from(list ?? []).filter((file) => isAllowedMimeType(file, options.allowedMimeTypes));

/**
 * Hands pasted and dropped files to the app: `onPaste(editor, files, html)` and
 * `onDrop(editor, files, pos)`, for uploads, attachments or any file type. Not part of
 * `StarterKit`.
 *
 * With `Image`'s `upload` option set, `Image` handles image files first (`StarterKit` comes
 * before this extension), and `FileHandler` gets the pastes and drops it leaves. To handle
 * images here too, leave `upload` unset, or give the two different `allowedMimeTypes`.
 */
export const FileHandler = Extension.create<FileHandlerOptions>({
  name: "fileHandler",
  addOptions: () => ({
    allowedMimeTypes: null,
    onPaste: null,
    onDrop: null,
    pasteWithHTML: false
  }),
  addEditorPlugins: ({ editor, options }) => [
    new Plugin({
      key: new PluginKey("lexion-file-handler"),
      props: {
        handlePaste: (_view, event) => {
          if (!options.onPaste) {
            return false;
          }
          const data = event.clipboardData;
          const html =
            typeof data?.getData === "function" ? data.getData("text/html") || null : null;
          if (html !== null && !options.pasteWithHTML) {
            return false;
          }
          const files = allowedFiles(data?.files, options);
          if (files.length === 0 || options.onPaste(editor, files, html) === false) {
            return false;
          }
          event.preventDefault();
          return true;
        },
        handleDrop: (view, event, _slice, moved) => {
          if (!options.onDrop || moved) {
            return false;
          }
          const files = allowedFiles(event.dataTransfer?.files, options);
          if (files.length === 0) {
            return false;
          }
          const pos =
            view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ??
            view.state.selection.from;
          if (options.onDrop(editor, files, pos) === false) {
            return false;
          }
          event.preventDefault();
          return true;
        }
      }
    })
  ]
});
