import { describe, expect, test, vi } from "vitest";
import { DOMParser as SchemaDOMParser, DOMSerializer } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";

import { Extension, LexionEditor, Mark, Node, composeSchema } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";

interface CalloutOptions {
  tone: string;
  HTMLAttributes: { class: string; "data-x"?: string };
}

const Callout = Node.create<CalloutOptions>({
  name: "callout",
  addOptions: () => ({ tone: "info", HTMLAttributes: { class: "callout" } }),
  spec: ({ options }) => ({
    group: "block",
    content: "paragraph+",
    attrs: { tone: { default: options.tone } },
    parseDOM: [{ tag: "aside" }],
    toDOM: (node) => ["aside", { ...options.HTMLAttributes, "data-tone": node.attrs["tone"] }, 0]
  }),
  addCommands: ({ name, schema }) => ({
    insertCallout: ({ state, dispatch }) => {
      const node = schema.nodes[name]!.createAndFill();
      if (!node) return false;
      dispatch?.(state.tr.replaceSelectionWith(node));
      return true;
    }
  })
});

const Highlight = Mark.create({
  name: "highlight",
  spec: () => ({ parseDOM: [{ tag: "mark" }], toDOM: () => ["mark", 0] })
});

const serialize = (editor: LexionEditor): string => {
  const container = document.createElement("div");
  container.appendChild(
    DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.doc.content)
  );
  return container.innerHTML;
};

describe("Node / Mark / Extension factories", () => {
  test("Node.create and Mark.create contribute schema specs keyed by name", () => {
    expect(Callout.key).toBe("callout");
    expect(Object.keys(Callout.nodes ?? {})).toEqual(["callout"]);
    expect(Object.keys(Highlight.marks ?? {})).toEqual(["highlight"]);

    const editor = new LexionEditor({ extensions: [starterKitExtension, Callout, Highlight] });
    expect(editor.schema.nodes["callout"]?.spec.attrs?.["tone"]?.default).toBe("info");
    expect(editor.execute("insertCallout")).toBe(true);
    expect(editor.getJSON()["content"]).toContainEqual(
      expect.objectContaining({ type: "callout", attrs: { tone: "info" } })
    );
    editor.destroy();
  });

  test("configure() deep-merges options and returns a new definition", () => {
    const warning = Callout.configure({ tone: "warning", HTMLAttributes: { "data-x": "1" } });
    expect(warning).not.toBe(Callout);
    expect(Callout.options.tone).toBe("info");
    expect(warning.options).toEqual({
      tone: "warning",
      HTMLAttributes: { class: "callout", "data-x": "1" }
    });
    expect(warning.configure({ tone: "error" }).options.HTMLAttributes["data-x"]).toBe("1");

    const editor = new LexionEditor({ extensions: [starterKitExtension, warning] });
    editor.execute("insertCallout");
    expect(serialize(editor)).toContain('<aside class="callout" data-x="1" data-tone="warning">');
    editor.destroy();
  });

  test("extend() overrides hooks, can call parent, and inherits the rest", () => {
    const Aside = Callout.extend({
      name: "aside_note",
      addOptions: ({ parent }) => ({ ...parent!(), tone: "note" }),
      spec: ({ parent }) => ({ ...parent!(), parseDOM: [{ tag: "aside.note" }] })
    });

    expect(Aside.key).toBe("aside_note");
    expect(Aside.options.tone).toBe("note");
    const spec = Aside.nodes?.["aside_note"];
    expect(spec?.parseDOM).toEqual([{ tag: "aside.note" }]);
    expect(spec?.attrs?.["tone"]?.default).toBe("note");
    // addCommands is inherited and sees the child's name.
    const editor = new LexionEditor({ extensions: [starterKitExtension, Aside] });
    editor.execute("insertCallout");
    expect(editor.getJSON()["content"]).toContainEqual(
      expect.objectContaining({ type: "aside_note" })
    );
    editor.destroy();
  });

  test("extend() after configure() keeps the configured options as parent options", () => {
    const Child = Callout.configure({ tone: "danger" }).extend({ name: "child" });
    expect(Child.options.tone).toBe("danger");
  });

  test("priority is passed through and inherited", () => {
    const High = Extension.create({ name: "high", priority: 300 });
    expect(High.priority).toBe(300);
    expect(High.extend({ name: "child" }).priority).toBe(300);
    expect(Extension.create({ name: "plain" }).priority).toBeUndefined();
  });

  test("addEditorPlugins receives the composed schema", () => {
    const seen = vi.fn();
    const WithPlugin = Extension.create({
      name: "with-plugin",
      addEditorPlugins: ({ schema }) => {
        seen(Object.keys(schema.nodes).includes("callout"));
        return [new Plugin({ key: new PluginKey("with-plugin") })];
      }
    });
    const editor = new LexionEditor({ extensions: [starterKitExtension, Callout, WithPlugin] });
    expect(seen).toHaveBeenCalledWith(true);
    editor.destroy();
  });

  test("requires a name", () => {
    expect(() => Extension.create({ name: "" })).toThrow("requires a name");
  });
});

describe("extension storage", () => {
  const Counter = Extension.create<{ start: number }, { count: number }>({
    name: "counter",
    addOptions: () => ({ start: 0 }),
    addStorage: ({ options }) => ({ count: options.start }),
    addCommands: ({ name }) => ({
      increment: ({ editor }) => {
        (editor.storage[name] as { count: number }).count += 1;
        return true;
      }
    }),
    onCreate: ({ storage }) => {
      storage.count += 100;
    },
    addStatusBarItems: ({ storage }) => [{ key: "count", text: String(storage.count) }]
  });

  test("is created per editor and reachable from hooks and commands", () => {
    const a = new LexionEditor({ extensions: [Counter.configure({ start: 5 })] });
    const b = new LexionEditor({ extensions: [Counter] });
    a.execute("increment");
    expect(a.storage["counter"]).toEqual({ count: 106 });
    expect(b.storage["counter"]).toEqual({ count: 100 });
    expect(Counter.storageOf(a).count).toBe(106);
    expect(a.getStatusBarItems()[0]).toMatchObject({ key: "count", text: "106" });
    a.destroy();
    b.destroy();
  });

  test("follows use() and removeExtension()", () => {
    const editor = new LexionEditor({ extensions: [starterKitExtension] });
    expect(editor.storage["counter"]).toBeUndefined();
    editor.use(Counter);
    expect(editor.storage["counter"]).toEqual({ count: 100 });
    editor.removeExtension("counter");
    expect("counter" in editor.storage).toBe(false);
    editor.destroy();
    expect(() => editor.storage).toThrow("destroyed");
  });
});

describe("global attributes", () => {
  const TextAlign = Extension.create<{ types: string[] }>({
    name: "textAlign",
    addOptions: () => ({ types: ["paragraph", "heading"] }),
    addGlobalAttributes: ({ options }) => [
      {
        types: options.types,
        attributes: {
          textAlign: {
            default: "left",
            parseDOM: (element) => element.style.textAlign || undefined,
            renderDOM: (value) =>
              value === "left" ? null : { style: `text-align: ${String(value)}` }
          }
        }
      }
    ]
  });

  test("adds attributes to target types and skips missing ones", () => {
    const schema = composeSchema([
      starterKitExtension,
      TextAlign.configure({ types: ["paragraph", "missing"] })
    ]);
    expect(schema.nodes["paragraph"]?.spec.attrs?.["textAlign"]).toEqual({ default: "left" });
    expect(schema.nodes["heading"]?.spec.attrs?.["textAlign"]).toBeUndefined();
  });

  test("parses and renders through existing parseDOM / toDOM", () => {
    const editor = new LexionEditor({ extensions: [starterKitExtension, TextAlign] });
    const container = document.createElement("div");
    container.innerHTML = '<h2 style="text-align: center">Title</h2><p>Body</p>';
    const doc = SchemaDOMParser.fromSchema(editor.schema).parse(container);
    expect(doc.child(0).attrs).toEqual({ level: 2, textAlign: "center" });
    expect(doc.child(1).attrs).toEqual({ textAlign: "left" });

    editor.setJSON(doc.toJSON());
    // jsdom normalizes the inline style ("text-align: center;").
    expect(serialize(editor)).toMatch(/^<h2 style="text-align: center;?">Title<\/h2><p>Body<\/p>$/);
    editor.destroy();
  });

  test("merges class and style with attributes the node already renders", () => {
    const Tone = Extension.create({
      name: "tone-class",
      addGlobalAttributes: () => [
        {
          types: ["callout", "highlight"],
          attributes: {
            accent: { renderDOM: (value) => (value ? { class: `accent-${String(value)}` } : null) }
          }
        }
      ]
    });
    const editor = new LexionEditor({
      extensions: [starterKitExtension, Callout, Highlight, Tone],
      doc: {
        type: "doc",
        content: [
          {
            type: "callout",
            attrs: { accent: "red" },
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "x",
                    marks: [{ type: "highlight", attrs: { accent: "blue" } }]
                  }
                ]
              }
            ]
          }
        ]
      }
    });
    const html = serialize(editor);
    expect(html).toContain('class="callout accent-red"');
    expect(html).toContain('<mark class="accent-blue">x</mark>');
    editor.destroy();
  });

  test("throws when the attribute already exists on the type", () => {
    const Clash = Extension.create({
      name: "clash",
      addGlobalAttributes: () => [{ types: ["heading"], attributes: { level: {} } }]
    });
    expect(() => composeSchema([starterKitExtension, Clash])).toThrow(
      'Extension "clash" adds global attribute "level" to "heading", which already has it'
    );
  });

  test("use() rejects extensions with global attributes", () => {
    const editor = new LexionEditor({ extensions: [starterKitExtension] });
    expect(() => editor.use(TextAlign)).toThrow("must be passed to the LexionEditor constructor");
    editor.destroy();
  });
});
