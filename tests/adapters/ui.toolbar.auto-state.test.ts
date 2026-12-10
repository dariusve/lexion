import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitCommandNames as cmd, starterKitExtension } from "@lexion-rte/starter-kit";
import {
  createLexionToolbar,
  createStarterKitToolbarItems,
  lexionToolbarAppearance
} from "@lexion-rte/ui";
import { createLexionWebEditor } from "@lexion-rte/web";

const boldThenPlain: JSONDocument = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "bold", marks: [{ type: "strong" }] },
        { type: "text", text: " plain" }
      ]
    }
  ]
};

const button = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.itemIdAttribute}="${id}"]`
  );
  if (!element) {
    throw new Error(`Missing toolbar button: ${id}`);
  }
  return element;
};

const placeCursor = (editor: LexionEditor, position: number): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, position))
  );
};

describe("toolbar automatic state", () => {
  test("reflects bold being active when the cursor is in bold text", () => {
    const editor = new LexionEditor({ doc: boldThenPlain, extensions: [starterKitExtension] });
    const host = document.createElement("div");
    const toolbar = createLexionToolbar({
      element: host,
      editor,
      items: createStarterKitToolbarItems()
    });

    placeCursor(editor, 3);
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("true");
    expect(button(host, "italic").getAttribute("aria-pressed")).toBe("false");
    expect(button(host, "paragraph").getAttribute("aria-pressed")).toBe("true");

    placeCursor(editor, 8);
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("false");

    toolbar.destroy();
    editor.destroy();
  });

  test("disables items whose command cannot run, and re-enables them", () => {
    const editor = new LexionEditor({ doc: boldThenPlain, extensions: [starterKitExtension] });
    const host = document.createElement("div");
    const toolbar = createLexionToolbar({
      element: host,
      editor,
      items: createStarterKitToolbarItems()
    });

    expect(button(host, "undo").disabled).toBe(true);
    expect(button(host, "redo").disabled).toBe(true);
    expect(button(host, "bold").disabled).toBe(false);
    // The configured state is unchanged.
    expect(toolbar.getItems().find((item) => item.id === "undo")?.state).toBe("enabled");

    placeCursor(editor, 3);
    editor.execute(cmd.insertHardBreak);
    expect(button(host, "undo").disabled).toBe(false);

    button(host, "undo").click();
    expect(button(host, "undo").disabled).toBe(true);
    expect(button(host, "redo").disabled).toBe(false);

    toolbar.destroy();
    editor.destroy();
  });

  test("manual setItemState still wins over automatic enabling", () => {
    const editor = new LexionEditor({ doc: boldThenPlain, extensions: [starterKitExtension] });
    const host = document.createElement("div");
    const toolbar = createLexionToolbar({
      element: host,
      editor,
      items: createStarterKitToolbarItems()
    });

    toolbar.disableItem("bold");
    toolbar.hideItem("italic");
    placeCursor(editor, 3);

    expect(button(host, "bold").disabled).toBe(true);
    expect(button(host, "italic").hidden).toBe(true);

    toolbar.enableItem("bold");
    expect(button(host, "bold").disabled).toBe(false);

    toolbar.destroy();
    editor.destroy();
  });

  test("manual setItemActive shows until the next editor update", () => {
    const editor = new LexionEditor({ doc: boldThenPlain, extensions: [starterKitExtension] });
    const host = document.createElement("div");
    const toolbar = createLexionToolbar({
      element: host,
      editor,
      items: createStarterKitToolbarItems()
    });

    placeCursor(editor, 8);
    toolbar.setItemActive("bold", true);
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("true");

    placeCursor(editor, 9);
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("false");

    toolbar.setItemsActive({ bold: true });
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("true");

    toolbar.destroy();
    editor.destroy();
  });

  test("works through a web editor and stops after setEditor(null) and destroy()", () => {
    const element = document.createElement("div");
    const editor = new LexionEditor({ extensions: [starterKitExtension], doc: boldThenPlain });
    const webEditor = createLexionWebEditor({ element, editor });
    const host = document.createElement("div");
    const toolbar = createLexionToolbar({
      element: host,
      editor: webEditor,
      items: createStarterKitToolbarItems()
    });

    placeCursor(webEditor.editor, 3);
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("true");
    expect(button(host, "undo").disabled).toBe(true);

    toolbar.setEditor(null);
    expect(button(host, "undo").disabled).toBe(false);
    expect(button(host, "bold").hasAttribute("aria-pressed")).toBe(false);
    placeCursor(webEditor.editor, 8);
    expect(button(host, "bold").hasAttribute("aria-pressed")).toBe(false);

    toolbar.setEditor(webEditor);
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("false");

    toolbar.destroy();
    expect(() => placeCursor(webEditor.editor, 3)).not.toThrow();
    webEditor.destroy();
  });

  test("autoUpdate: false leaves states alone; refresh() and custom activeChecks", () => {
    const editor = new LexionEditor({ doc: boldThenPlain, extensions: [starterKitExtension] });
    const host = document.createElement("div");
    const manual = createLexionToolbar({
      element: host,
      editor,
      autoUpdate: false,
      items: createStarterKitToolbarItems()
    });
    expect(button(host, "undo").disabled).toBe(false);
    manual.refresh();
    expect(button(host, "undo").disabled).toBe(false);
    manual.destroy();

    const custom = createLexionToolbar({
      element: host,
      editor,
      activeChecks: { [cmd.undo]: () => true },
      items: [{ id: "undo", iconClass: "ri-arrow-go-back-line", command: cmd.undo }]
    });
    expect(button(host, "undo").getAttribute("aria-pressed")).toBe("true");
    custom.refresh();
    expect(button(host, "undo").getAttribute("aria-pressed")).toBe("true");
    custom.destroy();
    editor.destroy();
  });

  test("disables dropdown options that cannot run", () => {
    const editor = new LexionEditor({ doc: boldThenPlain, extensions: [starterKitExtension] });
    const host = document.createElement("div");
    const toolbar = createLexionToolbar({
      element: host,
      editor,
      items: [
        {
          id: "history",
          iconClass: "ri-history-line",
          items: [
            { id: "undo", iconClass: "ri-arrow-go-back-line", label: "Undo", command: cmd.undo },
            { id: "bold", iconClass: "ri-bold", label: "Bold", command: cmd.toggleBold }
          ]
        }
      ]
    });

    const option = (id: string): HTMLButtonElement =>
      host.querySelector<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}="${id}"]`
      )!;
    expect(option("undo").disabled).toBe(true);
    expect(option("bold").disabled).toBe(false);

    toolbar.destroy();
    editor.destroy();
  });
});
