import { afterEach, describe, expect, test } from "vitest";
import { Plugin, TextSelection } from "prosemirror-state";

import {
  Extension,
  LexionEditor,
  type LexionBeforePasteEvent,
  type LexionBeforePasteHook,
  type LexionEditorOptions,
  type LexionExtension
} from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const kit: LexionExtension[] = [StarterKit.configure({ trailingNode: false })];

const setup = (
  html = "<p>ab</p>",
  options: Omit<LexionEditorOptions, "extensions"> & {
    readonly extensions?: LexionExtension[];
    readonly mount?: boolean;
  } = {}
): { editor: LexionEditor; web: LexionWebEditor | null } => {
  const { mount = true, extensions = [], ...rest } = options;
  const editor = new LexionEditor({ ...rest, extensions: [...kit, ...extensions] });
  fromHTML(editor, html);
  let web: LexionWebEditor | null = null;
  if (mount) {
    const element = document.createElement("div");
    document.body.appendChild(element);
    web = createLexionWebEditor({ element, editor });
  }
  cleanups.push(() => {
    web?.destroy();
    if (!editor.isDestroyed) editor.destroy();
  });
  return { editor, web };
};

/** Puts the cursor at `pos`. */
const cursor = (editor: LexionEditor, pos: number): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos))
  );
};

/** Dispatches a browser-like paste event on the view with the given clipboard data. */
const paste = (
  editor: LexionEditor,
  data: Readonly<Record<string, string>>,
  files: readonly unknown[] = []
): Event => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const types = [...Object.keys(data), ...(files.length > 0 ? ["Files"] : [])];
  Object.defineProperty(event, "clipboardData", {
    value: { types, getData: (type: string) => data[type] ?? "", files }
  });
  editor.view?.dom.dispatchEvent(event);
  return event;
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const flush = async (): Promise<void> => {
  for (let index = 0; index < 5; index += 1) await Promise.resolve();
};

describe("insertContent", () => {
  test("inserts parsed HTML at the selection, without a view", () => {
    const { editor } = setup("<p>ab</p>", { mount: false });
    cursor(editor, 2);
    expect(editor.execute("insertContent", "<strong>X</strong>")).toBe(true);
    expect(toHTML(editor)).toBe("<p>a<strong>X</strong>b</p>");
    expect(editor.execute("insertContent", "<p>one</p><p>two</p>")).toBe(true);
    expect(editor.state.doc.childCount).toBe(2);
  });

  test("inserts text with format: text, and refuses empty or non-string content", () => {
    const { editor } = setup("<p>ab</p>", { mount: false });
    cursor(editor, 2);
    expect(editor.execute("insertContent", "<b>x</b>", { format: "text" })).toBe(true);
    expect(editor.state.doc.textContent).toBe("a<b>x</b>b");
    expect(editor.can("insertContent", "")).toBe(false);
    expect(editor.can("insertContent", 3 as never)).toBe(false);
  });

  test("never runs scripts or event handlers in the HTML", () => {
    const { editor } = setup("<p>ab</p>", { mount: false });
    const win = window as unknown as { pwned?: boolean };
    editor.execute(
      "insertContent",
      '<img src="x" onerror="window.pwned = true"><script>window.pwned = true</script>'
    );
    expect(win.pwned).toBeUndefined();
  });

  test("asPaste runs the view's paste pipeline", () => {
    const seen: string[] = [];
    const transforms = Extension.create({
      name: "transforms",
      addEditorPlugins: () => [
        new Plugin({
          props: {
            transformPastedHTML: (html) => {
              seen.push(html);
              return html.replace("draft", "final");
            }
          }
        })
      ]
    });
    const { editor } = setup("<p>ab</p>", { extensions: [transforms] });
    const events: unknown[] = [];
    editor.on("transaction", ({ transaction }) => events.push(transaction.getMeta("uiEvent")));
    cursor(editor, 2);
    expect(editor.execute("insertContent", "<em>draft</em>", { asPaste: true })).toBe(true);
    expect(seen).toEqual(["<em>draft</em>"]);
    expect(toHTML(editor)).toBe("<p>a<em>final</em>b</p>");
    expect(events).toContain("paste");

    expect(editor.execute("insertContent", "plain", { asPaste: true, format: "text" })).toBe(true);
    expect(editor.state.doc.textContent).toContain("plain");
  });

  test("asPaste needs an editable mounted view", () => {
    const { editor } = setup("<p>ab</p>", { mount: false });
    expect(editor.can("insertContent", "<p>x</p>", { asPaste: true })).toBe(false);
    const mounted = setup();
    expect(mounted.editor.can("insertContent", "<p>x</p>", { asPaste: true })).toBe(true);
    mounted.web?.setReadOnly(true);
    expect(mounted.editor.can("insertContent", "<p>x</p>", { asPaste: true })).toBe(false);
  });
});

describe("beforePaste", () => {
  test("without hooks, pastes go through ProseMirror unchanged", () => {
    const { editor } = setup();
    cursor(editor, 2);
    paste(editor, { "text/html": "<strong>X</strong>", "text/plain": "X" });
    expect(toHTML(editor)).toBe("<p>a<strong>X</strong>b</p>");
  });

  test("synchronous hooks paste right away; hooks that change nothing leave the paste to ProseMirror", () => {
    const replacing = setup("<p>ab</p>", { beforePaste: ({ html }) => ({ html: `${html}!` }) });
    cursor(replacing.editor, 2);
    paste(replacing.editor, { "text/html": "<em>X</em>" });
    expect(toHTML(replacing.editor)).toBe("<p>a<em>X</em>!b</p>");

    let seen = 0;
    const idle = setup("<p>ab</p>", {
      beforePaste: () => {
        seen += 1;
      }
    });
    cursor(idle.editor, 2);
    const event = paste(idle.editor, { "text/html": "<strong>X</strong>" });
    expect(seen).toBe(1);
    expect(event.defaultPrevented).toBe(true);
    expect(toHTML(idle.editor)).toBe("<p>a<strong>X</strong>b</p>");
  });

  test("gets a clipboard snapshot, waits for an async hook and pastes its HTML", async () => {
    const gate = deferred<void>();
    const calls: LexionBeforePasteEvent[] = [];
    const { editor } = setup("<p>ab</p>", {
      beforePaste: async (event) => {
        calls.push(event);
        await gate.promise;
        return { html: event.html?.replace("X", "Y") ?? null };
      }
    });
    cursor(editor, 2);
    const event = paste(editor, {
      "text/html": "<strong>X</strong>",
      "text/plain": "X",
      "text/rtf": "{\\rtf1 X}"
    });
    expect(event.defaultPrevented).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.clipboard.types).toEqual(["text/html", "text/plain", "text/rtf"]);
    expect(calls[0]?.clipboard.data["text/rtf"]).toBe("{\\rtf1 X}");
    expect(calls[0]?.html).toBe("<strong>X</strong>");
    expect(calls[0]?.text).toBe("X");
    // Nothing pasted until the hook settles.
    expect(toHTML(editor)).toBe("<p>ab</p>");

    gate.resolve();
    await flush();
    expect(toHTML(editor)).toBe("<p>a<strong>Y</strong>b</p>");
  });

  test("pastes at the original position even when the document changed meanwhile", async () => {
    const gate = deferred<void>();
    const { editor } = setup("<p>ab</p>", {
      beforePaste: async () => {
        await gate.promise;
      }
    });
    cursor(editor, 2);
    paste(editor, { "text/html": "<em>X</em>" });
    // The user types at the start and moves the cursor to the end while the hook runs.
    editor.dispatchTransaction(editor.state.tr.insertText("123", 1));
    cursor(editor, editor.state.doc.content.size - 1);
    gate.resolve();
    await flush();
    expect(toHTML(editor)).toBe("<p>123a<em>X</em>b</p>");
  });

  test("false cancels the paste; null HTML pastes the text", async () => {
    const cancel = setup("<p>ab</p>", { beforePaste: () => false });
    cursor(cancel.editor, 2);
    paste(cancel.editor, { "text/html": "<em>X</em>", "text/plain": "X" });
    await flush();
    expect(toHTML(cancel.editor)).toBe("<p>ab</p>");

    const textOnly = setup("<p>ab</p>", { beforePaste: () => ({ html: null }) });
    cursor(textOnly.editor, 2);
    paste(textOnly.editor, { "text/html": "<em>X</em>", "text/plain": "X" });
    await flush();
    expect(toHTML(textOnly.editor)).toBe("<p>aXb</p>");
  });

  test("a paste with Shift held pastes plain text", async () => {
    const seen: (string | null)[] = [];
    const { editor } = setup("<p>ab</p>", { beforePaste: (event) => void seen.push(event.html) });
    cursor(editor, 2);
    editor.view?.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Shift", keyCode: 16, shiftKey: true, bubbles: true })
    );
    paste(editor, { "text/html": "<em>X</em>", "text/plain": "X" });
    await flush();
    expect(seen).toEqual([null]);
    expect(toHTML(editor)).toBe("<p>aXb</p>");
  });

  test("extension hooks run in priority order before the option, each seeing the last result", async () => {
    const order: string[] = [];
    const hook =
      (name: string): LexionBeforePasteHook =>
      (event) => {
        order.push(`${name}:${event.html ?? ""}`);
        return { html: `${event.html ?? ""}${name}` };
      };
    const low = Extension.create({
      name: "low",
      priority: 10,
      beforePaste: (event) => hook("L")(event)
    });
    const withStorage = Extension.create<{ suffix: string }, { calls: number }>({
      name: "high",
      priority: 200,
      addOptions: () => ({ suffix: "H" }),
      addStorage: () => ({ calls: 0 }),
      beforePaste: ({ options, storage, ...event }) => {
        storage.calls += 1;
        return hook(options.suffix)(event);
      }
    });
    const { editor } = setup("<p></p>", {
      extensions: [low, withStorage],
      beforePaste: hook("O")
    });
    cursor(editor, 1);
    paste(editor, { "text/html": "x" });
    await flush();
    expect(order).toEqual(["H:x", "L:xH", "O:xHL"]);
    expect(editor.state.doc.textContent).toBe("xHLO");
    expect((editor.storage as Record<string, { calls: number }>)["high"]?.calls).toBe(1);
  });

  test("a failing hook is reported and skipped", async () => {
    const { editor } = setup("<p>ab</p>", {
      beforePaste: () => {
        throw new Error("boom");
      }
    });
    const errors: unknown[] = [];
    editor.on("pasteError", ({ error }) => errors.push(error));
    cursor(editor, 2);
    paste(editor, { "text/html": "<em>X</em>" });
    await flush();
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).message).toBe("boom");
    expect(toHTML(editor)).toBe("<p>a<em>X</em>b</p>");
  });

  test("setJSON aborts a pending paste", async () => {
    const gate = deferred<void>();
    let signal: AbortSignal | null = null;
    const { editor } = setup("<p>ab</p>", {
      beforePaste: async (event) => {
        signal = event.signal;
        await gate.promise;
      }
    });
    cursor(editor, 2);
    paste(editor, { "text/html": "<em>X</em>" });
    fromHTML(editor, "<p>new</p>");
    expect((signal as AbortSignal | null)?.aborted).toBe(true);
    gate.resolve();
    await flush();
    expect(toHTML(editor)).toBe("<p>new</p>");
  });

  test("files without HTML or text are left to other handlers", () => {
    let called = false;
    const { editor } = setup("<p>ab</p>", {
      beforePaste: () => {
        called = true;
      }
    });
    cursor(editor, 2);
    const event = paste(editor, {}, [{ name: "a.png", type: "image/png", size: 1 }]);
    expect(called).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });

  test("insertContent asPaste does not run the hooks", () => {
    let called = false;
    const { editor } = setup("<p>ab</p>", {
      beforePaste: () => {
        called = true;
      }
    });
    cursor(editor, 2);
    editor.execute("insertContent", "<em>X</em>", { asPaste: true });
    expect(called).toBe(false);
    expect(toHTML(editor)).toBe("<p>a<em>X</em>b</p>");
  });
});
