import { describe, expect, expectTypeOf, test, vi } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";

import {
  LexionEditor,
  getAttributes,
  isActive,
  type ChainedCommands,
  type JSONDocument,
  type LexionEditorUpdateEvent
} from "@lexion-rte/core";
import { StarterKit, starterKitCommandNames as cmd } from "@lexion-rte/starter-kit";

const doc = (...content: JSONDocument[]): JSONDocument => ({ type: "doc", content });
const paragraph = (text: string, marks?: JSONDocument[]): JSONDocument => ({
  type: "paragraph",
  content: [{ type: "text", text, ...(marks ? { marks } : {}) }]
});

const createEditor = (document: JSONDocument): LexionEditor =>
  new LexionEditor({ doc: document, extensions: [StarterKit] });

/** Selects the text of the first top-level block. */
const selectFirstBlock = (editor: LexionEditor): void => {
  const first = editor.doc.firstChild!;
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.doc, 1, first.nodeSize - 1))
  );
};

describe("editor.chain()", () => {
  test("runs every step on the previous step's state and dispatches one transaction", () => {
    const editor = createEditor(doc(paragraph("Title")));
    selectFirstBlock(editor);
    const events: LexionEditorUpdateEvent[] = [];
    editor.subscribe((event) => events.push(event));

    const result = editor.chain().toggleHeading(2).toggleBold().toggleItalic().run();

    expect(result).toBe(true);
    expect(events).toHaveLength(1);
    expect(events[0]?.docChanged).toBe(true);
    expect(editor.getJSON()["content"]).toEqual([
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Title", marks: [{ type: "em" }, { type: "strong" }] }]
      },
      { type: "paragraph" }
    ]);
    // The selection survives the chain.
    expect(editor.state.selection.from).toBe(1);
    expect(editor.state.selection.to).toBe(6);
    editor.destroy();
  });

  test("is a single undo step", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    selectFirstBlock(editor);
    const before = editor.getJSON();
    editor.chain().toggleBold().toggleUnderline().toggleBlockquote().run();
    expect(editor.getJSON()).not.toEqual(before);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
  });

  test("returns false when a step fails but keeps the steps that succeeded", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    selectFirstBlock(editor);
    // setLink with an unsafe href fails; toggleBold still applies.
    const result = editor.chain().setLink({ href: "javascript:alert(1)" }).toggleBold().run();
    expect(result).toBe(false);
    expect(editor.isActive("strong")).toBe(true);
    expect(editor.isActive("link")).toBe(false);
    editor.destroy();
  });

  test("command() adds any registered command, unknown commands throw on run", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    selectFirstBlock(editor);
    expect(editor.chain().command("toggleBold").run()).toBe(true);
    expect(() => editor.chain().command("nope").run()).toThrow("Unknown command: nope");
    editor.destroy();
  });

  test("a chain runs once and an empty chain dispatches nothing", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    const listener = vi.fn();
    editor.subscribe(listener);
    const chain = editor.chain();
    expect(chain.run()).toBe(true);
    expect(listener).not.toHaveBeenCalled();
    expect(() => chain.run()).toThrow("only run once");
    editor.destroy();
  });

  test("keeps stored marks set with an empty selection", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 3)));
    expect(editor.chain().toggleBold().toggleItalic().run()).toBe(true);
    expect(editor.state.storedMarks?.map((mark) => mark.type.name)).toEqual(["em", "strong"]);
    expect(editor.isActive("strong")).toBe(true);
    editor.destroy();
  });

  test("keeps command metadata such as addToHistory", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    editor.registerCommand("silentInsert", ({ state, dispatch }) => {
      dispatch?.(state.tr.insertText("!", 3).setMeta("addToHistory", false));
      return true;
    });
    const seen = vi.fn();
    editor.subscribe((event) => seen(event.transaction?.getMeta("addToHistory")));
    editor.chain().command("silentInsert").run();
    expect(seen).toHaveBeenCalledWith(false);
    expect(editor.commands.undo()).toBe(false);
    editor.destroy();
  });
});

describe("editor.can()", () => {
  test("without arguments checks commands and chains without changing anything", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    selectFirstBlock(editor);
    const before = editor.state;
    const listener = vi.fn();
    editor.subscribe(listener);

    expect(editor.can().toggleBold()).toBe(true);
    expect(editor.can().toggleHeading(2)).toBe(true);
    expect(editor.can().chain().toggleHeading(2).toggleCodeBlock().run()).toBe(true);
    expect(editor.can().chain().command("nope").toggleBold().run()).toBe(false);
    // The second step sees the first one's result: after lifting out of the only list
    // item, there is nothing left to lift.
    expect(editor.can().chain().liftListItem().run()).toBe(false);

    expect(editor.state).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    editor.destroy();
  });

  test("with a name keeps the boolean form", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    expect(editor.can(cmd.toggleBold)).toBe(true);
    expect(editor.can("unknown")).toBe(false);
    editor.destroy();
  });
});

describe("editor.commands", () => {
  test("runs commands by name", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    selectFirstBlock(editor);
    expect(editor.commands.toggleBold()).toBe(true);
    expect(editor.isActive("strong")).toBe(true);
    expect(() => (editor.commands as unknown as Record<string, () => boolean>)["nope"]!()).toThrow(
      "Unknown command"
    );
    editor.destroy();
  });

  test("is not thenable", async () => {
    const editor = createEditor(doc(paragraph("Hi")));
    expect((editor.commands as unknown as { then?: unknown }).then).toBeUndefined();
    await expect(Promise.resolve(editor.commands)).resolves.toBeDefined();
    editor.destroy();
  });

  test("is typed from LexionCommands", () => {
    const editor = createEditor(doc(paragraph("Hi")));
    expectTypeOf(editor.commands.toggleHeading).parameters.toEqualTypeOf<
      [level: 1 | 2 | 3 | 4 | 5 | 6]
    >();
    expectTypeOf(editor.chain().toggleBold()).toEqualTypeOf<ChainedCommands>();
    // @ts-expect-error toggleHeading needs a numeric level.
    editor.can().toggleHeading("2");
    // @ts-expect-error setLink needs an href.
    editor.chain().setLink({ title: "x" });
    editor.destroy();
  });
});

describe("isActive() / getAttributes()", () => {
  const linked = doc(
    paragraph("Docs", [{ type: "link", attrs: { href: "https://a.dev", title: null } }]),
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Sub" }] }
  );

  test("marks: by name and attributes", () => {
    const editor = createEditor(linked);
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 2)));
    expect(editor.isActive("link")).toBe(true);
    expect(editor.isActive("link", { href: "https://a.dev" })).toBe(true);
    expect(editor.isActive("link", { href: "https://b.dev" })).toBe(false);
    expect(editor.isActive("strong")).toBe(false);
    expect(editor.getAttributes("link")).toEqual({ href: "https://a.dev", title: null });
    expect(editor.getAttributes("strong")).toEqual({});
    editor.destroy();
  });

  test("nodes: textblocks, wrappers and node selections", () => {
    const editor = createEditor(linked);
    const headingStart = editor.doc.firstChild!.nodeSize + 1;
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.doc, headingStart + 1))
    );
    expect(editor.isActive("heading")).toBe(true);
    expect(editor.isActive("heading", { level: 3 })).toBe(true);
    expect(editor.isActive("heading", { level: 1 })).toBe(false);
    expect(editor.isActive("paragraph")).toBe(false);
    expect(editor.getAttributes("heading")).toEqual({ level: 3 });
    expect(editor.getAttributes("blockquote")).toEqual({});
    expect(editor.isActive("unknown")).toBe(false);
    expect(editor.getAttributes("unknown")).toEqual({});

    editor.commands.toggleBlockquote();
    expect(editor.isActive("blockquote")).toBe(true);

    editor.commands.insertHorizontalRule();
    let hrPos = -1;
    editor.doc.descendants((node, pos) => {
      if (node.type.name === "horizontal_rule") {
        hrPos = pos;
      }
    });
    expect(hrPos).toBeGreaterThan(0);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.doc, hrPos))
    );
    expect(editor.isActive("horizontal_rule")).toBe(true);
    editor.destroy();
  });

  test("state-level helpers match the editor methods", () => {
    const editor = createEditor(linked);
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 2)));
    expect(isActive(editor.state, "link")).toBe(editor.isActive("link"));
    expect(getAttributes(editor.state, "link")).toEqual(editor.getAttributes("link"));
    editor.destroy();
  });

  test("throw on a destroyed editor", () => {
    const editor = createEditor(linked);
    editor.destroy();
    expect(() => editor.isActive("link")).toThrow("destroyed");
    expect(() => editor.chain()).toThrow("destroyed");
    expect(() => editor.commands).toThrow("destroyed");
    expect(() => editor.can()).toThrow("destroyed");
  });
});
