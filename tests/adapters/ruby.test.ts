import { afterEach, describe, expect, test } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { Ruby, StarterKit, rubyPairsOf, type RubyOptions } from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.editor.destroy();
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const mount = (
  content: unknown[] = [{ type: "paragraph" }],
  options: Partial<RubyOptions> = {}
) => {
  const editor = new LexionEditor({
    doc: { type: "doc", content } as JSONDocument,
    extensions: [StarterKit.configure({ trailingNode: false }), Ruby.configure(options)]
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
};

const rubies = (editor: LexionEditor) => {
  const found: unknown[] = [];
  editor.doc.descendants((node) => {
    if (node.type.name === "ruby") {
      found.push(node.attrs["pairs"]);
    }
  });
  return found;
};

describe("Ruby", () => {
  test("per-character annotations round-trip; rp fallbacks are ignored", () => {
    const { editor } = mount();
    editor.setContent(
      "<p>Read <ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby> and " +
        "<ruby>東京<rp>(</rp><rt>Tōkyō</rt><rp>)</rp></ruby>.</p>"
    );
    expect(rubies(editor)).toEqual([
      [
        { base: "漢", text: "かん" },
        { base: "字", text: "じ" }
      ],
      [{ base: "東京", text: "Tōkyō" }]
    ]);
    expect(editor.getHTML()).toBe(
      "<p>Read <ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby> and <ruby>東京<rt>Tōkyō</rt></ruby>.</p>"
    );
    // Plain text is the base text.
    expect(editor.doc.textContent).toBe("Read 漢字 and 東京.");
  });

  test("parentheses: true writes rp fallbacks", () => {
    const { editor } = mount(undefined, { parentheses: true });
    editor.setContent("<p><ruby>漢<rt>kan</rt></ruby></p>");
    expect(editor.getHTML()).toBe("<p><ruby>漢<rp>(</rp><rt>kan</rt><rp>)</rp></ruby></p>");
  });

  test("a base without rt keeps an empty annotation; an empty ruby is dropped", () => {
    const { editor } = mount();
    editor.setContent("<p><ruby>字</ruby><ruby><rt>x</rt></ruby>!</p>");
    expect(rubies(editor)).toEqual([[{ base: "字", text: "" }]]);
  });

  test("attributes from JSON are validated when written", () => {
    expect(
      rubyPairsOf([{ base: "a", text: "b" }, { base: 1 }, null, { base: "", text: "x" }])
    ).toEqual([{ base: "a", text: "b" }]);
    expect(rubyPairsOf("nope")).toEqual([]);
    const { editor } = mount([
      {
        type: "paragraph",
        content: [
          {
            type: "ruby",
            attrs: { pairs: [{ base: "<b>x</b>", text: "<img src=x onerror=alert(1)>" }] }
          }
        ]
      }
    ]);
    expect(editor.getHTML()).toBe(
      "<p><ruby>&lt;b&gt;x&lt;/b&gt;<rt>&lt;img src=x onerror=alert(1)&gt;</rt></ruby></p>"
    );
  });

  test("setRuby annotates selected text, keeping its marks; setRuby on a ruby replaces it", () => {
    const { editor } = mount([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "go " },
          { type: "text", text: "東京", marks: [{ type: "strong" }] }
        ]
      }
    ]);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 4, 6))
    );
    expect(editor.commands.setRuby("とうきょう")).toBe(true);
    expect(rubies(editor)).toEqual([[{ base: "東京", text: "とうきょう" }]]);
    expect(editor.getHTML()).toBe(
      "<p>go <strong><ruby>東京<rt>とうきょう</rt></ruby></strong></p>"
    );
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);

    expect(editor.commands.setRuby("Tōkyō")).toBe(true);
    expect(rubies(editor)).toEqual([[{ base: "東京", text: "Tōkyō" }]]);
    expect(editor.commands.setRuby("  ")).toBe(false);
  });

  test("setRuby needs plain text in one block", () => {
    const { editor } = mount([
      { type: "paragraph", content: [{ type: "text", text: "ab" }] },
      { type: "paragraph", content: [{ type: "text", text: "cd" }] }
    ]);
    expect(editor.commands.setRuby("x")).toBe(false); // empty selection
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2, 6))
    );
    expect(editor.commands.setRuby("x")).toBe(false); // two blocks
  });

  test("unsetRuby turns a ruby back into its base text, selected", () => {
    const { editor } = mount();
    editor.setContent("<p>a<ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby>b</p>");
    expect(editor.commands.unsetRuby()).toBe(false);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 2))
    );
    expect(editor.commands.unsetRuby()).toBe(true);
    expect(editor.getHTML()).toBe("<p>a漢字b</p>");
    const { from, to } = editor.state.selection;
    expect(editor.state.doc.textBetween(from, to)).toBe("漢字");
  });
});
