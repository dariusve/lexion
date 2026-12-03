import { describe, expect, test, vi } from "vitest";
import { DOMSerializer } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";

import { Extension, LexionEditor, flattenExtensions, type JSONDocument } from "@lexion-rte/core";
import {
  BaseKeymap,
  Bold,
  History,
  Link,
  StarterKit,
  starterKitCommandNames,
  starterKitExtension,
  starterKitSchema
} from "@lexion-rte/starter-kit";

const textDoc = (text: string): JSONDocument => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }]
});

const selectAll = (editor: LexionEditor): void => {
  const { doc } = editor.state;
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(doc, 1, doc.firstChild!.nodeSize - 1))
  );
};

const html = (editor: LexionEditor): string => {
  const container = document.createElement("div");
  container.appendChild(
    DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.doc.content)
  );
  return container.innerHTML;
};

describe("StarterKit bundle", () => {
  test("is the default starterKitExtension and registers every part", () => {
    expect(starterKitExtension).toBe(StarterKit);
    const keys = flattenExtensions([StarterKit]).map((extension) => extension.key);
    expect(keys).toEqual([
      "starter-kit",
      "history",
      "listKeymap",
      "paragraph",
      "blockquote",
      "horizontal_rule",
      "heading",
      "code_block",
      "image",
      "ordered_list",
      "bullet_list",
      "list_item",
      "link",
      "em",
      "strong",
      "code",
      "strike",
      "underline",
      "hardBreak",
      "baseKeymap",
      "gapcursor",
      "dropcursor",
      "trailingNode",
      "pasteCleanup"
    ]);
  });

  test("keeps the original mark order, so JSON mark order is unchanged", () => {
    expect(Object.keys(starterKitSchema.marks)).toEqual([
      "link",
      "em",
      "strong",
      "code",
      "strike",
      "underline"
    ]);
  });

  test("runs baseKeymap after the other key bindings", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const plugins = editor.state.plugins;
    const keys = plugins.map((plugin) =>
      (plugin as unknown as { key: string }).key.replace(/\$\d*$/, "")
    );
    // Core's internal plugin first, then History (its key bindings, then the history plugin).
    expect(keys.slice(0, 3)).toEqual(["lexion-core", "plugin", "history"]);
    // Core's paste plugin is always last. Before it, the gap cursor plugin comes after
    // baseKeymap; both sit at the end.
    expect((plugins.at(-1) as unknown as { key: string }).key).toMatch(/^lexion-before-paste/);
    const lastKeys = plugins
      .slice(-4, -1)
      .map((plugin) => (plugin as unknown as { key: string }).key.replace(/\$\d*$/, ""));
    expect(lastKeys).toEqual(["plugin", "plugin", "starter-kit-trailing-node"]);
    editor.destroy();
  });

  test("configure() can leave parts out", () => {
    const editor = new LexionEditor({
      extensions: [StarterKit.configure({ strike: false, underline: false, codeBlock: false })]
    });
    expect(editor.schema.marks["strike"]).toBeUndefined();
    expect(editor.schema.marks["underline"]).toBeUndefined();
    expect(editor.schema.nodes["code_block"]).toBeUndefined();
    expect(editor.can(starterKitCommandNames.toggleStrike)).toBe(false);
    expect(() => editor.execute(starterKitCommandNames.toggleCodeBlock)).toThrow("Unknown command");
    expect(editor.can(starterKitCommandNames.toggleBold)).toBe(true);
    editor.destroy();
  });

  test("configure() passes options to parts: heading levels", () => {
    const editor = new LexionEditor({
      doc: textDoc("Title"),
      extensions: [StarterKit.configure({ heading: { levels: [1, 2] } })]
    });
    expect(editor.execute(starterKitCommandNames.toggleHeading, 3)).toBe(false);
    expect(editor.execute(starterKitCommandNames.toggleHeading, 2)).toBe(true);
    expect(editor.getJSON()).toMatchObject({
      content: [{ type: "heading", attrs: { level: 2 } }, { type: "paragraph" }]
    });
    editor.destroy();
  });

  test("configure() passes options to parts: HTMLAttributes", () => {
    const editor = new LexionEditor({
      doc: textDoc("Hi"),
      extensions: [
        StarterKit.configure({
          bold: { HTMLAttributes: { class: "fw-bold" } },
          blockquote: { HTMLAttributes: { class: "quote" } }
        })
      ]
    });
    selectAll(editor);
    editor.execute(starterKitCommandNames.toggleBold);
    editor.execute(starterKitCommandNames.toggleBlockquote);
    expect(html(editor)).toContain(
      '<blockquote class="quote"><p><strong class="fw-bold">Hi</strong></p></blockquote>'
    );
    editor.destroy();
  });

  test("configure() passes options to parts: link protocols", () => {
    const defaultEditor = new LexionEditor({ doc: textDoc("file"), extensions: [StarterKit] });
    selectAll(defaultEditor);
    expect(defaultEditor.execute(starterKitCommandNames.setLink, { href: "ftp://host/f" })).toBe(
      false
    );
    defaultEditor.destroy();

    const editor = new LexionEditor({
      doc: textDoc("file"),
      extensions: [StarterKit.configure({ link: { protocols: ["https:", "ftp:"] } })]
    });
    selectAll(editor);
    expect(editor.execute(starterKitCommandNames.setLink, { href: "ftp://host/f" })).toBe(true);
    expect(html(editor)).toContain('<a href="ftp://host/f">file</a>');
    editor.destroy();
  });

  test("removeExtension() on the bundle removes every part", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    editor.removeExtension("starter-kit");
    expect(editor.can(starterKitCommandNames.toggleBold)).toBe(false);
    expect(editor.can(starterKitCommandNames.undo)).toBe(false);
    // The schema is fixed at construction and keeps its types.
    expect(editor.schema.marks["strong"]).toBeDefined();
    editor.destroy();
  });
});

describe("individual starter-kit extensions", () => {
  test("work without the bundle", () => {
    const editor = new LexionEditor({
      doc: textDoc("Hi"),
      extensions: [History, Bold, BaseKeymap]
    });
    expect(Object.keys(editor.schema.marks)).toEqual(["strong"]);
    expect(editor.schema.nodes["heading"]).toBeUndefined();
    selectAll(editor);
    expect(editor.execute(starterKitCommandNames.toggleBold)).toBe(true);
    expect(editor.execute(starterKitCommandNames.undo)).toBe(true);
    expect(editor.getJSON()).toEqual(textDoc("Hi"));
    editor.destroy();
  });

  test("History options reach the history plugin", () => {
    const editor = new LexionEditor({
      doc: textDoc("a"),
      extensions: [History.configure({ depth: 1, newGroupDelay: 0 })]
    });
    const insert = (text: string): void =>
      editor.dispatchTransaction(
        editor.state.tr
          .insertText(text, 2)
          .setMeta("addToHistory", true)
          .setTime(Date.now() + 1e6)
      );
    insert("b");
    insert("c");
    expect(editor.execute(starterKitCommandNames.undo)).toBe(true);
    expect(editor.execute(starterKitCommandNames.undo)).toBe(false);
    editor.destroy();
  });

  test("Link can be configured on its own", () => {
    const MailOnly = Link.configure({ protocols: ["mailto:"] });
    expect(MailOnly.options.protocols).toEqual(["mailto:"]);
    expect(Link.options.protocols).toContain("https:");
  });
});

describe("nested extensions in core", () => {
  test("use() registers a bundle and rolls the whole bundle back on failure", () => {
    const destroyed = vi.fn();
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const Bundle = Extension.create({
      name: "bundle",
      addExtensions: () => [
        Extension.create({
          name: "ok-child",
          addCommands: () => ({ okChild: () => true }),
          onDestroy: () => destroyed("ok-child")
        }),
        Extension.create({
          name: "bad-child",
          onCreate: () => {
            throw new Error("boom");
          },
          onDestroy: () => destroyed("bad-child")
        })
      ]
    });

    expect(() => editor.use(Bundle)).toThrow("boom");
    expect(destroyed.mock.calls.map(([name]) => name as string)).toEqual(["bad-child", "ok-child"]);
    expect(editor.can("okChild")).toBe(false);
    // Nothing is left registered, so it can be retried with a fixed bundle.
    editor.use(Extension.create({ name: "bundle" }));
    editor.destroy();
  });

  test("use() rejects a bundle whose children contribute schema", () => {
    const editor = new LexionEditor({ extensions: [History] });
    expect(() =>
      editor.use(Extension.create({ name: "with-bold", addExtensions: () => [Bold] }))
    ).toThrow('Extension "strong" provides a schema or schema specs');
    editor.destroy();
  });
});
