import { afterEach, describe, expect, test } from "vitest";
import { DOMParser as SchemaDOMParser, DOMSerializer } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  Color,
  FontFamily,
  FontSize,
  Highlight,
  StarterKit,
  Subscript,
  Superscript,
  TextAlign,
  TextStyle,
  isSafeCssValue
} from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const formatting: LexionExtension[] = [
  StarterKit,
  TextStyle,
  Color,
  FontFamily,
  FontSize,
  Highlight,
  TextAlign,
  Subscript,
  Superscript
];

const textDoc = (text: string): JSONDocument => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }]
});

const create = (doc: JSONDocument = textDoc("Hello world"), extensions = formatting) =>
  new LexionEditor({ doc, extensions });

const select = (editor: LexionEditor, from: number, to = from): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.doc, from, to))
  );
};

const html = (editor: LexionEditor): string => {
  const container = document.createElement("div");
  container.appendChild(
    DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.doc.content)
  );
  return container.innerHTML;
};

/** Inline style properties of the first element matching `selector` in the rendered HTML. */
const styleOf = (editor: LexionEditor, selector: string): Record<string, string> => {
  const container = document.createElement("div");
  container.innerHTML = html(editor);
  const element = container.querySelector<HTMLElement>(selector);
  const styles: Record<string, string> = {};
  if (element) {
    for (const property of Array.from(element.style)) {
      styles[property] = element.style.getPropertyValue(property);
    }
  }
  return styles;
};

const parse = (editor: LexionEditor, markup: string): JSONDocument => {
  const container = document.createElement("div");
  container.innerHTML = markup;
  return SchemaDOMParser.fromSchema(editor.schema).parse(container).toJSON() as JSONDocument;
};

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

describe("isSafeCssValue", () => {
  test("accepts plain values and rejects anything that could add declarations", () => {
    for (const value of ["#e11d48", "rgb(1, 2, 3)", "Georgia, serif", "18px", "1.2em", "red"]) {
      expect(isSafeCssValue(value)).toBe(true);
    }
    for (const value of [
      "red; position: fixed",
      "url(https://x)",
      "expression(alert(1))",
      "red}",
      "a\\62 c",
      "",
      "x".repeat(101),
      42
    ]) {
      expect(isSafeCssValue(value)).toBe(false);
    }
  });
});

describe("TextStyle with Color, FontFamily and FontSize", () => {
  test("styles the selection and merges attributes in one span", () => {
    const editor = create();
    select(editor, 1, 6);
    expect(editor.commands.setColor("#e11d48")).toBe(true);
    expect(editor.commands.setFontSize("18px")).toBe(true);
    expect(editor.commands.setFontFamily("Georgia, serif")).toBe(true);
    expect(editor.getAttributes("textStyle")).toEqual({
      color: "#e11d48",
      fontFamily: "Georgia, serif",
      fontSize: "18px"
    });
    expect(styleOf(editor, "span")).toEqual({
      color: "rgb(225, 29, 72)",
      "font-family": "Georgia, serif",
      "font-size": "18px"
    });
    expect(editor.doc.textContent).toBe("Hello world");
  });

  test("unsetting the last style removes the span", () => {
    const editor = create();
    select(editor, 1, 6);
    editor.commands.setColor("red");
    editor.commands.setFontSize("12px");
    editor.commands.unsetColor();
    expect(editor.getAttributes("textStyle")).toEqual({
      color: null,
      fontFamily: null,
      fontSize: "12px"
    });
    editor.commands.unsetFontSize();
    expect(editor.isActive("textStyle")).toBe(false);
    expect(html(editor)).toBe("<p>Hello world</p>");
  });

  test("a cursor sets the style for the next typed text", () => {
    const editor = create();
    select(editor, 12);
    editor.commands.setColor("blue");
    editor.dispatchTransaction(editor.state.tr.insertText("!"));
    expect(styleOf(editor, "span")).toEqual({ color: "blue" });
    expect(html(editor)).toMatch(/^<p>Hello world<span [^>]+>!<\/span><\/p>$/);
  });

  test("rejects unsafe values from commands, JSON and pasted HTML", () => {
    const editor = create();
    select(editor, 1, 6);
    expect(editor.commands.setColor("red; position: fixed")).toBe(false);

    const fromJSON = create({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "x",
              marks: [{ type: "textStyle", attrs: { color: "red; background: url(x)" } }]
            }
          ]
        }
      ]
    });
    expect(html(fromJSON)).toBe("<p><span>x</span></p>");

    expect(
      parse(editor, '<p><span style="color: red; font-size: 14px">a</span></p>')
    ).toMatchObject({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "a",
              marks: [
                { type: "textStyle", attrs: { color: "red", fontFamily: null, fontSize: "14px" } }
              ]
            }
          ]
        }
      ]
    });
  });

  test("does nothing in code blocks", () => {
    const editor = create({
      type: "doc",
      content: [{ type: "code_block", content: [{ type: "text", text: "code" }] }]
    });
    select(editor, 1, 5);
    expect(editor.commands.setColor("red")).toBe(false);
  });
});

describe("Highlight", () => {
  test("toggles, sets and unsets", () => {
    const editor = create();
    select(editor, 1, 6);
    expect(editor.commands.toggleHighlight()).toBe(true);
    expect(html(editor)).toBe("<p><mark>Hello</mark> world</p>");
    editor.commands.toggleHighlight();
    expect(editor.isActive("highlight")).toBe(false);
    editor.commands.setHighlight();
    editor.commands.unsetHighlight();
    expect(html(editor)).toBe("<p>Hello world</p>");
  });

  test("multicolor keeps a safe color", () => {
    const editor = create(textDoc("Hello"), [
      StarterKit,
      Highlight.configure({ multicolor: true })
    ]);
    select(editor, 1, 6);
    editor.commands.setHighlight({ color: "#fde047" });
    expect(styleOf(editor, "mark")).toEqual({
      "background-color": "rgb(253, 224, 71)",
      color: "inherit"
    });
    expect(html(editor)).toContain('data-color="#fde047"');
    editor.commands.setHighlight({ color: "red; x: y" });
    expect(editor.getAttributes("highlight")).toEqual({ color: null });
    expect(parse(editor, '<p><mark data-color="#a7f3d0">x</mark></p>')["content"]).toMatchObject([
      { content: [{ marks: [{ type: "highlight", attrs: { color: "#a7f3d0" } }] }] }
    ]);
  });

  test("==text== typed in a view highlights", () => {
    const editor = create({ type: "doc", content: [{ type: "paragraph" }] });
    const element = document.createElement("div");
    document.body.appendChild(element);
    const controller = new LexionViewController({ element, editor });
    controllers.push(controller);
    const view: EditorView = controller.view;
    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    for (const char of "==hi==") {
      const { from, to } = view.state.selection;
      const handled = view.someProp("handleTextInput", (handler) =>
        handler(view, from, to, char, () => view.state.tr.insertText(char, from, to))
      );
      if (!handled) {
        view.dispatch(view.state.tr.insertText(char, from, to));
      }
    }
    expect(view.dom.querySelector("mark")?.textContent).toBe("hi");
  });
});

describe("TextAlign", () => {
  test("aligns the selected paragraphs and headings", () => {
    const editor = create({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "T" }] },
        { type: "paragraph", content: [{ type: "text", text: "p" }] }
      ]
    });
    select(editor, 1, 5);
    expect(editor.commands.setTextAlign("center")).toBe(true);
    expect(styleOf(editor, "h1")).toEqual({ "text-align": "center" });
    expect(styleOf(editor, "p")).toEqual({ "text-align": "center" });
    // isActive needs every selected textblock to match, so check the heading alone.
    select(editor, 1);
    expect(editor.isActive("heading", { textAlign: "center" })).toBe(true);
    select(editor, 1, 5);
    editor.commands.unsetTextAlign();
    expect(html(editor)).toBe("<h1>T</h1><p>p</p>");
  });

  test("rejects unknown alignments and parses known ones", () => {
    const editor = create();
    select(editor, 2);
    expect(editor.can().setTextAlign("diagonal" as "left")).toBe(false);
    expect(
      parse(editor, '<p style="text-align: right">r</p><p style="text-align: weird">w</p>')[
        "content"
      ]
    ).toMatchObject([{ attrs: { textAlign: "right" } }, { attrs: { textAlign: null } }]);
  });

  test("respects configured types", () => {
    const editor = create(textDoc("x"), [StarterKit, TextAlign.configure({ types: ["heading"] })]);
    select(editor, 1);
    expect(editor.commands.setTextAlign("right")).toBe(false);
  });
});

describe("Subscript and Superscript", () => {
  test("toggle and exclude each other", () => {
    const editor = create(textDoc("H2O"));
    select(editor, 2, 3);
    editor.commands.toggleSubscript();
    expect(html(editor)).toBe("<p>H<sub>2</sub>O</p>");
    editor.commands.toggleSuperscript();
    expect(html(editor)).toBe("<p>H<sup>2</sup>O</p>");
    expect(
      parse(editor, '<p>x<span style="vertical-align: sub">1</span></p>')["content"]
    ).toMatchObject([{ content: [{ text: "x" }, { text: "1", marks: [{ type: "subscript" }] }] }]);
  });
});
