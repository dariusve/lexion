import { describe, expect, test, vi } from "vitest";
import { undoDepth } from "prosemirror-history";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitCommandNames as cmd, starterKitExtension } from "@lexion-rte/starter-kit";
import {
  DEFAULT_EDITOR_ARIA_LABEL,
  LexionViewController,
  createLexionWebEditor
} from "@lexion-rte/web";

import { createDoc } from "../helpers/documents.js";

const headingOnlyDoc = (): JSONDocument => ({
  type: "doc",
  content: [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] }]
});

const invalidDoc: JSONDocument = {
  type: "doc",
  content: [{ type: "text", text: "text directly in doc" }]
};

describe("LexionViewController", () => {
  test("the editable area has an accessible name by default", () => {
    const element = document.createElement("div");
    const controller = new LexionViewController({ element });
    expect(controller.view.dom.getAttribute("aria-label")).toBe(DEFAULT_EDITOR_ARIA_LABEL);
    controller.destroy();

    const labelled = new LexionViewController({ element, ariaLabelledBy: "title" });
    expect(labelled.view.dom.hasAttribute("aria-label")).toBe(false);
    expect(labelled.view.dom.getAttribute("aria-labelledby")).toBe("title");
    labelled.destroy();
  });

  test("setValue validates like setJSON and keeps the current document", () => {
    const element = document.createElement("div");
    const onChange = vi.fn();
    const controller = new LexionViewController({
      element,
      defaultValue: createDoc("keep"),
      onChange
    });
    const before = controller.editor.state;

    expect(() => controller.setValue(invalidDoc)).toThrow(/^Invalid document: /);

    expect(controller.editor.state).toBe(before);
    expect(controller.view.state).toBe(before);
    expect(onChange).not.toHaveBeenCalled();
    // A rejected value is not remembered as applied.
    expect(() => controller.setValue(invalidDoc)).toThrow(/^Invalid document: /);
    controller.destroy();
  });

  test("an invalid initial value throws", () => {
    const element = document.createElement("div");
    expect(() => new LexionViewController({ element, value: invalidDoc })).toThrow(
      /^Invalid document: /
    );
  });

  test("normalization (trailing paragraph) never reaches onChange", () => {
    const element = document.createElement("div");
    const onChange = vi.fn();
    const editor = new LexionEditor({ extensions: [starterKitExtension] });
    const controller = new LexionViewController({
      element,
      editor,
      value: headingOnlyDoc(),
      onChange
    });

    expect(controller.editor.doc.lastChild?.type.name).toBe("paragraph");
    controller.setValue(createDoc("next"));
    controller.setValue(headingOnlyDoc());

    expect(onChange).not.toHaveBeenCalled();
    expect(undoDepth(controller.editor.state)).toBe(0);
    controller.destroy();
    editor.destroy();
  });

  test("re-sending an equal controlled value that the editor normalized keeps history", () => {
    const element = document.createElement("div");
    const editor = new LexionEditor({ extensions: [starterKitExtension] });
    const controller = new LexionViewController({ element, editor, value: headingOnlyDoc() });
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 3)));
    editor.dispatchTransaction(editor.state.tr.insertText("!"));
    expect(undoDepth(editor.state)).toBe(1);

    // A new object with the same content as the current document: no reset.
    controller.setValue(editor.getJSON());
    expect(undoDepth(editor.state)).toBe(1);
    controller.destroy();
    editor.destroy();
  });

  test("re-sending the original value after the user edited resets the document", () => {
    const element = document.createElement("div");
    const editor = new LexionEditor({ extensions: [starterKitExtension] });
    const controller = new LexionViewController({ element, editor, value: headingOnlyDoc() });
    const stateAfterInit = editor.state;

    // Equal (normalized) value while nothing changed: no-op.
    controller.setValue(headingOnlyDoc());
    expect(editor.state).toBe(stateAfterInit);

    editor.dispatchTransaction(editor.state.tr.insertText("!", 2));
    controller.setValue(headingOnlyDoc());
    expect(editor.doc.firstChild?.textContent).toBe("Title");
    controller.destroy();
    editor.destroy();
  });

  test("exposes can() on the controller and the web editor", () => {
    const element = document.createElement("div");
    const editor = new LexionEditor({
      extensions: [starterKitExtension],
      doc: createDoc("hello")
    });
    const webEditor = createLexionWebEditor({ element, editor });

    expect(webEditor.can(cmd.undo)).toBe(false);
    expect(webEditor.can(cmd.toggleHeading, 2)).toBe(true);
    expect(webEditor.can("unknownCommand")).toBe(false);
    webEditor.destroy();
    editor.destroy();
    expect(() => webEditor.can(cmd.undo)).toThrow(/destroyed/);
  });

  test("a shared editor created with a heading-only doc has no undo step", () => {
    const editor = new LexionEditor({ doc: headingOnlyDoc(), extensions: [starterKitExtension] });
    const element = document.createElement("div");
    const controller = new LexionViewController({ element, editor });
    expect(editor.can(cmd.undo)).toBe(false);
    controller.destroy();
    editor.destroy();
  });
});
