import { afterEach, describe, expect, test, vi } from "vitest";
import { Fragment, Slice } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";

import {
  Extension,
  InputRule,
  LexionEditor,
  Node,
  markPasteRule,
  type JSONDocument,
  type LexionEditorEvents,
  type LexionExtension
} from "@lexion-rte/core";
import { Bold, Italic, StarterKit, starterKitCommandNames as cmd } from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const textDoc = (text: string): JSONDocument => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }]
});

// jsdom has no layout: give ranges empty rects so scrolling the selection into view works.
const emptyRect = (): DOMRect =>
  ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= emptyRect;

const controllers: LexionViewController[] = [];

const mount = (editor: LexionEditor): EditorView => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return controller.view;
};

afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const press = (view: EditorView, key: string, modifiers: KeyboardEventInit = {}): void => {
  view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...modifiers })
  );
};

const type = (view: EditorView, text: string): void => {
  for (const char of text) {
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (handler) =>
      handler(view, from, to, char, () => view.state.tr.insertText(char, from, to))
    );
    if (!handled) {
      view.dispatch(view.state.tr.insertText(char, from, to));
    }
  }
};

/** Pastes plain text at the cursor the way the view does (with the paste metadata). */
const pasteText = (view: EditorView, text: string): void => {
  const slice = new Slice(Fragment.from(view.state.schema.text(text)), 0, 0);
  view.dispatch(
    view.state.tr
      .replaceSelection(slice)
      .scrollIntoView()
      .setMeta("paste", true)
      .setMeta("uiEvent", "paste")
  );
};

const selectAll = (view: EditorView): void => {
  view.dispatch(
    view.state.tr.setSelection(
      TextSelection.create(view.state.doc, 1, view.state.doc.firstChild!.nodeSize - 1)
    )
  );
};

describe("keyboardShortcuts", () => {
  test("editor-based bindings run commands through the editor", () => {
    const Shout = Extension.create({
      name: "shout",
      addKeyboardShortcuts: ({ editor }) => ({
        "Mod-Shift-x": () => editor.chain().toggleBold().toggleItalic().run()
      })
    });
    const editor = new LexionEditor({ doc: textDoc("hi"), extensions: [StarterKit, Shout] });
    const view = mount(editor);
    selectAll(view);
    press(view, "x", { ctrlKey: true, shiftKey: true });
    expect(view.dom.querySelector("em strong, strong em")?.textContent).toBe("hi");
    expect(editor.isActive("strong")).toBe(true);
  });

  test("higher priority bindings win", () => {
    const calls: string[] = [];
    const bind = (name: string, priority?: number): LexionExtension => ({
      key: name,
      ...(priority === undefined ? {} : { priority }),
      keyboardShortcuts: () => ({
        "Mod-k": () => {
          calls.push(name);
          return true;
        }
      })
    });
    const editor = new LexionEditor({ extensions: [bind("low"), bind("high", 200)] });
    press(mount(editor), "k", { ctrlKey: true });
    expect(calls).toEqual(["high"]);
  });
});

describe("inputRules", () => {
  test("rules run while typing and Backspace undoes them (BaseKeymap)", () => {
    const Arrow = Extension.create({
      name: "arrow",
      addInputRules: () => [new InputRule(/->$/, "→")]
    });
    const editor = new LexionEditor({ doc: textDoc("a "), extensions: [StarterKit, Arrow] });
    const view = mount(editor);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
    type(view, "->");
    expect(editor.doc.textContent).toBe("a →");
    press(view, "Backspace");
    expect(editor.doc.textContent).toBe("a ->");
  });
});

describe("pasteRules / markPasteRule", () => {
  const BoldPaste = Extension.create({
    name: "bold-paste",
    addPasteRules: () => [markPasteRule({ find: /\*\*([^*]+)\*\*/, type: "strong" })]
  });
  const UrlPaste = Extension.create({
    name: "url-paste",
    addPasteRules: () => [
      markPasteRule({
        find: /https:\/\/\S+/,
        type: "link",
        getAttributes: (match) => ({ href: match[0] })
      })
    ]
  });

  test("marks matches in pasted text and strips delimiters", () => {
    const editor = new LexionEditor({
      doc: textDoc("x"),
      extensions: [StarterKit, BoldPaste, UrlPaste]
    });
    const view = mount(editor);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    pasteText(view, " see **this** at https://a.dev ok");

    expect(editor.doc.textContent).toBe("x see this at https://a.dev ok");
    const html = view.dom.innerHTML;
    expect(html).toContain("<strong>this</strong>");
    expect(html).toContain('<a href="https://a.dev">https://a.dev</a>');
  });

  test("ignores typed text and matches outside the pasted range", () => {
    // Without the starter kit's Markdown input rules, so typed `**` stays text.
    const editor = new LexionEditor({
      doc: textDoc("**old** "),
      extensions: [
        StarterKit.configure({ bold: false }),
        Bold.extend({ addInputRules: () => [] }),
        BoldPaste
      ]
    });
    const view = mount(editor);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 9)));
    type(view, "**typed**");
    pasteText(view, " plain");
    expect(editor.doc.textContent).toBe("**old** **typed** plain");
    expect(view.dom.querySelector("strong")).toBeNull();
  });

  test("the paste is one undo step together with its rules", () => {
    const editor = new LexionEditor({ doc: textDoc("x"), extensions: [StarterKit, BoldPaste] });
    const view = mount(editor);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    pasteText(view, " **b**");
    expect(editor.doc.textContent).toBe("x b");
    editor.commands.undo();
    expect(editor.doc.textContent).toBe("x");
  });
});

describe("nodeViews / addNodeView", () => {
  test("every mounted view uses the node view", () => {
    const created = vi.fn();
    const Callout = Node.create({
      name: "callout",
      spec: () => ({
        group: "block",
        content: "paragraph+",
        toDOM: () => ["aside", 0]
      }),
      addNodeView:
        ({ editor }) =>
        (): NodeView => {
          created(editor.isDestroyed);
          const dom = document.createElement("section");
          dom.className = "callout-view";
          const contentDOM = document.createElement("div");
          dom.appendChild(contentDOM);
          return { dom, contentDOM };
        }
    });
    const editor = new LexionEditor({
      extensions: [StarterKit, Callout],
      doc: {
        type: "doc",
        content: [
          {
            type: "callout",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Note" }] }]
          }
        ]
      }
    });
    const first = mount(editor);
    const second = mount(editor);
    expect(first.dom.querySelector("section.callout-view")?.textContent).toBe("Note");
    expect(second.dom.querySelector("section.callout-view")?.textContent).toBe("Note");
    expect(created).toHaveBeenCalledWith(false);
  });
});

describe("events", () => {
  test("transaction, selectionUpdate and update fire with handlers and extension hooks", () => {
    const hook = vi.fn();
    const Tracker = Extension.create({
      name: "tracker",
      onUpdate: ({ name }) => hook(`update:${name}`),
      onSelectionUpdate: () => hook("selectionUpdate"),
      onTransaction: () => hook("transaction")
    });
    const editor = new LexionEditor({ doc: textDoc("ab"), extensions: [StarterKit, Tracker] });
    const seen: string[] = [];
    editor.on("transaction", () => seen.push("transaction"));
    editor.on("selectionUpdate", () => seen.push("selectionUpdate"));
    const offUpdate = editor.on("update", ({ transaction }) =>
      seen.push(`update:${transaction === null ? "setJSON" : "tr"}`)
    );

    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 2)));
    expect(seen).toEqual(["transaction", "selectionUpdate"]);
    seen.length = 0;

    editor.dispatchTransaction(editor.state.tr.insertText("!", 2));
    expect(seen).toEqual(["transaction", "selectionUpdate", "update:tr"]);
    seen.length = 0;

    editor.setJSON(textDoc("new"));
    expect(seen).toContain("update:setJSON");
    seen.length = 0;

    offUpdate();
    editor.dispatchTransaction(editor.state.tr.insertText("?", 1));
    expect(seen).not.toContain("update:tr");
    expect(hook).toHaveBeenCalledWith("update:tracker");
    expect(hook).toHaveBeenCalledWith("selectionUpdate");
    expect(hook).toHaveBeenCalledWith("transaction");
    editor.destroy();
  });

  test("create fires after construction and destroy before teardown", async () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const created = vi.fn();
    const destroyed = vi.fn((payload: LexionEditorEvents["destroy"]) => payload.editor.isDestroyed);
    editor.on("create", created);
    editor.on("destroy", destroyed);
    await Promise.resolve();
    expect(created).toHaveBeenCalledTimes(1);
    editor.destroy();
    expect(destroyed).toHaveReturnedWith(false);
  });

  test("focus and blur come from mounted views", () => {
    const onFocus = vi.fn();
    const editor = new LexionEditor({
      extensions: [StarterKit, Extension.create({ name: "f", onFocus: () => onFocus() })]
    });
    const blurred = vi.fn();
    editor.on("blur", blurred);
    const view = mount(editor);
    expect(editor.isFocused).toBe(false);
    view.dom.dispatchEvent(new FocusEvent("focus"));
    expect(editor.isFocused).toBe(true);
    expect(onFocus).toHaveBeenCalledTimes(1);
    view.dom.dispatchEvent(new FocusEvent("blur"));
    expect(editor.isFocused).toBe(false);
    expect(blurred).toHaveBeenCalledTimes(1);
  });
});

describe("view and focus()", () => {
  test("view is the most recently mounted view, null when none", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    expect(editor.view).toBeNull();
    expect(editor.can().focus()).toBe(false);
    const first = mount(editor);
    const second = mount(editor);
    expect(editor.view).toBe(second);
    controllers.pop()!.destroy();
    expect(editor.view).toBe(first);
  });

  test("focus() moves the cursor and focuses the view, also inside a chain", () => {
    const editor = new LexionEditor({ doc: textDoc("hello"), extensions: [StarterKit] });
    const view = mount(editor);
    const focusSpy = vi.spyOn(view, "focus");

    expect(editor.commands.focus("end")).toBe(true);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(editor.state.selection.from).toBe(editor.doc.content.size - 1);

    expect(editor.commands.focus(1)).toBe(true);
    expect(editor.state.selection.from).toBe(1);

    editor.chain().focus("all").toggleBold().run();
    expect(editor.getJSON()["content"]).toContainEqual({
      type: "paragraph",
      content: [{ type: "text", text: "hello", marks: [{ type: "strong" }] }]
    });
    expect(focusSpy).toHaveBeenCalledTimes(3);
  });
});

describe("factory hooks", () => {
  test("receive name, options and storage", () => {
    const seen = vi.fn();
    const Probe = Extension.create<{ key: string }, { hits: number }>({
      name: "probe",
      addOptions: () => ({ key: "Mod-j" }),
      addStorage: () => ({ hits: 0 }),
      addKeyboardShortcuts: ({ options, storage, name }) => {
        seen(name, storage.hits);
        return {
          [options.key]: () => {
            storage.hits += 1;
            return true;
          }
        };
      }
    });
    const editor = new LexionEditor({ extensions: [Probe.configure({ key: "Mod-u" })] });
    const view = mount(editor);
    press(view, "u", { ctrlKey: true });
    expect(seen).toHaveBeenCalledWith("probe", 0);
    expect(Probe.storageOf(editor).hits).toBe(1);
  });

  test("starter-kit marks still bind their shortcuts through the hook", () => {
    const editor = new LexionEditor({ doc: textDoc("hi"), extensions: [Bold, Italic] });
    expect(Bold.keyboardShortcuts).toBeDefined();
    const view = mount(editor);
    selectAll(view);
    press(view, "i", { ctrlKey: true });
    expect(editor.isActive("em")).toBe(true);
    expect(editor.can(cmd.toggleBold)).toBe(true);
  });
});
