import { afterEach, describe, expect, test, vi } from "vitest";
import { Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  FileHandler,
  StarterKit,
  isAllowedMimeType,
  type FileHandlerOptions
} from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.editor.destroy();
    controller.destroy();
  }
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const doc: JSONDocument = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "hello" }] }]
};

const mount = (
  options: Partial<FileHandlerOptions>,
  base: LexionExtension = StarterKit
): { editor: LexionEditor; view: EditorView } => {
  const editor = new LexionEditor({ doc, extensions: [base, FileHandler.configure(options)] });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
};

const file = (name: string, type: string): File => new File(["x"], name, { type });

const paste = (view: EditorView, files: File[], html = "") => {
  const event = {
    clipboardData: { files, getData: (type: string) => (type === "text/html" ? html : "") },
    preventDefault: vi.fn()
  } as unknown as ClipboardEvent;
  const handled = Boolean(
    view.someProp("handlePaste", (handler) => handler(view, event, Slice.empty))
  );
  return {
    handled,
    prevented: (event.preventDefault as ReturnType<typeof vi.fn>).mock.calls.length > 0
  };
};

const drop = (view: EditorView, files: File[], moved = false) => {
  const event = {
    dataTransfer: { files },
    clientX: 10,
    clientY: 10,
    preventDefault: vi.fn()
  } as unknown as DragEvent;
  return Boolean(
    view.someProp("handleDrop", (handler) => handler(view, event, Slice.empty, moved))
  );
};

describe("isAllowedMimeType", () => {
  test("null allows everything; exact types and wildcards", () => {
    const pdf = file("a.pdf", "application/pdf");
    expect(isAllowedMimeType(pdf, null)).toBe(true);
    expect(isAllowedMimeType(pdf, ["application/pdf"])).toBe(true);
    expect(isAllowedMimeType(pdf, ["application/*"])).toBe(true);
    expect(isAllowedMimeType(pdf, ["image/*"])).toBe(false);
    expect(isAllowedMimeType(file("a.PNG", "IMAGE/PNG"), ["image/png"])).toBe(true);
  });
});

describe("FileHandler", () => {
  test("pasted files go to onPaste with the editor", () => {
    const onPaste = vi.fn();
    const { editor, view } = mount({ onPaste });
    const pdf = file("report.pdf", "application/pdf");
    expect(paste(view, [pdf])).toEqual({ handled: true, prevented: true });
    expect(onPaste).toHaveBeenCalledWith(editor, [pdf], null);
  });

  test("only allowed types are passed; with none left, the paste goes on", () => {
    const onPaste = vi.fn();
    const { view } = mount({ onPaste, allowedMimeTypes: ["application/pdf"] });
    const pdf = file("a.pdf", "application/pdf");
    paste(view, [file("a.zip", "application/zip"), pdf]);
    expect(onPaste).toHaveBeenCalledWith(expect.anything(), [pdf], null);

    onPaste.mockClear();
    expect(paste(view, [file("a.zip", "application/zip")]).handled).toBe(false);
    expect(onPaste).not.toHaveBeenCalled();
  });

  test("with HTML on the clipboard the editor pastes the HTML, unless pasteWithHTML", () => {
    const onPaste = vi.fn();
    const pdf = file("a.pdf", "application/pdf");
    const { view } = mount({ onPaste });
    expect(paste(view, [pdf], "<p>copied</p>").handled).toBe(false);
    expect(onPaste).not.toHaveBeenCalled();

    const withHtml = mount({ onPaste, pasteWithHTML: true });
    expect(paste(withHtml.view, [pdf], "<p>copied</p>").handled).toBe(true);
    expect(onPaste).toHaveBeenCalledWith(withHtml.editor, [pdf], "<p>copied</p>");
  });

  test("onPaste returning false leaves the paste to the editor", () => {
    const { view } = mount({ onPaste: () => false });
    expect(paste(view, [file("a.pdf", "application/pdf")])).toEqual({
      handled: false,
      prevented: false
    });
  });

  test("dropped files go to onDrop with the position under the pointer", () => {
    const onDrop = vi.fn();
    const { editor, view } = mount({ onDrop });
    vi.spyOn(view, "posAtCoords").mockReturnValue({ pos: 3, inside: -1 });
    const pdf = file("a.pdf", "application/pdf");
    expect(drop(view, [pdf])).toBe(true);
    expect(onDrop).toHaveBeenCalledWith(editor, [pdf], 3);

    // Content moved inside the editor is not a file drop.
    onDrop.mockClear();
    expect(drop(view, [pdf], true)).toBe(false);
    expect(onDrop).not.toHaveBeenCalled();
  });

  test("a drop outside any position uses the selection; false leaves it to the editor", () => {
    const onDrop = vi.fn(() => false as const);
    const { view } = mount({ onDrop });
    vi.spyOn(view, "posAtCoords").mockReturnValue(null);
    expect(drop(view, [file("a.pdf", "application/pdf")])).toBe(false);
    expect(onDrop).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Array),
      view.state.selection.from
    );
  });

  test("without handlers nothing is taken over", () => {
    const { view } = mount({});
    expect(paste(view, [file("a.pdf", "application/pdf")]).handled).toBe(false);
    expect(drop(view, [file("a.pdf", "application/pdf")])).toBe(false);
  });

  test("Image's upload handles images first; FileHandler gets the other files", async () => {
    const upload = vi.fn(async () => "https://cdn.test/cat.png");
    const onPaste = vi.fn();
    const { view } = mount({ onPaste }, StarterKit.configure({ image: { upload } }));

    paste(view, [file("cat.png", "image/png")]);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(onPaste).not.toHaveBeenCalled();

    const pdf = file("a.pdf", "application/pdf");
    paste(view, [pdf]);
    expect(onPaste).toHaveBeenCalledWith(expect.anything(), [pdf], null);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
