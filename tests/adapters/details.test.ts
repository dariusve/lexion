import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { Details, StarterKit } from "@lexion-rte/starter-kit";
import { LexionViewController, createLexionWebEditor } from "@lexion-rte/web";

const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const details = (open: boolean, summary: string, ...blocks: unknown[]) => ({
  type: "details",
  attrs: { open },
  content: [
    { type: "details_summary", content: summary ? [{ type: "text", text: summary }] : [] },
    { type: "details_content", content: blocks }
  ]
});

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const mount = (content: unknown[]) => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const editor = new LexionEditor({
    doc: { type: "doc", content } as JSONDocument,
    extensions: [StarterKit.configure({ trailingNode: false }), Details]
  });
  const controller = new LexionViewController({ element, editor });
  cleanups.push(() => {
    controller.destroy();
    editor.destroy();
  });
  return { editor, controller, view: controller.view, dom: controller.view.dom };
};

/** Puts the cursor inside the first text equal to `text`, `offset` characters in. */
const cursorIn = (editor: LexionEditor, text: string, offset = 0) => {
  let target = -1;
  editor.doc.descendants((node, pos) => {
    if (target === -1 && node.isText && node.text === text) {
      target = pos + offset;
    }
  });
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, target))
  );
};

const firstDetails = (editor: LexionEditor) => editor.doc.firstChild!;

describe("Details", () => {
  test("parses and writes <details>, <summary> and the open attribute", () => {
    const { editor } = mount([paragraph("x")]);
    editor.setContent(
      "<details open><summary>Title</summary><p>one</p><p>two</p></details><details><summary>Closed</summary><p>x</p></details>"
    );
    const [open, closed] = [editor.doc.child(0), editor.doc.child(1)];
    expect(open.type.name).toBe("details");
    expect(open.attrs["open"]).toBe(true);
    expect(open.firstChild?.textContent).toBe("Title");
    expect(open.lastChild?.childCount).toBe(2);
    expect(closed.attrs["open"]).toBe(false);
    expect(editor.getHTML()).toBe(
      '<details open=""><summary>Title</summary><div data-type="detailsContent"><p>one</p><p>two</p></div></details>' +
        '<details><summary>Closed</summary><div data-type="detailsContent"><p>x</p></div></details>'
    );
  });

  test("a details without a summary gets an empty one", () => {
    const { editor } = mount([paragraph("x")]);
    editor.setContent("<details><p>body</p></details>");
    const node = firstDetails(editor);
    expect(node.firstChild?.type.name).toBe("details_summary");
    expect(node.firstChild?.textContent).toBe("");
    expect(node.lastChild?.textContent).toBe("body");
  });

  test("setDetails wraps the selected blocks; unsetDetails restores them", () => {
    const { editor } = mount([paragraph("a"), paragraph("b"), paragraph("c")]);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2, 5))
    );
    expect(editor.commands.setDetails()).toBe(true);
    const node = firstDetails(editor);
    expect(node.attrs["open"]).toBe(true);
    expect(node.lastChild?.childCount).toBe(2);
    expect(editor.state.selection.$from.parent.type.name).toBe("details_summary");

    editor.dispatchTransaction(editor.state.tr.insertText("Sum"));
    expect(editor.commands.unsetDetails()).toBe(true);
    expect(editor.doc.toJSON()).toEqual({
      type: "doc",
      content: [paragraph("Sum"), paragraph("a"), paragraph("b"), paragraph("c")]
    });
    expect(editor.commands.unsetDetails()).toBe(false);
  });

  test("toggleDetails opens and closes; closing moves the cursor out of the content", () => {
    const { editor } = mount([details(true, "Title", paragraph("body"))]);
    cursorIn(editor, "body", 2);
    expect(editor.commands.toggleDetails()).toBe(true);
    expect(firstDetails(editor).attrs["open"]).toBe(false);
    expect(editor.state.selection.$from.parent.type.name).toBe("details_summary");
    expect(editor.commands.toggleDetails()).toBe(true);
    expect(firstDetails(editor).attrs["open"]).toBe(true);
  });

  test("the cursor getting into closed content opens it", () => {
    const { editor } = mount([details(false, "Title", paragraph("hidden"))]);
    cursorIn(editor, "hidden", 1);
    expect(firstDetails(editor).attrs["open"]).toBe(true);
  });

  test("Enter in the summary goes to the content; Backspace at its start removes the details", () => {
    const { editor, view } = mount([details(false, "Title", paragraph("body"))]);
    cursorIn(editor, "Title", 5);
    const key = (name: string) =>
      view.someProp("handleKeyDown", (handler) =>
        handler(view, new KeyboardEvent("keydown", { key: name }))
      );
    expect(key("Enter")).toBe(true);
    expect(firstDetails(editor).attrs["open"]).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe("body");
    expect(editor.state.selection.$from.parentOffset).toBe(0);

    cursorIn(editor, "Title", 0);
    expect(key("Backspace")).toBe(true);
    expect(editor.doc.toJSON()).toEqual({
      type: "doc",
      content: [paragraph("Title"), paragraph("body")]
    });
  });

  test("a paragraph input in the summary is handled before the browser splits it", () => {
    // Android Chrome leaves Enter to the browser; the `beforeinput` is the last point to act.
    const { editor, dom } = mount([details(false, "Title", paragraph("body"))]);
    cursorIn(editor, "Title", 5);
    const input = (inputType: string) => {
      const event = new InputEvent("beforeinput", { inputType, cancelable: true, bubbles: true });
      dom.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(input("insertText")).toBe(false);
    expect(input("insertParagraph")).toBe(true);
    expect(firstDetails(editor).attrs["open"]).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe("body");
    // Outside a summary the browser (and ProseMirror's own handling) takes over.
    expect(input("insertParagraph")).toBe(false);
  });

  test("the toggle button opens and closes; read-only only changes the view", () => {
    const { editor, controller, dom } = mount([details(false, "Title", paragraph("body"))]);
    const view = () => dom.querySelector<HTMLElement>(".lexion-details")!;
    const button = () => view().querySelector<HTMLButtonElement>(".lexion-details__toggle")!;
    expect(view().hasAttribute("data-open")).toBe(false);
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(button().getAttribute("aria-label")).toBe("Toggle details");

    button().click();
    expect(firstDetails(editor).attrs["open"]).toBe(true);
    expect(view().hasAttribute("data-open")).toBe(true);

    controller.setReadOnly(true);
    button().click();
    expect(firstDetails(editor).attrs["open"]).toBe(true);
    expect(view().hasAttribute("data-open")).toBe(false);
    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  test("the web stylesheet hides closed content", () => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    const web = createLexionWebEditor({ element });
    cleanups.push(() => web.destroy());
    const styles = document.getElementById("lexion-web-editor-styles")?.textContent ?? "";
    expect(styles).toContain(
      '.lexion-details:not([data-open]) > .lexion-details__body > [data-type="detailsContent"]'
    );
  });
});

describe("Details on the server", () => {
  test("nested details parse and write the same way", async () => {
    const { generateHTML } = await import("@lexion-rte/tools");
    const { generateJSON } = await import("@lexion-rte/tools/server");
    const extensions = [StarterKit.configure({ trailingNode: false }), Details];
    const html =
      '<details open=""><summary>Outer</summary><div data-type="detailsContent">' +
      '<details><summary>Inner</summary><div data-type="detailsContent"><p>deep</p></div></details>' +
      "</div></details>";
    const json = generateJSON(html, extensions);
    type Shape = { type: string; content?: Shape[] };
    const outer = (json as Shape).content?.[0];
    expect(outer?.type).toBe("details");
    expect(outer?.content?.[1]?.content?.[0]?.type).toBe("details");
    expect(generateHTML(json, extensions)).toBe(html);
  });
});
