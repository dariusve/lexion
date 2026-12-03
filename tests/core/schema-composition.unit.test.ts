import { describe, expect, test } from "vitest";
import { Plugin, PluginKey } from "prosemirror-state";

import {
  LexionEditor,
  composeSchema,
  coreSchema,
  sortExtensionsByPriority,
  type LexionExtension
} from "@lexion-rte/core";
import {
  starterKitCommandNames,
  starterKitExtension,
  starterKitSchema
} from "@lexion-rte/starter-kit";

const calloutExtension: LexionExtension = {
  key: "callout",
  nodes: {
    callout: {
      group: "block",
      content: "paragraph+",
      attrs: { tone: { default: "info" } },
      parseDOM: [{ tag: "aside.callout" }],
      toDOM: () => ["aside", { class: "callout" }, 0]
    }
  }
};

const highlightExtension: LexionExtension = {
  key: "highlight",
  marks: {
    highlight: {
      parseDOM: [{ tag: "mark" }],
      toDOM: () => ["mark", 0]
    }
  }
};

const mentionExtension: LexionExtension = {
  key: "mention",
  nodes: {
    mention: {
      group: "inline",
      inline: true,
      atom: true,
      attrs: { id: {} },
      toDOM: (node) => ["span", { "data-mention": String(node.attrs["id"]) }]
    }
  }
};

describe("composeSchema", () => {
  test("returns the base schema instance when no extension contributes specs", () => {
    expect(composeSchema([])).toBe(coreSchema);
    const legacyProvider: LexionExtension = { key: "legacy", schema: starterKitSchema };
    expect(composeSchema([legacyProvider])).toBe(starterKitSchema);
  });

  test("an explicit schema built from the same specs combines with the extensions", () => {
    const schema = composeSchema([starterKitExtension], starterKitSchema);
    expect(Object.keys(schema.nodes)).toEqual(Object.keys(starterKitSchema.nodes));
    const editor = new LexionEditor({
      schema: starterKitSchema,
      extensions: [starterKitExtension]
    });
    expect(editor.can(starterKitCommandNames.toggleBold)).toBe(true);
    editor.destroy();
  });

  test("adds contributed nodes and marks to the core schema", () => {
    const schema = composeSchema([calloutExtension, highlightExtension]);
    expect(Object.keys(schema.nodes)).toEqual([
      "doc",
      "paragraph",
      "text",
      "hard_break",
      "callout"
    ]);
    expect(schema.marks["highlight"]).toBeDefined();
  });

  test("adds contributed specs on top of a schema-providing extension", () => {
    const schema = composeSchema([starterKitExtension, calloutExtension, mentionExtension]);
    expect(schema.nodes["bullet_list"]).toBeDefined();
    expect(schema.nodes["callout"]).toBeDefined();
    expect(schema.nodes["mention"]).toBeDefined();
    // The default block type is unchanged.
    expect(schema.topNodeType.contentMatch.defaultType?.name).toBe("paragraph");
  });

  test("orders contributions by priority, then registration order", () => {
    const low: LexionExtension = {
      key: "low",
      priority: 50,
      nodes: { low_node: { group: "block", content: "text*" } }
    };
    const high: LexionExtension = {
      key: "high",
      priority: 200,
      nodes: { high_node: { group: "block", content: "text*" } }
    };
    const mid: LexionExtension = {
      key: "mid",
      nodes: { mid_node: { group: "block", content: "text*" } }
    };
    const names = Object.keys(composeSchema([low, mid, high]).nodes).slice(-3);
    expect(names).toEqual(["high_node", "mid_node", "low_node"]);
  });

  test("throws when a contributed name is already defined", () => {
    expect(() =>
      composeSchema([starterKitExtension, { key: "p2", nodes: { paragraph: {} } }])
    ).toThrow(
      'Extension "p2" defines node "paragraph", which is already defined by the base schema'
    );
    expect(() =>
      composeSchema([highlightExtension, { key: "other-highlight", marks: { highlight: {} } }])
    ).toThrow('which is already defined by extension "highlight"');
  });

  test("still rejects two full schema providers", () => {
    expect(() =>
      composeSchema([
        { key: "first", schema: starterKitSchema },
        { key: "other", schema: coreSchema }
      ])
    ).toThrow("Only one schema provider extension is supported per editor instance");
  });

  test("an explicit schema is the base and overrides schema providers", () => {
    const schema = composeSchema(
      [
        { key: "first", schema: starterKitSchema },
        { key: "other", schema: coreSchema },
        calloutExtension
      ],
      coreSchema
    );
    expect(schema.nodes["bullet_list"]).toBeUndefined();
    expect(schema.nodes["callout"]).toBeDefined();
  });
});

describe("sortExtensionsByPriority", () => {
  test("is stable for equal priorities", () => {
    const a: LexionExtension = { key: "a" };
    const b: LexionExtension = { key: "b", priority: 100 };
    const c: LexionExtension = { key: "c", priority: 101 };
    expect(sortExtensionsByPriority([a, b, c]).map((e) => e.key)).toEqual(["c", "a", "b"]);
  });
});

describe("LexionEditor with composed schema", () => {
  test("loads, edits and serializes content from several extensions", () => {
    const editor = new LexionEditor({
      extensions: [starterKitExtension, calloutExtension, highlightExtension, mentionExtension],
      doc: {
        type: "doc",
        content: [
          {
            type: "callout",
            attrs: { tone: "warning" },
            content: [
              {
                type: "paragraph",
                content: [
                  { type: "text", text: "Hi ", marks: [{ type: "highlight" }] },
                  { type: "mention", attrs: { id: "u1" } }
                ]
              }
            ]
          }
        ]
      }
    });

    // The starter-kit trailing-node plugin appends an empty paragraph after the callout.
    expect(editor.getJSON()).toMatchObject({
      content: [{ type: "callout", attrs: { tone: "warning" } }, { type: "paragraph" }]
    });
    // Starter-kit commands still work against the composed schema.
    expect(editor.can(starterKitCommandNames.toggleBold)).toBe(true);
    editor.destroy();
  });

  test("use() rejects extensions that contribute nodes or marks", () => {
    const editor = new LexionEditor({ extensions: [starterKitExtension] });
    expect(() => editor.use(calloutExtension)).toThrow(
      'Extension "callout" provides a schema or schema specs'
    );
    expect(() => editor.use(highlightExtension)).toThrow(
      "must be passed to the LexionEditor constructor"
    );
    editor.destroy();
  });

  test("orders editor plugins by priority, keeping registration order for ties", () => {
    const plugin = (name: string): Plugin => new Plugin({ key: new PluginKey(name) });
    const editor = new LexionEditor({
      extensions: [
        { key: "first", editorPlugins: () => [plugin("first")] },
        { key: "low", priority: 10, editorPlugins: () => [plugin("low")] },
        { key: "high", priority: 500, editorPlugins: () => [plugin("high")] },
        { key: "second", editorPlugins: () => [plugin("second")] }
      ]
    });
    const order = () =>
      editor.state.plugins
        .map((p) => (p as unknown as { key: string }).key.replace(/\$\d*$/, ""))
        .filter((key) => key !== "lexion-core" && key !== "lexion-before-paste");
    expect(order()).toEqual(["high", "first", "second", "low"]);

    editor.use({ key: "top", priority: 1000, editorPlugins: () => [plugin("top")] });
    expect(order()).toEqual(["top", "high", "first", "second", "low"]);
    editor.destroy();
  });
});
