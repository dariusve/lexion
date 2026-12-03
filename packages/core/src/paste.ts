import { DOMParser as ProseMirrorDOMParser } from "prosemirror-model";
import {
  Plugin,
  PluginKey,
  type EditorState,
  type SelectionBookmark,
  type Transaction
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import type { LexionEditor } from "./editor.js";
import type { EditorCommandContext } from "./types.js";

/**
 * What the clipboard held when the paste happened. Browsers make `clipboardData` unreadable
 * once the paste event ends, so `beforePaste` hooks get this copy instead.
 */
export interface LexionClipboardSnapshot {
  /** `clipboardData.types`, in the browser's order (`"text/html"`, `"text/rtf"`, `"Files"`…). */
  readonly types: readonly string[];
  /** The string data of every type except `"Files"`, by type. */
  readonly data: Readonly<Record<string, string>>;
  /** Pasted files (images…): browser `File` objects. */
  readonly files: readonly LexionClipboardFile[];
}

/** The parts of a browser `File` a hook can rely on. */
export interface LexionClipboardFile {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The parts of a browser `DataTransfer` the snapshot reads (core has no DOM types). */
interface ClipboardDataLike {
  readonly types: ArrayLike<string>;
  getData(type: string): string;
  readonly files: ArrayLike<LexionClipboardFile>;
}

/** A DOM-like scope: the view's window, or `globalThis`. */
interface DOMScope {
  readonly ClipboardEvent?: new (type: string) => object;
  readonly Event?: new (type: string) => object;
  readonly DOMParser?: new () => {
    parseFromString(source: string, type: string): { readonly body: unknown };
  };
}

const scopeOf = (view: EditorView | null): DOMScope => {
  const dom = view?.dom as
    { readonly ownerDocument?: { readonly defaultView?: unknown } } | undefined;
  return (dom?.ownerDocument?.defaultView ?? globalThis) as DOMScope;
};

export interface LexionBeforePasteEvent {
  readonly editor: LexionEditor;
  readonly view: EditorView;
  readonly clipboard: LexionClipboardSnapshot;
  /**
   * HTML that will be pasted: the clipboard's `text/html` at first, then what an earlier hook
   * returned. `null` when there is none (the text is pasted instead).
   */
  readonly html: string | null;
  /** Plain text that will be pasted when there is no HTML. */
  readonly text: string | null;
  /** Aborted when the paste can no longer happen: the editor was destroyed or `setJSON()` ran. */
  readonly signal: AbortSignal;
}

/**
 * What a `beforePaste` hook returns:
 * - nothing: paste the content unchanged (or as the next hook returns it);
 * - `false`: cancel the paste;
 * - `{ html?, text? }`: replace the HTML and / or the text (`null` removes it).
 */
export type LexionBeforePasteResult =
  void | false | { readonly html?: string | null; readonly text?: string | null };

export type LexionBeforePasteHook = (
  event: LexionBeforePasteEvent
) => LexionBeforePasteResult | Promise<LexionBeforePasteResult>;

export interface LexionPasteErrorEvent {
  readonly editor: LexionEditor;
  /** What the hook threw or rejected with. The paste goes on without that hook's change. */
  readonly error: unknown;
}

export interface InsertContentOptions {
  /** `"html"` (default) or `"text"`. */
  readonly format?: "html" | "text";
  /**
   * Insert it as if the user pasted it: through `view.pasteHTML` / `view.pasteText`, so the
   * paste pipeline runs (`transformPastedHTML`, `handlePaste`, paste rules, the `"paste"`
   * `uiEvent`). Needs a mounted view. `beforePaste` hooks are not run: they are for
   * clipboard content.
   */
  readonly asPaste?: boolean;
}

interface PendingPaste {
  bookmark: SelectionBookmark;
  readonly controller: AbortController;
}

/** The parts of the editor the paste controller uses. */
export interface PasteHost {
  readonly editor: LexionEditor;
  readonly state: () => EditorState;
  readonly view: () => EditorView | null;
  readonly views: () => readonly EditorView[];
  readonly hooks: () => readonly LexionBeforePasteHook[];
  readonly dispatch: (transaction: Transaction) => void;
  readonly reportError: (error: unknown) => void;
}

/** A synthetic paste event (jsdom and older engines have no `ClipboardEvent`). */
const pasteEvent = (view: EditorView): ClipboardEvent | undefined => {
  const scope = scopeOf(view);
  const EventClass = scope.ClipboardEvent ?? scope.Event;
  return EventClass ? (new EventClass("paste") as ClipboardEvent) : undefined;
};

/** Tolerates partial clipboard objects (old engines, synthetic events). */
const snapshotOf = (data: Partial<ClipboardDataLike>): LexionClipboardSnapshot => {
  const types = Array.from(data.types ?? []);
  const strings: Record<string, string> = {};
  for (const type of types) {
    if (type !== "Files" && typeof data.getData === "function") {
      strings[type] = data.getData(type);
    }
  }
  return { types, data: strings, files: Array.from(data.files ?? []) };
};

interface PasteContent {
  html: string | null;
  text: string | null;
}

const isPromiseLike = (value: unknown): value is PromiseLike<LexionBeforePasteResult> =>
  typeof (value as { then?: unknown } | null)?.then === "function";

const applyResult = (content: PasteContent, result: LexionBeforePasteResult): void => {
  if (result && typeof result === "object") {
    if (result.html !== undefined) {
      content.html = result.html;
    }
    if (result.text !== undefined) {
      content.text = result.text;
    }
  }
};

/**
 * Runs `beforePaste` hooks around browser pastes and inserts content as a paste for
 * `insertContent`. Owned by the editor.
 */
export class PasteController {
  public readonly plugin: Plugin;
  private readonly pending = new Set<PendingPaste>();
  /** Above zero while this controller pastes itself, so its own pastes skip the hooks. */
  private depth = 0;

  public constructor(private readonly host: PasteHost) {
    this.plugin = new Plugin({
      key: new PluginKey("lexion-before-paste"),
      props: {
        handlePaste: (view, event) => this.handlePaste(view, event)
      }
    });
  }

  /** Keeps pending paste positions in step with the document. */
  public mapThrough(transaction: Transaction): void {
    if (transaction.docChanged) {
      for (const paste of this.pending) {
        paste.bookmark = paste.bookmark.map(transaction.mapping);
      }
    }
  }

  /** Drops pending pastes (the document was replaced, or the editor destroyed). */
  public abortAll(): void {
    for (const paste of this.pending) {
      paste.controller.abort();
    }
    this.pending.clear();
  }

  public insertContent(
    context: EditorCommandContext,
    content: unknown,
    options: InsertContentOptions = {}
  ): boolean {
    if (typeof content !== "string" || content === "") {
      return false;
    }
    const text = options.format === "text";
    if (options.asPaste === true) {
      const view = this.host.view();
      if (!view || !view.editable) {
        return false;
      }
      if (!context.dispatch) {
        return true;
      }
      return this.paste(view, text ? null : content, text ? content : null);
    }
    const { state } = context;
    if (text) {
      context.dispatch?.(state.tr.insertText(content).scrollIntoView());
      return true;
    }
    const scope = scopeOf(this.host.view());
    if (!scope.DOMParser) {
      return false;
    }
    if (!context.dispatch) {
      return true;
    }
    // An inert document: scripts do not run and images do not load while parsing.
    const { body } = new scope.DOMParser().parseFromString(content, "text/html");
    const slice = ProseMirrorDOMParser.fromSchema(state.schema).parseSlice(
      body as Parameters<ProseMirrorDOMParser["parseSlice"]>[0]
    );
    context.dispatch(state.tr.replaceSelection(slice).scrollIntoView());
    return true;
  }

  private paste(view: EditorView, html: string | null, text: string | null): boolean {
    this.depth += 1;
    try {
      return html !== null
        ? view.pasteHTML(html, pasteEvent(view))
        : text !== null
          ? view.pasteText(text, pasteEvent(view))
          : false;
    } finally {
      this.depth -= 1;
    }
  }

  private handlePaste(view: EditorView, event: ClipboardEvent): boolean {
    const data = (event as { readonly clipboardData?: ClipboardDataLike | null }).clipboardData;
    if (this.depth > 0 || !data) {
      return false;
    }
    const hooks = this.host.hooks();
    if (hooks.length === 0) {
      return false;
    }
    const clipboard = snapshotOf(data);
    // Shift held (Mod-Shift-V): ProseMirror pastes plain text, and so do the hooks.
    const plain = (view as { readonly input?: { readonly shiftKey?: boolean } }).input?.shiftKey;
    const html = plain === true ? null : clipboard.data["text/html"] || null;
    const text = clipboard.data["text/plain"] || null;
    if (html === null && text === null) {
      // Files only: left to the upload handlers.
      return false;
    }
    const content = { html, text };
    const paste: PendingPaste = {
      bookmark: this.host.state().selection.getBookmark(),
      controller: new AbortController()
    };
    const currentEvent = (): LexionBeforePasteEvent => ({
      editor: this.host.editor,
      view,
      clipboard,
      html: content.html,
      text: content.text,
      signal: paste.controller.signal
    });
    // Hooks that answer synchronously are handled synchronously; the paste only waits once
    // a hook returns a promise.
    for (let index = 0; index < hooks.length; index += 1) {
      let result: LexionBeforePasteResult | Promise<LexionBeforePasteResult>;
      try {
        result = hooks[index]!(currentEvent());
      } catch (error) {
        this.host.reportError(error);
        continue;
      }
      if (isPromiseLike(result)) {
        this.pending.add(paste);
        void this.finishAsync(view, paste, hooks.slice(index + 1), result, content, currentEvent);
        return true;
      }
      if (result === false) {
        return true;
      }
      applyResult(content, result);
    }
    if (content.html === html && content.text === text) {
      // Unchanged: ProseMirror pastes as usual.
      return false;
    }
    if (content.html !== null || content.text !== null) {
      this.paste(view, content.html, content.text);
    }
    return true;
  }

  private async finishAsync(
    view: EditorView,
    paste: PendingPaste,
    rest: readonly LexionBeforePasteHook[],
    first: PromiseLike<LexionBeforePasteResult>,
    content: PasteContent,
    event: () => LexionBeforePasteEvent
  ): Promise<void> {
    const { signal } = paste.controller;
    try {
      let next: PromiseLike<LexionBeforePasteResult> | null = first;
      let index = 0;
      while (next !== null) {
        let result: LexionBeforePasteResult;
        try {
          result = await next;
        } catch (error) {
          result = undefined;
          if (!signal.aborted) {
            this.host.reportError(error);
          }
        }
        if (signal.aborted || result === false) {
          return;
        }
        applyResult(content, result);
        next = null;
        while (next === null && index < rest.length) {
          try {
            const value = rest[index]!(event());
            index += 1;
            if (isPromiseLike(value)) {
              next = value;
            } else if (value === false) {
              return;
            } else {
              applyResult(content, value);
            }
          } catch (error) {
            index += 1;
            this.host.reportError(error);
          }
        }
      }
      if (signal.aborted || (content.html === null && content.text === null)) {
        return;
      }
      // The view the paste happened in, or the current one when it was unmounted.
      const target = this.host.views().includes(view) ? view : this.host.view();
      if (!target) {
        return;
      }
      const state = this.host.state();
      this.host.dispatch(state.tr.setSelection(paste.bookmark.resolve(state.doc)));
      this.paste(target, content.html, content.text);
    } finally {
      this.pending.delete(paste);
    }
  }
}
