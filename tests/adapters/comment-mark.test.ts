import { afterEach, describe, expect, test, vi } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import {
  CommentMark,
  StarterKit,
  findComments,
  getCommentIdsAt,
  type CommentOptions
} from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.editor.destroy();
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const doc: JSONDocument = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "The quick brown fox" }] }]
};

const mount = (options: Partial<CommentOptions> = {}, content: JSONDocument = doc) => {
  const editor = new LexionEditor({
    doc: content,
    extensions: [StarterKit.configure({ trailingNode: false }), CommentMark.configure(options)]
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
};

const select = (editor: LexionEditor, from: number, to = from) =>
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))
  );

const asObject = (map: Map<string, unknown>) => Object.fromEntries(map);

describe("CommentMark", () => {
  test("setComment anchors ids; comments may overlap; HTML round trip", () => {
    const { editor } = mount();
    select(editor, 5, 16); // "quick brown"
    expect(editor.commands.setComment("c1")).toBe(true);
    select(editor, 11, 20); // "brown fox"
    expect(editor.commands.setComment("c2")).toBe(true);

    expect(asObject(findComments(editor.doc))).toEqual({
      c1: [{ from: 5, to: 16 }],
      c2: [{ from: 11, to: 20 }]
    });
    const html = editor.getHTML();
    expect(html).toContain('data-comment-id="c1"');
    expect(html).toContain('data-comment-id="c2"');

    editor.setContent(html);
    expect(asObject(findComments(editor.doc))).toEqual({
      c1: [{ from: 5, to: 16 }],
      c2: [{ from: 11, to: 20 }]
    });
  });

  test("getCommentIdsAt reads the ids at the cursor", () => {
    const { editor } = mount();
    select(editor, 5, 16);
    editor.commands.setComment("c1");
    select(editor, 11, 20);
    editor.commands.setComment("c2");
    expect(getCommentIdsAt(editor.state, 6)).toEqual(["c1"]);
    expect(getCommentIdsAt(editor.state, 12).sort()).toEqual(["c1", "c2"]);
    expect(getCommentIdsAt(editor.state, 2)).toEqual([]);
  });

  test("typing at the edge does not extend a comment", () => {
    const { editor } = mount();
    select(editor, 5, 10); // "quick"
    editor.commands.setComment("c1");
    select(editor, 10);
    editor.dispatchTransaction(editor.state.tr.insertText("er"));
    expect(findComments(editor.doc).get("c1")).toEqual([{ from: 5, to: 10 }]);
  });

  test("unsetComment removes every range of one id and leaves the others", () => {
    const { editor } = mount();
    select(editor, 1, 4);
    editor.commands.setComment("c1");
    select(editor, 17, 20);
    editor.commands.setComment("c1");
    select(editor, 5, 10);
    editor.commands.setComment("c2");
    expect(findComments(editor.doc).get("c1")).toHaveLength(2);

    expect(editor.commands.unsetComment("c1")).toBe(true);
    expect([...findComments(editor.doc).keys()]).toEqual(["c2"]);
    expect(editor.commands.unsetComment("missing")).toBe(false);
  });

  test("invalid ids and empty selections are refused", () => {
    const { editor } = mount();
    select(editor, 3);
    expect(editor.commands.setComment("c1")).toBe(false);
    select(editor, 1, 4);
    expect(editor.commands.setComment("")).toBe(false);
    editor.setContent('<p><span data-comment-id="">x</span></p>');
    expect(findComments(editor.doc).size).toBe(0);
  });

  test("setActiveComment highlights one comment; not an undo step", () => {
    const { editor, view } = mount();
    select(editor, 5, 10);
    editor.commands.setComment("c1");
    select(editor, 11, 16);
    editor.commands.setComment("c2");
    const active = () =>
      Array.from(view.dom.querySelectorAll(".lexion-comment--active"))
        .map((element) => element.textContent)
        .join("|");
    editor.commands.setActiveComment("c2");
    expect(active()).toBe("brown");
    editor.commands.setActiveComment(null);
    expect(active()).toBe("");

    editor.commands.setActiveComment("c1");
    editor.commands.unsetComment("c1");
    expect(active()).toBe("");
  });

  test("pasted content does not copy comment ids unless keepOnPaste", () => {
    const paste = (options: Partial<CommentOptions>) => {
      const { editor } = mount(options, { type: "doc", content: [{ type: "paragraph" }] });
      editor.commands.insertContent('<p>a <span data-comment-id="c1">b</span> c</p>', {
        asPaste: true
      });
      return findComments(editor.doc).size;
    };
    expect(paste({})).toBe(0);
    expect(paste({ keepOnPaste: true })).toBe(1);
  });

  test("onSelectionComments reports the ids at the cursor when they change", () => {
    const onSelectionComments = vi.fn();
    const { editor } = mount({ onSelectionComments });
    select(editor, 5, 10);
    editor.commands.setComment("c1");
    select(editor, 2);
    onSelectionComments.mockClear();

    select(editor, 7);
    select(editor, 8);
    select(editor, 2);
    expect(onSelectionComments.mock.calls.map(([ids]) => ids as string[])).toEqual([["c1"], []]);
    expect(onSelectionComments.mock.calls[0]?.[1]).toBe(editor);
  });

  test("the web stylesheet styles comments", () => {
    mount();
    const styles = document.getElementById("lexion-web-editor-styles")?.textContent ?? "";
    expect(styles).toContain(".lexion-comment--active");
  });
});
