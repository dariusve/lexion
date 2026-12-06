import { TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { FindReplace, StarterKit, findMatches, getFindState } from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const paragraphs = (...texts: string[]): JSONDocument => ({
  type: "doc",
  content: texts.map((text) => ({
    type: "paragraph",
    ...(text ? { content: [{ type: "text", text }] } : {})
  }))
});

const create = (doc: JSONDocument) =>
  new LexionEditor({ doc, extensions: [StarterKit, FindReplace] });

const texts = (editor: LexionEditor): string[] =>
  editor.doc.content.content.map((node) => node.textContent);

const matchedText = (editor: LexionEditor): string[] =>
  getFindState(editor.state).matches.map((match) => editor.doc.textBetween(match.from, match.to));

const selectedText = (editor: LexionEditor): string => {
  const { from, to } = editor.state.selection;
  return editor.doc.textBetween(from, to);
};

describe("findMatches", () => {
  const doc = create(paragraphs("Cat concatenate cat", "CAT. cat-like")).doc;

  test("is case-insensitive by default and can match case", () => {
    expect(findMatches(doc, "cat")).toHaveLength(5);
    expect(findMatches(doc, "cat", { caseSensitive: true })).toHaveLength(3);
  });

  test("whole words, in any script", () => {
    expect(findMatches(doc, "cat", { wholeWord: true })).toHaveLength(4);
    const accented = create(paragraphs("café cafés")).doc;
    expect(findMatches(accented, "café", { wholeWord: true })).toHaveLength(1);
  });

  test("regular expressions, invalid ones find nothing", () => {
    expect(findMatches(doc, "c.t", { regex: true })).toHaveLength(5);
    expect(findMatches(doc, "(", { regex: true })).toEqual([]);
    expect(findMatches(doc, "(", {})).toEqual([]);
    expect(findMatches(doc, "x*", { regex: true })).toEqual([]);
  });

  test("special characters are literal without regex", () => {
    const special = create(paragraphs("a.b axb (c) $5")).doc;
    expect(findMatches(special, "a.b")).toHaveLength(1);
    expect(findMatches(special, "(c)")).toHaveLength(1);
    expect(findMatches(special, "$5")).toHaveLength(1);
  });

  test("an empty query finds nothing", () => {
    expect(findMatches(doc, "")).toEqual([]);
  });

  test("matches stay inside a block and across marks", () => {
    const editor = new LexionEditor({
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "bo" },
              { type: "text", text: "ld", marks: [{ type: "strong" }] }
            ]
          },
          { type: "paragraph", content: [{ type: "text", text: "end" }] },
          { type: "paragraph", content: [{ type: "text", text: "start" }] }
        ]
      },
      extensions: [StarterKit, FindReplace]
    });
    expect(findMatches(editor.doc, "bold")).toEqual([{ from: 1, to: 5 }]);
    expect(findMatches(editor.doc, "endstart")).toEqual([]);
  });

  test("inline nodes count as one character", () => {
    const editor = new LexionEditor({
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "a" },
              { type: "image", attrs: { src: "https://example.com/x.png" } },
              { type: "text", text: "b" },
              { type: "hard_break" },
              { type: "text", text: "ab" }
            ]
          }
        ]
      },
      extensions: [StarterKit, FindReplace]
    });
    expect(findMatches(editor.doc, "ab")).toEqual([{ from: 5, to: 7 }]);
    expect(findMatches(editor.doc, "a.b", { regex: true })).toEqual([{ from: 1, to: 4 }]);
  });
});

describe("FindReplace commands", () => {
  test("find highlights every match and picks the one at the selection", () => {
    const editor = create(paragraphs("one two one", "one"));
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 3)));
    expect(editor.commands.find("one")).toBe(true);
    const state = getFindState(editor.state);
    expect(state.query).toBe("one");
    expect(state.matches).toHaveLength(3);
    expect(state.activeIndex).toBe(1);
    expect(matchedText(editor)).toEqual(["one", "one", "one"]);
  });

  test("findNext and findPrevious select matches and wrap around", () => {
    const editor = create(paragraphs("a1 a2", "a3"));
    editor.commands.find("a");
    expect(getFindState(editor.state).activeIndex).toBe(0);

    editor.commands.findNext();
    expect(editor.state.selection.from).toBe(1);
    expect(getFindState(editor.state).activeIndex).toBe(0);
    editor.commands.findNext();
    expect(getFindState(editor.state).activeIndex).toBe(1);
    editor.commands.findNext();
    expect(getFindState(editor.state).activeIndex).toBe(2);
    expect(editor.state.selection.from).toBe(8);
    editor.commands.findNext();
    expect(getFindState(editor.state).activeIndex).toBe(0);
    editor.commands.findPrevious();
    expect(getFindState(editor.state).activeIndex).toBe(2);
    expect(selectedText(editor)).toBe("a");
  });

  test("navigation needs matches", () => {
    const editor = create(paragraphs("abc"));
    expect(editor.can().findNext()).toBe(false);
    editor.commands.find("zzz");
    expect(editor.commands.findNext()).toBe(false);
    expect(editor.commands.replace("x")).toBe(false);
    expect(editor.commands.replaceAll("x")).toBe(false);
  });

  test("replace changes the current match and moves to the next one", () => {
    const editor = create(paragraphs("cat cat", "cat"));
    editor.commands.find("cat");
    editor.commands.findNext();
    editor.commands.findNext();
    expect(getFindState(editor.state).activeIndex).toBe(1);

    expect(editor.commands.replace("dog")).toBe(true);
    expect(texts(editor)).toEqual(["cat dog", "cat"]);
    expect(getFindState(editor.state).matches).toHaveLength(2);
    expect(getFindState(editor.state).activeIndex).toBe(1);
    expect(editor.state.selection.from).toBe(10);

    editor.commands.replace("dog");
    expect(texts(editor)).toEqual(["cat dog", "dog"]);
    // Wraps to the first match.
    expect(getFindState(editor.state).activeIndex).toBe(0);
    editor.commands.replace("dog");
    expect(texts(editor)).toEqual(["dog dog", "dog"]);
    expect(getFindState(editor.state).matches).toEqual([]);
  });

  test("replaceAll is one undo step and keeps marks", () => {
    const editor = new LexionEditor({
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "colour " },
              { type: "text", text: "colour", marks: [{ type: "strong" }] }
            ]
          },
          { type: "paragraph", content: [{ type: "text", text: "Colour" }] }
        ]
      },
      extensions: [StarterKit, FindReplace]
    });
    editor.commands.find("colour");
    expect(editor.commands.replaceAll("color")).toBe(true);
    expect(texts(editor)).toEqual(["color color", "color"]);
    expect(editor.doc.firstChild?.lastChild?.toJSON()).toEqual({
      type: "text",
      text: "color",
      marks: [{ type: "strong" }]
    });
    expect(getFindState(editor.state).matches).toEqual([]);

    editor.commands.undo();
    expect(texts(editor)).toEqual(["colour colour", "Colour"]);
    // The search is still active after undo.
    expect(getFindState(editor.state).matches).toHaveLength(3);
  });

  test("an empty replacement deletes the matches", () => {
    const editor = create(paragraphs("a-b-c"));
    editor.commands.find("-");
    editor.commands.replaceAll("");
    expect(texts(editor)).toEqual(["abc"]);
  });

  test("regex replacements expand groups; literal ones do not", () => {
    const editor = create(paragraphs("2024-01-31 and 1999-12-01"));
    editor.commands.find("(\\d{4})-(\\d{2})-(\\d{2})", { regex: true });
    editor.commands.replaceAll("$3/$2/$1");
    expect(texts(editor)).toEqual(["31/01/2024 and 01/12/1999"]);

    const literal = create(paragraphs("price"));
    literal.commands.find("price");
    literal.commands.replaceAll("$1 $&");
    expect(texts(literal)).toEqual(["$1 $&"]);
  });

  test("editing the document updates the matches", () => {
    const editor = create(paragraphs("aa bb"));
    editor.commands.find("b");
    expect(getFindState(editor.state).matches).toHaveLength(2);
    editor.dispatchTransaction(editor.state.tr.insertText("b", 1));
    expect(getFindState(editor.state).matches).toHaveLength(3);
  });

  test("clearFind removes the search and is not an undo step", () => {
    const editor = create(paragraphs("abc"));
    expect(editor.can().clearFind()).toBe(false);
    editor.commands.find("b");
    expect(editor.commands.clearFind()).toBe(true);
    expect(getFindState(editor.state)).toMatchObject({ query: "", matches: [], activeIndex: -1 });
    expect(editor.can().undo()).toBe(false);
  });

  test("getFindState without the extension is empty", () => {
    const editor = new LexionEditor({ doc: paragraphs("abc"), extensions: [StarterKit] });
    expect(getFindState(editor.state).matches).toEqual([]);
  });
});

describe("FindReplace decorations", () => {
  const controllers: LexionViewController[] = [];
  afterEach(() => {
    for (const controller of controllers.splice(0)) {
      controller.destroy();
    }
    document.body.innerHTML = "";
  });

  test("marks matches and the current match", () => {
    const editor = new LexionEditor({
      doc: paragraphs("one two one"),
      extensions: [StarterKit, FindReplace.configure({ className: "hit" })]
    });
    const element = document.createElement("div");
    document.body.appendChild(element);
    const controller = new LexionViewController({ element, editor });
    controllers.push(controller);
    const dom = controller.view.dom;

    editor.commands.find("one");
    expect(dom.querySelectorAll(".hit")).toHaveLength(2);
    expect(dom.querySelectorAll(".lexion-find-match--active")).toHaveLength(1);
    expect(dom.querySelector(".lexion-find-match--active")?.textContent).toBe("one");

    editor.commands.clearFind();
    expect(dom.querySelectorAll(".hit")).toHaveLength(0);
  });
});
