import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  CharacterCount,
  Focus,
  StarterKit,
  Typography,
  type CharacterCountStorage
} from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const paragraphs = (...texts: string[]): JSONDocument => ({
  type: "doc",
  content: texts.map((text) => ({
    type: "paragraph",
    ...(text ? { content: [{ type: "text", text }] } : {})
  }))
});

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const mount = (doc: JSONDocument, extensions: LexionExtension[]) => {
  const editor = new LexionEditor({ doc, extensions });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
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

const counts = (editor: LexionEditor): CharacterCountStorage =>
  editor.storage["characterCount"] as CharacterCountStorage;

describe("CharacterCount", () => {
  test("counts characters and words of the document", () => {
    const editor = new LexionEditor({
      doc: paragraphs("Hello world", "again"),
      extensions: [StarterKit, CharacterCount]
    });
    expect(counts(editor).characters()).toBe(16);
    expect(counts(editor).words()).toBe(3);
    expect(counts(editor).characters({ mode: "nodeSize" })).toBe(editor.doc.nodeSize);
    expect(counts(editor).characters({ node: editor.doc.firstChild! })).toBe(11);
    expect(counts(editor).words({ node: editor.doc.lastChild! })).toBe(1);
  });

  test("custom counters, e.g. graphemes", () => {
    const segmenter = new Intl.Segmenter();
    const editor = new LexionEditor({
      doc: paragraphs("👍🏽 ok"),
      extensions: [
        StarterKit,
        CharacterCount.configure({ textCounter: (text) => [...segmenter.segment(text)].length })
      ]
    });
    expect(counts(editor).characters()).toBe(4);
  });

  test("shows the counts in the status bar", () => {
    const editor = new LexionEditor({
      doc: paragraphs("one two"),
      extensions: [StarterKit, CharacterCount.configure({ limit: 10 })]
    });
    const item = editor.getStatusBarItems().find((entry) => entry.key === "character-count");
    expect(item?.text).toBe("7 / 10 characters · 2 words");
    expect(item?.align).toBe("end");

    const hidden = new LexionEditor({
      doc: paragraphs("x"),
      extensions: [StarterKit, CharacterCount.configure({ statusBar: false })]
    });
    expect(hidden.getStatusBarItems().some((entry) => entry.key === "character-count")).toBe(false);
  });

  test("blocks edits past the limit but allows deleting", () => {
    const editor = new LexionEditor({
      doc: paragraphs("abc"),
      extensions: [StarterKit, CharacterCount.configure({ limit: 5 })]
    });
    editor.dispatchTransaction(editor.state.tr.insertText("de", 4));
    expect(editor.doc.textContent).toBe("abcde");
    editor.dispatchTransaction(editor.state.tr.insertText("f", 6));
    expect(editor.doc.textContent).toBe("abcde");
    editor.dispatchTransaction(editor.state.tr.delete(1, 2));
    expect(editor.doc.textContent).toBe("bcde");
  });

  test("an over-limit document can still shrink but not grow", () => {
    const editor = new LexionEditor({
      doc: paragraphs("abcdefgh"),
      extensions: [StarterKit, CharacterCount.configure({ limit: 5 })]
    });
    editor.dispatchTransaction(editor.state.tr.insertText("x", 1));
    expect(editor.doc.textContent).toBe("abcdefgh");
    editor.dispatchTransaction(editor.state.tr.delete(1, 3));
    expect(editor.doc.textContent).toBe("cdefgh");
  });
});

describe("Typography", () => {
  const typed = (input: string, extensions: LexionExtension[] = [StarterKit, Typography]) => {
    const { editor, view } = mount(paragraphs(""), extensions);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    type(view, input);
    return editor.doc.firstChild?.textContent;
  };

  test.each([
    ["a -- b", "a — b"],
    ["wait...", "wait…"],
    ['say "hi"', "say “hi”"],
    ["it's 'ok'", "it’s ‘ok’"],
    ["a -> b <- c => d", "a → b ← c ⇒ d"],
    ["(c) (r) (tm)", "© ® ™"],
    ["1/2 and 3/4 ", "½ and ¾ "],
    ["1/4 ", "¼ "],
    ["+/- != <= >=", "± ≠ ≤ ≥"],
    ["<<x>>", "«x»"],
    ["2x3 and 4 x 5", "2×3 and 4 × 5"]
  ])("%s", (input, expected) => {
    expect(typed(input)).toBe(expected);
  });

  test("fractions need surrounding spaces", () => {
    expect(typed("11/2 ")).toBe("11/2 ");
  });

  test("rules can be replaced or turned off", () => {
    expect(
      typed('"x" -- y', [
        StarterKit,
        Typography.configure({ openDoubleQuote: "«", closeDoubleQuote: "»", emDash: false })
      ])
    ).toBe("«x» -- y");
  });

  test("Backspace right after a replacement restores the typed text", () => {
    const { editor, view } = mount(paragraphs(""), [StarterKit, Typography]);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    type(view, "a--");
    expect(editor.doc.firstChild?.textContent).toBe("a—");
    view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true })
    );
    expect(editor.doc.firstChild?.textContent).toBe("a--");
  });

  test("not in code blocks or inline code", () => {
    const { editor, view } = mount({ type: "doc", content: [{ type: "code_block" }] }, [
      StarterKit,
      Typography
    ]);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    type(view, "a -- b");
    expect(editor.doc.firstChild?.textContent).toBe("a -- b");

    const inline = mount(
      {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "code" }] }] }
        ]
      },
      [StarterKit, Typography]
    );
    inline.view.dispatch(
      inline.view.state.tr.setSelection(TextSelection.create(inline.view.state.doc, 2))
    );
    type(inline.view, "--");
    expect(inline.editor.doc.firstChild?.textContent).toBe("x--");
  });
});

describe("Focus", () => {
  const nested: JSONDocument = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "top" }] },
      {
        type: "blockquote",
        content: [{ type: "paragraph", content: [{ type: "text", text: "inner" }] }]
      }
    ]
  };

  const focusedTags = (view: EditorView, className = "has-focus"): string[] =>
    [...view.dom.querySelectorAll(`.${className}`)].map((element) => element.tagName);

  const focusView = (view: EditorView): void => {
    view.dom.dispatchEvent(new FocusEvent("focus"));
  };

  test("marks the nodes around the selection while focused", () => {
    const { editor, view } = mount(nested, [StarterKit, Focus]);
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 8)));
    expect(focusedTags(view)).toEqual([]);

    focusView(view);
    expect(focusedTags(view)).toEqual(["BLOCKQUOTE", "P"]);

    view.dom.dispatchEvent(new FocusEvent("blur"));
    expect(focusedTags(view)).toEqual([]);
  });

  test("shallowest and deepest modes, custom class, without focus", () => {
    const shallow = mount(nested, [
      StarterKit,
      Focus.configure({ mode: "shallowest", onlyWhenFocused: false, className: "focused" })
    ]);
    shallow.editor.dispatchTransaction(
      shallow.editor.state.tr.setSelection(TextSelection.create(shallow.editor.doc, 8))
    );
    expect(focusedTags(shallow.view, "focused")).toEqual(["BLOCKQUOTE"]);

    const deep = mount(nested, [StarterKit, Focus.configure({ mode: "deepest" })]);
    deep.editor.dispatchTransaction(
      deep.editor.state.tr.setSelection(TextSelection.create(deep.editor.doc, 8))
    );
    focusView(deep.view);
    expect(focusedTags(deep.view)).toEqual(["P"]);
    expect(deep.view.dom.querySelector(".has-focus")?.textContent).toBe("inner");
  });

  test("a selection across blocks marks each of them", () => {
    const { editor, view } = mount(paragraphs("one", "two", "three"), [
      StarterKit,
      Focus.configure({ onlyWhenFocused: false })
    ]);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.doc, 2, 7))
    );
    expect(focusedTags(view)).toEqual(["P", "P"]);
  });
});
