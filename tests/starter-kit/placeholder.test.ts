import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { Extension, LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { Placeholder, StarterKit } from "@lexion-rte/starter-kit";
import { LexionViewController, lexionWebEditorStyles } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const mount = (
  doc: JSONDocument,
  placeholder = Placeholder.configure({}),
  options: { readOnly?: boolean; cursor?: number } = {}
) => {
  const editor = new LexionEditor({ doc, extensions: [StarterKit, placeholder] });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({
    element,
    editor,
    readOnly: options.readOnly ?? false
  });
  controllers.push(controller);
  if (options.cursor !== undefined) {
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.doc, options.cursor))
    );
  }
  return { editor, view: controller.view };
};

const placeholders = (root: HTMLElement): Array<[string, string, string]> =>
  [...root.querySelectorAll<HTMLElement>("[data-placeholder]")].map((element) => [
    element.tagName.toLowerCase(),
    element.getAttribute("data-placeholder") ?? "",
    element.className
  ]);

const empty: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };
const titled: JSONDocument = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 } },
    { type: "paragraph", content: [{ type: "text", text: "Body" }] },
    { type: "paragraph" }
  ]
};

describe("Placeholder", () => {
  test("marks the empty editor's paragraph without changing the document", () => {
    const { editor, view } = mount(empty);
    expect(placeholders(view.dom)).toEqual([["p", "Write something…", "is-empty is-editor-empty"]]);
    expect(editor.getJSON()).toEqual(empty);
  });

  test("shows only in the node with the cursor by default", () => {
    // The last paragraph is empty too, but has no cursor.
    const { view } = mount(titled, Placeholder.configure({}), { cursor: 1 });
    expect(placeholders(view.dom)).toEqual([["h1", "Write something…", "is-empty"]]);
  });

  test("showOnlyCurrent: false shows every empty node", () => {
    const { view } = mount(titled, Placeholder.configure({ showOnlyCurrent: false }), {
      cursor: 1
    });
    expect(placeholders(view.dom).map(([tag]) => tag)).toEqual(["h1", "p"]);
  });

  test("a function picks the text per node and receives the editor", () => {
    let receivedEditor: unknown = null;
    const { editor, view } = mount(
      titled,
      Placeholder.configure({
        showOnlyCurrent: false,
        placeholder: ({ node, editor: context }) => {
          receivedEditor = context;
          return node.type.name === "heading" ? "Title" : "";
        }
      }),
      { cursor: 1 }
    );
    expect(placeholders(view.dom)).toEqual([["h1", "Title", "is-empty"]]);
    expect(receivedEditor).toBe(editor);
  });

  /** Whether the stylesheet hides placeholders here: editable-only ones in a read-only root. */
  const hiddenByCss = (root: HTMLElement): boolean[] =>
    [...root.querySelectorAll<HTMLElement>("[data-placeholder]")].map(
      (element) =>
        root.getAttribute("contenteditable") === "false" &&
        element.hasAttribute("data-placeholder-editable-only")
    );

  test("hides in read-only views unless showOnlyWhenEditable is false", () => {
    const readOnly = mount(empty, Placeholder.configure({}), { readOnly: true });
    expect(hiddenByCss(readOnly.view.dom)).toEqual([true]);

    const shown = mount(empty, Placeholder.configure({ showOnlyWhenEditable: false }), {
      readOnly: true
    });
    expect(hiddenByCss(shown.view.dom)).toEqual([false]);
    expect(lexionWebEditorStyles).toContain(
      '.ProseMirror[contenteditable="false"] [data-placeholder-editable-only]::before'
    );
  });

  test("follows the view becoming read-only without a state change", () => {
    const editor = new LexionEditor({ doc: empty, extensions: [StarterKit, Placeholder] });
    const element = document.createElement("div");
    document.body.appendChild(element);
    const controller = new LexionViewController({ element, editor });
    controllers.push(controller);
    expect(hiddenByCss(controller.view.dom)).toEqual([false]);
    controller.setReadOnly(true);
    expect(hiddenByCss(controller.view.dom)).toEqual([true]);
  });

  test("includeChildren looks inside other nodes", () => {
    const quoted: JSONDocument = {
      type: "doc",
      content: [{ type: "blockquote", content: [{ type: "paragraph" }] }]
    };
    const shallow = mount(quoted, Placeholder.configure({}), { cursor: 2 });
    expect(placeholders(shallow.view.dom)).toEqual([]);

    const deep = mount(quoted, Placeholder.configure({ includeChildren: true }), { cursor: 2 });
    expect(placeholders(deep.view.dom).map(([tag]) => tag)).toEqual(["p"]);
  });

  test("custom classes, and the default stylesheet renders the text", () => {
    const { view } = mount(
      empty,
      Placeholder.configure({ emptyNodeClass: "blank", emptyEditorClass: "blank-editor" })
    );
    expect(placeholders(view.dom)[0]?.[2]).toBe("blank blank-editor");
    expect(lexionWebEditorStyles).toContain("[data-placeholder]::before");
    expect(lexionWebEditorStyles).toContain("content: attr(data-placeholder)");
  });

  test("typing removes it", () => {
    const { view } = mount(empty);
    view.dispatch(view.state.tr.insertText("Hi", 1));
    expect(placeholders(view.dom).map(([tag]) => tag)).not.toContain("p");
  });
});

describe("addEditorPlugins context", () => {
  test("receives the editor and storage", () => {
    let seen: { editor?: unknown; storage?: unknown } = {};
    const Probe = Extension.create<Record<string, never>, { ready: boolean }>({
      name: "probe",
      addStorage: () => ({ ready: true }),
      addEditorPlugins: ({ editor, storage }) => {
        seen = { editor, storage };
        return [];
      }
    });
    const editor = new LexionEditor({ extensions: [Probe] });
    expect(seen.editor).toBe(editor);
    expect(seen.storage).toEqual({ ready: true });
    editor.destroy();
  });
});
