import { describe, expect, test, vi } from "vitest";

import {
  LexionEditor,
  isValidJSONDocument,
  repairJSONDocument,
  type JSONDocument,
  type LexionContentErrorEvent
} from "@lexion-rte/core";
import { Mention, StarterKit } from "@lexion-rte/starter-kit";

const valid: JSONDocument = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "ok" }] }]
};

const schema = new LexionEditor({ extensions: [StarterKit, Mention] }).schema;

const repair = (document: unknown) => {
  const { doc, problems } = repairJSONDocument(schema, document);
  return {
    json: doc.toJSON() as JSONDocument,
    problems: problems.map((p) => p.message),
    paths: problems.map((p) => p.path)
  };
};

const paragraph = (text: string, marks?: unknown[]) => ({
  type: "paragraph",
  content: [{ type: "text", text, ...(marks ? { marks } : {}) }]
});

describe("repairJSONDocument", () => {
  test("leaves valid documents alone", () => {
    const { json, problems } = repair(valid);
    expect(json).toEqual(valid);
    expect(problems).toEqual([]);
    expect(isValidJSONDocument(schema, valid)).toBe(true);
  });

  test("unwraps unknown nodes and drops unknown marks and attributes", () => {
    const { json, problems, paths } = repair({
      type: "doc",
      content: [
        { type: "callout", content: [paragraph("inside")] },
        paragraph("text", [{ type: "sparkle" }, { type: "strong" }]),
        {
          type: "heading",
          attrs: { level: 2, color: "red" },
          content: [{ type: "text", text: "h" }]
        },
        { type: "widget" }
      ]
    });
    expect(json.content).toEqual([
      paragraph("inside"),
      paragraph("text", [{ type: "strong" }]),
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "h" }] }
    ]);
    expect(problems).toEqual([
      'unknown node "callout" unwrapped',
      'unknown mark "sparkle" dropped',
      'unknown attribute "color" on "heading" dropped',
      'unknown node "widget" dropped'
    ]);
    expect(paths).toEqual([
      "content[0]",
      "content[1].content[0].marks[0]",
      "content[2]",
      "content[3]"
    ]);
  });

  test("wraps stray inline content in a paragraph, one per run", () => {
    const { json } = repair({
      type: "doc",
      content: [
        { type: "text", text: "a" },
        { type: "text", text: "b", marks: [{ type: "em" }] },
        { type: "horizontal_rule" },
        { type: "text", text: "c" }
      ]
    });
    expect(json.content).toEqual([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "a" },
          { type: "text", text: "b", marks: [{ type: "em" }] }
        ]
      },
      { type: "horizontal_rule" },
      paragraph("c")
    ]);
  });

  test("unwraps blocks nested where they are not allowed, fills required content", () => {
    const { json, problems } = repair({
      type: "doc",
      content: [
        { type: "paragraph", content: [paragraph("nested")] },
        { type: "bullet_list", content: [] },
        { type: "blockquote", content: [{ type: "text", text: "q" }] }
      ]
    });
    expect(json.content).toEqual([
      paragraph("nested"),
      { type: "bullet_list", content: [{ type: "list_item", content: [{ type: "paragraph" }] }] },
      { type: "blockquote", content: [paragraph("q")] }
    ]);
    expect(problems).toContain('"paragraph" not allowed in "paragraph"; unwrapped');
    expect(problems).toContain('required content added to "bullet_list"');
  });

  test("invalid and missing required attributes", () => {
    const { json, problems } = repair({
      type: "doc",
      content: [
        { type: "image", attrs: { src: 42 } },
        { type: "heading", attrs: { level: "x" }, content: [{ type: "text", text: "h" }] },
        {
          type: "paragraph",
          content: [
            { type: "mention", attrs: { label: "no id" } },
            { type: "text", text: "x" }
          ]
        },
        { type: "paragraph", content: [{ type: "text", text: "" }, { type: "text" }, 7] }
      ]
    });
    expect(problems).toContain('invalid attribute "src" on "image" reset to its default');
    expect(problems).toContain('required attribute "src" missing on "image"');
    expect((json.content as unknown[] | undefined)?.[0]).toEqual({
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "h" }]
    });
    expect(problems).toContain("empty or invalid text dropped");
    expect(problems).toContain("not a node, dropped");
  });

  test("garbage in, valid document out", () => {
    for (const input of [
      null,
      "text",
      42,
      [],
      { type: "paragraph" },
      { type: "doc", content: "x" }
    ]) {
      const { doc, problems } = repairJSONDocument(schema, input);
      expect(() => doc.check()).not.toThrow();
      expect(doc.type.name).toBe("doc");
      expect(problems.length).toBeGreaterThan(0);
    }
    // A top-level node that is not `doc` is used as content.
    expect(repair(paragraph("p")).json.content).toEqual([paragraph("p")]);
  });

  test("marks not allowed in a node are removed", () => {
    const { json, problems } = repair({
      type: "doc",
      content: [
        { type: "code_block", content: [{ type: "text", text: "x", marks: [{ type: "strong" }] }] }
      ]
    });
    expect((json.content as unknown[] | undefined)?.[0]).toEqual({
      type: "code_block",
      attrs: { language: null },
      content: [{ type: "text", text: "x" }]
    });
    expect(problems).toEqual(['marks not allowed in "code_block" dropped']);
  });
});

describe("invalidContent option", () => {
  const invalid = {
    type: "doc",
    content: [{ type: "callout", content: [paragraph("x")] }]
  } as JSONDocument;

  test('"throw" (default) throws and reports', () => {
    const onContentError = vi.fn<(event: LexionContentErrorEvent) => void>();
    expect(
      () => new LexionEditor({ extensions: [StarterKit], doc: invalid, onContentError })
    ).toThrow(/Invalid document/);
    expect(onContentError).toHaveBeenCalledWith(
      expect.objectContaining({ recovered: false, problems: [], content: invalid })
    );
  });

  test('"recover" repairs the initial doc and emits contentError after creation', async () => {
    const onContentError = vi.fn<(event: LexionContentErrorEvent) => void>();
    const editor = new LexionEditor({
      extensions: [StarterKit],
      doc: invalid,
      invalidContent: "recover",
      onContentError
    });
    const events: LexionContentErrorEvent[] = [];
    editor.on("contentError", (event) => events.push(event));
    expect(editor.doc.firstChild?.textContent).toBe("x");
    expect(onContentError).toHaveBeenCalledTimes(1);
    expect(onContentError.mock.calls[0]![0].recovered).toBe(true);
    expect(onContentError.mock.calls[0]![0].error.message).toMatch(/Invalid document/);
    await Promise.resolve();
    expect(events).toHaveLength(1);
    expect(events[0]!.problems[0]!.message).toBe('unknown node "callout" unwrapped');
  });

  test('"recover" with setJSON emits synchronously; valid content emits nothing', async () => {
    const editor = new LexionEditor({ extensions: [StarterKit], invalidContent: "recover" });
    await Promise.resolve();
    const events: LexionContentErrorEvent[] = [];
    editor.on("contentError", (event) => events.push(event));
    editor.setJSON(valid);
    expect(events).toHaveLength(0);
    editor.setJSON(invalid);
    expect(events).toHaveLength(1);
    expect(editor.doc.firstChild?.textContent).toBe("x");
  });

  test('"throw" with setJSON keeps the previous document', async () => {
    const editor = new LexionEditor({ extensions: [StarterKit], doc: valid });
    await Promise.resolve();
    const events: LexionContentErrorEvent[] = [];
    editor.on("contentError", (event) => events.push(event));
    expect(() => editor.setJSON(invalid)).toThrow(/Invalid document/);
    expect(editor.getJSON()).toEqual(valid);
    expect(events[0]?.recovered).toBe(false);
  });
});
