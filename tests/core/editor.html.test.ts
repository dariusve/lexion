import { describe, expect, test, vi } from "vitest";
import { DOMParser as SchemaDOMParser } from "prosemirror-model";

import {
  LexionEditor,
  type JSONDocument,
  type LexionEditorUpdateEvent,
  type LexionHTMLConverter
} from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";

const paragraph = (text: string): JSONDocument => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }]
});

/** A converter that records its calls; parses with the page DOM, writes plain text. */
const createRecordingConverter = () => {
  const calls: string[] = [];
  const converter: LexionHTMLConverter = {
    parse: (html, schema, options) => {
      calls.push(`parse:${html}:${JSON.stringify(options ?? null)}`);
      const container = document.createElement("div");
      container.innerHTML = html;
      return SchemaDOMParser.fromSchema(schema).parse(container);
    },
    serialize: (doc) => {
      calls.push("serialize");
      return `<p>${doc.textContent}</p>`;
    }
  };
  return { calls, converter };
};

describe("editor HTML", () => {
  test("getHTML and setContent(html) throw a clear error without a converter", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    expect(editor.htmlConverter).toBeNull();
    expect(() => editor.getHTML()).toThrow(/no HTML converter/);
    expect(() => editor.setContent("<p>x</p>")).toThrow(/no HTML converter/);
    editor.destroy();
  });

  test("setContent with an object sets JSON, with or without a converter", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    editor.setContent(paragraph("json"));
    expect(editor.doc.textContent).toBe("json");
    editor.destroy();
  });

  test("uses the converter from the `html` option, passing parse options through", () => {
    const { calls, converter } = createRecordingConverter();
    const editor = new LexionEditor({ extensions: [StarterKit], html: converter });
    expect(editor.htmlConverter).toBe(converter);

    editor.setContent("<h2>Title</h2><p>Body</p>", { custom: 1 } as never);
    expect(editor.doc.child(0).type.name).toBe("heading");
    expect(editor.doc.textContent).toBe("TitleBody");
    expect(editor.getHTML()).toBe("<p>TitleBody</p>");
    expect(calls).toEqual(['parse:<h2>Title</h2><p>Body</p>:{"custom":1}', "serialize"]);
    editor.destroy();
  });

  test("setHTMLConverter sets and removes the converter", () => {
    const { converter } = createRecordingConverter();
    const editor = new LexionEditor({ extensions: [StarterKit] });
    editor.setHTMLConverter(converter);
    expect(editor.getHTML()).toBe("<p></p>");
    editor.setHTMLConverter(null);
    expect(() => editor.getHTML()).toThrow(/no HTML converter/);
    editor.destroy();
    expect(() => editor.setHTMLConverter(converter)).toThrow(/destroyed/);
  });

  test("setContent(html) updates like setJSON and starts a new undo history", () => {
    const { converter } = createRecordingConverter();
    const editor = new LexionEditor({ extensions: [StarterKit], html: converter });
    const updates: LexionEditorUpdateEvent[] = [];
    editor.subscribe((event) => updates.push(event));
    const onUpdate = vi.fn();
    editor.on("update", onUpdate);

    editor.chain().focus("end").insertContent("typed").run();
    expect(editor.can("undo")).toBe(true);
    updates.length = 0;
    onUpdate.mockClear();

    editor.setContent("<p>replaced</p>");
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ source: "setJSON", transaction: null, docChanged: true });
    expect(onUpdate).toHaveBeenCalledWith({ editor, transaction: null });
    expect(editor.can("undo")).toBe(false);

    updates.length = 0;
    editor.setContent("<p>replaced</p>");
    expect(updates[0]?.docChanged).toBe(false);
    editor.destroy();
  });

  test("a converter that throws leaves the document unchanged", () => {
    const editor = new LexionEditor({
      extensions: [StarterKit],
      doc: paragraph("kept"),
      html: {
        parse: () => {
          throw new Error("bad markup");
        },
        serialize: () => ""
      }
    });
    expect(() => editor.setContent("<p>new</p>")).toThrow("bad markup");
    expect(editor.doc.textContent).toBe("kept");
    editor.destroy();
  });
});
