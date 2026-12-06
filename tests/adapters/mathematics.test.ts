import { afterEach, describe, expect, test, vi } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  Mathematics,
  lexionMathClassNames as classes,
  type MathematicsOptions,
  type MathRenderer
} from "@lexion-rte/starter-kit/mathematics";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.editor.destroy();
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const text = (value: string) => ({ type: "text", text: value });
const inline = (latex: string) => ({ type: "inline_math", attrs: { latex } });
const block = (latex: string) => ({ type: "block_math", attrs: { latex } });

/** Fake renderer: wraps the LaTeX in a marker so tests can see it ran. */
const render: MathRenderer = (latex, element, { displayMode }) => {
  if (latex.includes("\\bad")) {
    throw new Error("Undefined control sequence");
  }
  element.textContent = `[${displayMode ? "display" : "inline"}:${latex}]`;
};

const mount = (content: unknown[], options: Partial<MathematicsOptions> = { render }) => {
  const editor = new LexionEditor({
    doc: { type: "doc", content } as JSONDocument,
    extensions: [StarterKit.configure({ trailingNode: false }), Mathematics.configure(options)]
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view, controller };
};

const type = (view: EditorView, value: string): void => {
  for (const char of value) {
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (handler) =>
      handler(view, from, to, char, () => view.state.tr.insertText(char, from, to))
    );
    if (!handled) {
      view.dispatch(view.state.tr.insertText(char, from, to));
    }
  }
};

const key = (view: EditorView, name: string) =>
  view.someProp("handleKeyDown", (handler) =>
    handler(view, new KeyboardEvent("keydown", { key: name }))
  );

const mathElements = (view: EditorView) =>
  Array.from(view.dom.querySelectorAll<HTMLElement>(`.${classes.root}`));

describe("Mathematics", () => {
  test("HTML round trip keeps the LaTeX; text output is the source", () => {
    const { editor } = mount([paragraph(text("E = "), inline("mc^2")), block("\\int_0^1 x\\,dx")]);
    expect(editor.getHTML()).toBe(
      '<p>E = <span data-type="inline-math" data-latex="mc^2">mc^2</span></p>' +
        '<div data-type="block-math" data-latex="\\int_0^1 x\\,dx">\\int_0^1 x\\,dx</div>'
    );
    editor.setContent(editor.getHTML());
    expect(editor.doc.child(0).child(1).attrs["latex"]).toBe("mc^2");
    expect(editor.doc.child(1).attrs["latex"]).toBe("\\int_0^1 x\\,dx");
    expect(editor.doc.child(0).textContent).toBe("E = mc^2");
  });

  test("the app's renderer draws formulas; errors and empty formulas show text", () => {
    const { view } = mount([paragraph(inline("a+b"), inline("\\bad"), inline(""))]);
    const [ok, bad, empty] = mathElements(view);
    expect(ok?.textContent).toBe("[inline:a+b]");
    expect(bad?.textContent).toBe("\\bad");
    expect(bad?.querySelector(`.${classes.error}`)?.getAttribute("title")).toBe(
      "Undefined control sequence"
    );
    expect(empty?.textContent).toBe("Empty formula");

    const block = mount([{ type: "block_math", attrs: { latex: "x" } }]);
    expect(mathElements(block.view)[0]?.textContent).toBe("[display:x]");
  });

  test("without a renderer the source is shown", () => {
    const { view } = mount([paragraph(inline("x^2"))], {});
    expect(mathElements(view)[0]?.textContent).toBe("x^2");
  });

  test("insert and update commands", () => {
    const { editor } = mount([paragraph(text("ab"))]);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2))
    );
    expect(editor.commands.insertInlineMath("x")).toBe(true);
    expect(editor.doc.child(0).child(1).attrs["latex"]).toBe("x");

    expect(editor.commands.updateMath("y")).toBe(false); // nothing selected
    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 2))
    );
    expect(editor.commands.updateMath("y")).toBe(true);
    expect(editor.doc.child(0).child(1).attrs["latex"]).toBe("y");

    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.atEnd(editor.doc)));
    expect(editor.commands.insertBlockMath("z")).toBe(true);
    expect(editor.doc.lastChild?.type.name).toBe("block_math");
  });

  test("input rules: $…$ makes inline math, $$ and a space an empty block", () => {
    const { editor, view } = mount([paragraph()]);
    view.dispatch(view.state.tr.setSelection(TextSelection.atStart(view.state.doc)));
    type(view, "cost $5 and $6, area $\\pi r^2$ ok");
    const first = editor.doc.child(0);
    const formulas: string[] = [];
    first.descendants((node) => {
      if (node.type.name === "inline_math") {
        formulas.push(String(node.attrs["latex"]));
      }
    });
    expect(formulas).toEqual(["\\pi r^2"]);
    expect(first.textContent).toBe("cost $5 and $6, area \\pi r^2 ok");

    const other = mount([paragraph()]);
    other.view.dispatch(
      other.view.state.tr.setSelection(TextSelection.atStart(other.view.state.doc))
    );
    type(other.view, "$$ ");
    expect(other.editor.doc.child(0).type.name).toBe("block_math");
    expect(other.editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  test("Enter on a selected formula edits its LaTeX; Enter saves, Escape cancels", () => {
    const { editor, view } = mount([paragraph(text("a"), inline("x"), text("b"))]);
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 2)));
    expect(key(view, "Enter")).toBe(true);
    const input = view.dom.querySelector<HTMLInputElement>(`.${classes.source}`)!;
    expect(input.value).toBe("x");
    input.value = "x^2";
    input.dispatchEvent(new Event("input"));
    // The preview follows the field.
    expect(view.dom.querySelector(`.${classes.preview}`)?.textContent).toBe("[inline:x^2]");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(editor.doc.child(0).child(1).attrs["latex"]).toBe("x^2");
    expect(view.dom.querySelector(`.${classes.source}`)).toBeNull();
    expect(editor.state.selection.from).toBe(3);

    // Escape keeps the old value.
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 2)));
    key(view, "Enter");
    const again = view.dom.querySelector<HTMLInputElement>(`.${classes.source}`)!;
    again.value = "changed";
    again.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(editor.doc.child(0).child(1).attrs["latex"]).toBe("x^2");
    expect(view.dom.querySelector(`.${classes.preview}`)?.textContent).toBe("[inline:x^2]");
  });

  test("block formulas edit in a textarea; Mod-Enter saves; read-only does not edit", () => {
    const { editor, view, controller } = mount([block("a")]);
    const element = mathElements(view)[0]!;
    element.dispatchEvent(new MouseEvent("dblclick"));
    const area = view.dom.querySelector<HTMLTextAreaElement>(`textarea.${classes.source}`)!;
    area.value = "a\\\\b";
    area.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(editor.doc.child(0).attrs["latex"]).toBe("a"); // plain Enter is a new line
    area.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true }));
    expect(editor.doc.child(0).attrs["latex"]).toBe("a\\\\b");

    controller.setReadOnly(true);
    mathElements(view)[0]!.dispatchEvent(new MouseEvent("dblclick"));
    expect(view.dom.querySelector(`.${classes.source}`)).toBeNull();
  });

  test("the renderer gets display mode; a spy sees each formula", () => {
    const spy = vi.fn<MathRenderer>((latex, element) => {
      element.textContent = latex;
    });
    mount([paragraph(inline("i")), block("b")], { render: spy });
    expect(spy.mock.calls.map(([latex, , options]) => [latex, options.displayMode])).toEqual([
      ["i", false],
      ["b", true]
    ]);
  });
});
