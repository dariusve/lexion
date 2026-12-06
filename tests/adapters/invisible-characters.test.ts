import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  InvisibleCharacters,
  StarterKit,
  areInvisibleCharactersVisible,
  invisibleCharacterClassNames as classes
} from "@lexion-rte/starter-kit";
import {
  createInvisibleCharactersToolbarItem,
  createLexionToolbar,
  lexionToolbarAppearance
} from "@lexion-rte/ui";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";

const doc: JSONDocument = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "a b c" },
        { type: "hard_break" },
        { type: "text", text: "d" }
      ]
    },
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "x y" }] }
  ]
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const mount = (
  extensions: readonly LexionExtension[] = [InvisibleCharacters],
  content: JSONDocument = doc
): { editor: LexionEditor; web: LexionWebEditor; dom: HTMLElement } => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const editor = new LexionEditor({
    doc: content,
    extensions: [StarterKit.configure({ trailingNode: false }), ...extensions]
  });
  const web = createLexionWebEditor({ element, editor });
  cleanups.push(() => {
    web.destroy();
    editor.destroy();
  });
  return { editor, web, dom: element.querySelector<HTMLElement>(".ProseMirror")! };
};

const count = (dom: HTMLElement, className: string): number =>
  dom.querySelectorAll(`.${className}`).length;

const counts = (dom: HTMLElement) => ({
  space: count(dom, classes.space),
  nbsp: count(dom, classes.nonBreakingSpace),
  hardBreak: count(dom, classes.hardBreak),
  paragraph: count(dom, classes.paragraph)
});

describe("InvisibleCharacters", () => {
  test("marks spaces, non-breaking spaces, hard breaks and text block ends", () => {
    const { editor, dom } = mount();
    expect(counts(dom)).toEqual({ space: 2, nbsp: 1, hardBreak: 1, paragraph: 2 });
    expect(dom.querySelector(`.${classes.space}`)?.textContent).toBe(" ");
    // Marks are drawn by CSS: no text added to the document or its HTML.
    expect(editor.doc.textContent).toBe("a b cdx y");
    expect(editor.getHTML()).not.toContain("lexion-invisible");
    expect(areInvisibleCharactersVisible(editor.state)).toBe(true);
  });

  test("toggle, show and hide; not undo steps", () => {
    const { editor, dom } = mount();
    expect(editor.commands.toggleInvisibleCharacters()).toBe(true);
    expect(areInvisibleCharactersVisible(editor.state)).toBe(false);
    expect(dom.querySelector("[class^='lexion-invisible']")).toBeNull();

    editor.commands.showInvisibleCharacters();
    expect(counts(dom).space).toBe(2);
    editor.commands.hideInvisibleCharacters();
    expect(counts(dom).space).toBe(0);
    expect(editor.can("undo")).toBe(false);
  });

  test("follows edits: typing, splitting and joining blocks", () => {
    const { editor, dom } = mount();
    // Type a space at the end of the heading.
    const headingEnd = editor.doc.content.size - 1;
    editor.dispatchTransaction(editor.state.tr.insertText(" z", headingEnd));
    expect(counts(dom)).toMatchObject({ space: 3, paragraph: 2 });

    // Split the first paragraph after "a b".
    editor.dispatchTransaction(editor.state.tr.split(4));
    expect(counts(dom)).toMatchObject({ space: 3, nbsp: 1, paragraph: 3 });

    // Delete the space in "a b": the first paragraph has none left.
    editor.dispatchTransaction(editor.state.tr.delete(2, 3));
    expect(counts(dom)).toMatchObject({ space: 2, paragraph: 3 });

    // Join the paragraphs again.
    const firstEnd = editor.doc.child(0).nodeSize;
    editor.dispatchTransaction(editor.state.tr.join(firstEnd));
    expect(counts(dom)).toMatchObject({ space: 2, nbsp: 1, paragraph: 2 });

    // Replacing the whole document rebuilds the marks.
    editor.setContent("<p>one two three</p>");
    expect(counts(dom)).toEqual({ space: 2, nbsp: 0, hardBreak: 0, paragraph: 1 });
  });

  test("options choose the marks and the initial state", () => {
    const { editor, dom } = mount([
      InvisibleCharacters.configure({ visible: false, space: false, paragraph: false })
    ]);
    expect(dom.querySelector("[class^='lexion-invisible']")).toBeNull();
    editor.commands.showInvisibleCharacters();
    expect(counts(dom)).toEqual({ space: 0, nbsp: 1, hardBreak: 1, paragraph: 0 });
  });

  test("selection changes keep the marks; without the extension the commands fail", () => {
    const { editor, dom } = mount();
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2, 5))
    );
    expect(counts(dom).space).toBe(2);

    const plain = mount([]);
    expect(plain.editor.can("toggleInvisibleCharacters")).toBe(false);
    expect(areInvisibleCharactersVisible(plain.editor.state)).toBe(false);
  });

  test("the web stylesheet draws the marks", () => {
    mount();
    const styles = document.getElementById("lexion-web-editor-styles")?.textContent ?? "";
    for (const className of Object.values(classes)) {
      expect(styles).toContain(`.${className}::before`);
    }
    expect(styles).toContain("--lexion-invisible-characters-color");
  });
});

describe("invisible characters toolbar item", () => {
  test("toggles the marks and shows as pressed while they are visible", () => {
    const { editor, web } = mount();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const toolbar = createLexionToolbar({
      element: host,
      editor: web,
      items: [createInvisibleCharactersToolbarItem()]
    });
    cleanups.push(() => toolbar.destroy());
    // The toolbar renders its buttons again on updates: look the button up each time.
    const button = () =>
      host.querySelector<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.itemIdAttribute}="invisible-characters"]`
      )!;
    expect(button().getAttribute("aria-pressed")).toBe("true");

    button().click();
    expect(areInvisibleCharactersVisible(editor.state)).toBe(false);
    expect(button().getAttribute("aria-pressed")).toBe("false");
  });

  test("is disabled without the extension", () => {
    const { web } = mount([]);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const toolbar = createLexionToolbar({
      element: host,
      editor: web,
      items: [createInvisibleCharactersToolbarItem({ withLabel: false })]
    });
    cleanups.push(() => toolbar.destroy());
    const button = host.querySelector<HTMLButtonElement>(
      `button[${lexionToolbarAppearance.itemIdAttribute}="invisible-characters"]`
    )!;
    expect(button.disabled).toBe(true);
  });
});
