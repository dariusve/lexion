import { describe, expect, test, vi } from "vitest";
import { undoDepth } from "prosemirror-history";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";

import {
  LEXION_INIT_META,
  LexionEditor,
  parseJSONDocument,
  type JSONDocument,
  type LexionExtension
} from "@lexion-rte/core";
import {
  createStarterKitSchema,
  starterKitCommandNames as cmd,
  starterKitExtension
} from "@lexion-rte/starter-kit";

import { createDoc } from "../helpers/documents.js";

const headingOnlyDoc: JSONDocument = {
  type: "doc",
  content: [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] }]
};

const invalidDoc: JSONDocument = {
  type: "doc",
  content: [{ type: "text", text: "text directly in doc" }]
};

const lastBlockType = (editor: LexionEditor): string | undefined => editor.doc.lastChild?.type.name;

describe("trailing paragraph", () => {
  test("is applied at construction without an undo step", () => {
    const editor = new LexionEditor({ doc: headingOnlyDoc, extensions: [starterKitExtension] });

    expect(lastBlockType(editor)).toBe("paragraph");
    expect(undoDepth(editor.state)).toBe(0);
    expect(editor.can(cmd.undo)).toBe(false);
    editor.destroy();
  });

  test("is applied right after setJSON(), without an undo step", () => {
    const editor = new LexionEditor({ doc: createDoc("x"), extensions: [starterKitExtension] });

    editor.setJSON(headingOnlyDoc);
    const afterSetJSON = editor.getJSON();

    expect(lastBlockType(editor)).toBe("paragraph");
    expect(undoDepth(editor.state)).toBe(0);

    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2))
    );
    expect(editor.getJSON()).toEqual(afterSetJSON);
    editor.destroy();
  });

  test("is never recorded in history after an edit", () => {
    const editor = new LexionEditor({ doc: createDoc("hello"), extensions: [starterKitExtension] });
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2))
    );

    expect(editor.execute(cmd.toggleHeading, 2)).toBe(true);
    expect(lastBlockType(editor)).toBe("paragraph");
    expect(undoDepth(editor.state)).toBe(1);

    expect(editor.execute(cmd.undo)).toBe(true);
    expect(undoDepth(editor.state)).toBe(0);
    expect(editor.doc.firstChild?.type.name).toBe("paragraph");
    editor.destroy();
  });

  test("setJSON emits one update that already contains the normalized document", () => {
    const editor = new LexionEditor({ doc: createDoc("x"), extensions: [starterKitExtension] });
    const events: { source: string; last: string | undefined }[] = [];
    editor.subscribe((event) =>
      events.push({ source: event.source, last: event.state.doc.lastChild?.type.name })
    );

    editor.setJSON(headingOnlyDoc);

    expect(events).toEqual([{ source: "setJSON", last: "paragraph" }]);
    editor.destroy();
  });

  test("core tags the init transaction so other plugins can react to it", () => {
    const seen: unknown[] = [];
    const watcher: LexionExtension = {
      key: "watcher",
      editorPlugins: () => [
        new Plugin({
          appendTransaction: (transactions) => {
            for (const transaction of transactions) {
              seen.push(transaction.getMeta(LEXION_INIT_META));
              seen.push(transaction.getMeta("addToHistory"));
            }
            return null;
          }
        })
      ]
    };
    const editor = new LexionEditor({ extensions: [watcher] });
    expect(seen).toEqual([true, false]);

    editor.setJSON(editor.getJSON());
    expect(seen).toEqual([true, false, true, false]);
    editor.destroy();
  });
});

describe("document validation", () => {
  test("parseJSONDocument rejects invalid content with a clear message", () => {
    const schema = createStarterKitSchema();
    expect(() => parseJSONDocument(schema, invalidDoc)).toThrow(/^Invalid document: /);
    expect(() => parseJSONDocument(schema, { type: "nope" })).toThrow(/^Invalid document: /);
    expect(() =>
      parseJSONDocument(schema, { type: "paragraph", content: [{ type: "text", text: "x" }] })
    ).toThrow(/^Invalid document: expected a "doc"/);
    expect(parseJSONDocument(schema, createDoc("ok")).textContent).toBe("ok");
  });

  test("the constructor rejects an invalid doc option", () => {
    expect(() => new LexionEditor({ doc: invalidDoc, extensions: [starterKitExtension] })).toThrow(
      /^Invalid document: /
    );
  });

  test("setJSON rejects an invalid doc and leaves the state unchanged", () => {
    const editor = new LexionEditor({ doc: createDoc("keep"), extensions: [starterKitExtension] });
    const listener = vi.fn();
    editor.subscribe(listener);
    const before = editor.state;

    expect(() => editor.setJSON(invalidDoc)).toThrow(/^Invalid document: /);

    expect(editor.state).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    editor.destroy();
  });
});

describe("extension changes keep the editor state", () => {
  const typeText = (editor: LexionEditor, text: string): void => {
    editor.dispatchTransaction(editor.state.tr.insertText(text, editor.state.selection.from));
  };

  test("undo history and selection survive use() and removeExtension()", () => {
    const editor = new LexionEditor({ doc: createDoc("abc"), extensions: [starterKitExtension] });
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 4))
    );
    typeText(editor, "!");
    expect(undoDepth(editor.state)).toBe(1);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2, 3))
    );

    editor.use({ key: "noop" });
    expect(undoDepth(editor.state)).toBe(1);
    expect([editor.state.selection.from, editor.state.selection.to]).toEqual([2, 3]);

    editor.removeExtension("noop");
    expect(undoDepth(editor.state)).toBe(1);
    expect([editor.state.selection.from, editor.state.selection.to]).toEqual([2, 3]);

    expect(editor.execute(cmd.undo)).toBe(true);
    expect(editor.doc.textContent).toBe("abc");
    editor.destroy();
  });

  test("plugin state of unkeyed plugins survives other extensions changing", () => {
    let created = 0;
    const counter: LexionExtension = {
      key: "counter",
      editorPlugins: () => {
        created += 1;
        return [
          new Plugin<number>({
            state: {
              init: () => 0,
              apply: (transaction, value) => (transaction.docChanged ? value + 1 : value)
            }
          })
        ];
      }
    };
    const editor = new LexionEditor({ doc: createDoc("a"), extensions: [counter] });
    // plugins[0] is core's internal plugin.
    const plugin = editor.state.plugins[1];
    editor.dispatchTransaction(editor.state.tr.insertText("b", 1));
    expect(plugin?.getState(editor.state)).toBe(1);

    editor.use({ key: "other" });
    editor.removeExtension("other");

    expect(created).toBe(1);
    expect(editor.state.plugins[1]).toBe(plugin);
    expect(plugin?.getState(editor.state)).toBe(1);
    editor.destroy();
  });

  test("plugins are added on use() and dropped on removeExtension()", () => {
    const key = new PluginKey("late");
    const editor = new LexionEditor({ doc: createDoc("a"), extensions: [starterKitExtension] });

    editor.use({ key: "late", editorPlugins: () => [new Plugin({ key })] });
    expect(key.get(editor.state)).toBeDefined();

    editor.removeExtension("late");
    expect(key.get(editor.state)).toBeUndefined();
    editor.destroy();
  });

  test("calls onDestroy and rolls back when onCreate throws", () => {
    const editor = new LexionEditor({ doc: createDoc("a"), extensions: [starterKitExtension] });
    const before = editor.state;
    const onDestroy = vi.fn();
    const broken: LexionExtension = {
      key: "broken",
      commands: () => ({ brokenCommand: () => true }),
      editorPlugins: () => [new Plugin({ key: new PluginKey("broken") })],
      onCreate: () => {
        throw new Error("boom");
      },
      onDestroy
    };

    expect(() => editor.use(broken)).toThrow("boom");

    expect(onDestroy).toHaveBeenCalledTimes(1);
    expect(editor.state).toBe(before);
    expect(editor.can("brokenCommand")).toBe(false);
    // The key is free again.
    expect(() => editor.use({ key: "broken" })).not.toThrow();
    editor.destroy();
  });

  test("reports the onCreate error even if onDestroy throws too", () => {
    const editor = new LexionEditor();
    expect(() =>
      editor.use({
        key: "double-fault",
        onCreate: () => {
          throw new Error("create failed");
        },
        onDestroy: () => {
          throw new Error("destroy failed");
        }
      })
    ).toThrow("create failed");
    editor.destroy();
  });
});

describe("editor.can()", () => {
  const cases: [string, readonly unknown[]][] = [
    [cmd.toggleBold, []],
    [cmd.toggleHeading, [2]],
    [cmd.toggleHeading, [9]],
    [cmd.setParagraph, []],
    [cmd.toggleBlockquote, []],
    [cmd.toggleCodeBlock, []],
    [cmd.wrapBulletList, []],
    [cmd.liftListItem, []],
    [cmd.sinkListItem, []],
    [cmd.setLink, [{ href: "https://example.com" }]],
    [cmd.setLink, [{ href: "javascript:alert(1)" }]],
    [cmd.unsetLink, []],
    [cmd.insertHorizontalRule, []],
    [cmd.insertHardBreak, []],
    [cmd.undo, []],
    [cmd.redo, []]
  ];

  test.each(cases)("can(%s) matches execute() and never changes state", (command, args) => {
    for (const [from, to] of [
      [2, 2],
      [1, 4]
    ] as const) {
      const editor = new LexionEditor({
        doc: createDoc("hello"),
        extensions: [starterKitExtension]
      });
      editor.dispatchTransaction(
        editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))
      );
      const listener = vi.fn();
      editor.subscribe(listener);
      const before = editor.state;

      const possible = editor.can(command, ...args);
      expect(editor.state).toBe(before);
      expect(listener).not.toHaveBeenCalled();

      expect(editor.execute(command, ...args)).toBe(possible);
      editor.destroy();
    }
  });

  test("returns false for unknown commands instead of throwing", () => {
    const editor = new LexionEditor();
    expect(editor.can("doesNotExist")).toBe(false);
    expect(() => editor.execute("doesNotExist")).toThrow(/Unknown command/);
    editor.destroy();
  });

  test("passes no dispatch to the handler", () => {
    const handler = vi.fn(() => true);
    const editor = new LexionEditor({ commands: { probe: handler } });

    expect(editor.can("probe", 1, "two")).toBe(true);
    expect(handler).toHaveBeenCalledWith(
      expect.not.objectContaining({ dispatch: expect.anything() }),
      1,
      "two"
    );
    editor.destroy();
  });

  test("throws on a destroyed editor", () => {
    const editor = new LexionEditor();
    editor.destroy();
    expect(() => editor.can("anything")).toThrow(/destroyed/);
  });
});
