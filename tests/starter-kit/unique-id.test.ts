import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  HtmlKit,
  StarterKit,
  UniqueId,
  findNodeById,
  type UniqueIdOptions
} from "@lexion-rte/starter-kit";
import { createHTMLConverter, generateHTML } from "@lexion-rte/tools";
import { generateJSON } from "@lexion-rte/tools/server";

const counter = () => {
  let next = 0;
  return () => `id-${(next += 1)}`;
};

const createEditor = (
  options: Partial<UniqueIdOptions> = {},
  doc?: JSONDocument,
  base: LexionExtension = StarterKit.configure({ trailingNode: false })
): LexionEditor =>
  new LexionEditor({
    extensions: [base, UniqueId.configure({ generateId: counter(), ...options })],
    html: createHTMLConverter(),
    ...(doc ? { doc } : {})
  });

/** `[type, id]` of every top-level node. */
const ids = (editor: LexionEditor): [string, unknown][] => {
  const result: [string, unknown][] = [];
  editor.doc.forEach((node) => result.push([node.type.name, node.attrs["id"]]));
  return result;
};

const paragraph = (text: string, id?: string): JSONDocument => ({
  type: "paragraph",
  ...(id ? { attrs: { id } } : {}),
  content: [{ type: "text", text }]
});

/** Splits the block at the cursor like Enter: the new block copies the attributes, except at the end. */
const split = (editor: LexionEditor): boolean => {
  const { $from } = editor.state.selection;
  const atEnd = $from.parentOffset === $from.parent.content.size;
  const paragraph = editor.schema.nodes["paragraph"]!;
  editor.dispatchTransaction(
    atEnd
      ? editor.state.tr.split($from.pos, 1, [{ type: paragraph }])
      : editor.state.tr.split($from.pos)
  );
  return true;
};

const placeCursor = (editor: LexionEditor, pos: number): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos))
  );
};

describe("UniqueId", () => {
  test("gives every configured node an id on load, and none to other types", () => {
    const editor = createEditor(
      {},
      {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "T" }] },
          paragraph("a"),
          { type: "blockquote", content: [paragraph("quoted")] }
        ]
      }
    );
    expect(ids(editor)).toEqual([
      ["heading", "id-1"],
      ["paragraph", "id-2"],
      ["blockquote", undefined]
    ]);
    expect(editor.doc.child(2).child(0).attrs["id"]).toBe("id-3");
  });

  test("keeps existing ids and replaces duplicates from setJSON", () => {
    const editor = createEditor();
    editor.setJSON({
      type: "doc",
      content: [paragraph("a", "x"), paragraph("b", "x"), paragraph("c", "keep")]
    });
    expect(ids(editor)).toEqual([
      ["paragraph", "x"],
      ["paragraph", expect.stringMatching(/^id-\d+$/)],
      ["paragraph", "keep"]
    ]);
  });

  test("splitting a block keeps the id on the first part", () => {
    const editor = createEditor({}, { type: "doc", content: [paragraph("abcd", "orig")] });
    placeCursor(editor, 3);
    expect(split(editor)).toBe(true);
    expect(ids(editor)).toEqual([
      ["paragraph", "orig"],
      ["paragraph", "id-1"]
    ]);

    // At the end of a block, too.
    placeCursor(editor, editor.doc.content.size - 1);
    split(editor);
    expect(ids(editor).map(([, id]) => id)).toEqual(["orig", "id-1", "id-2"]);
  });

  test("a pasted copy gets a new id, also when pasted before the original", () => {
    const editor = createEditor(
      {},
      { type: "doc", content: [paragraph("first", "a"), paragraph("second", "b")] }
    );
    placeCursor(editor, 1);
    editor.commands.insertContent('<p data-id="b">copy of second</p><p data-id="new">fresh</p>');
    const result = ids(editor).map(([, id]) => id);
    expect(result).toContain("b");
    expect(result).toContain("new");
    expect(new Set(result).size).toBe(result.length);
    // The original "second" paragraph kept its id.
    const original = findNodeById(editor.doc, "b");
    expect(original?.node.textContent).toBe("second");
  });

  test("typing does not touch ids; undo and redo keep them unique", () => {
    const editor = createEditor({}, { type: "doc", content: [paragraph("ab", "orig")] });
    placeCursor(editor, 2);
    editor.chain().insertContent("X").run();
    expect(ids(editor)).toEqual([["paragraph", "orig"]]);

    split(editor);
    const afterSplit = ids(editor);
    expect(afterSplit).toEqual([
      ["paragraph", "orig"],
      ["paragraph", "id-1"]
    ]);
    // One undo removes the split and its id (they are one undo step).
    editor.commands.undo();
    expect(ids(editor)).toEqual([["paragraph", "orig"]]);
    editor.commands.redo();
    expect(ids(editor)).toEqual(afterSplit);
  });

  test("ids are written as data-id and read back, in the editor and on the server", () => {
    const editor = createEditor({}, { type: "doc", content: [paragraph("a", "p1")] });
    expect(editor.getHTML()).toBe('<p data-id="p1">a</p>');
    editor.setContent('<h2 data-id="h">T</h2><p>no id</p>');
    expect(ids(editor)).toEqual([
      ["heading", "h"],
      ["paragraph", "id-1"]
    ]);

    const extensions = [StarterKit.configure({ trailingNode: false }), UniqueId];
    const json = generateJSON('<p data-id="kept">x</p><p>none</p>', extensions);
    expect(json).toEqual({
      type: "doc",
      content: [paragraph("x", "kept"), { ...paragraph("none"), attrs: { id: null } }]
    });
    expect(generateHTML(json, extensions)).toBe('<p data-id="kept">x</p><p>none</p>');
  });

  test("custom attributeName, types and generateId", () => {
    const editor = createEditor(
      { attributeName: "blockId", types: ["heading", "missing_type"], generateId: () => "fixed" },
      {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "A" }] },
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "B" }] },
          paragraph("p")
        ]
      }
    );
    const [first, second, third] = [0, 1, 2].map((index) => editor.doc.child(index).attrs);
    expect(first?.["blockId"]).toBe("fixed");
    // A generator that repeats itself falls back to a random id.
    expect(second?.["blockId"]).toEqual(expect.any(String));
    expect(second?.["blockId"]).not.toBe("fixed");
    expect(third?.["blockId"]).toBeUndefined();
    expect(editor.getHTML()).toContain('<h2 data-block-id="fixed">A</h2>');
    expect(findNodeById(editor.doc, "fixed", "blockId")?.pos).toBe(0);
  });

  test("the default generator makes distinct ids; the trailing paragraph gets one too", () => {
    const editor = new LexionEditor({ extensions: [HtmlKit, UniqueId] });
    editor.setJSON({ type: "doc", content: [paragraph("a"), paragraph("b")] });
    const values = ids(editor).map(([, id]) => id);
    expect(values.every((id) => typeof id === "string" && id.length > 8)).toBe(true);
    expect(new Set(values).size).toBe(values.length);

    const withTrailing = new LexionEditor({ extensions: [StarterKit, UniqueId] });
    withTrailing.setJSON({ type: "doc", content: [{ type: "horizontal_rule" }] });
    expect(withTrailing.doc.lastChild?.attrs["id"]).toEqual(expect.any(String));
  });

  test("the init transaction's ids are not an undo step", () => {
    const editor = createEditor({}, { type: "doc", content: [paragraph("a")] });
    expect(editor.can("undo")).toBe(false);
  });
});
