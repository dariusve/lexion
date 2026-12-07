import { afterEach, describe, expect, test, vi } from "vitest";
import { DOMParser as SchemaDOMParser, DOMSerializer, Slice } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { Image, StarterKit, isSafeImageSrc, type ImageOptions } from "@lexion-rte/starter-kit";
import { LexionViewController, lexionWebEditorStyles } from "@lexion-rte/web";

const paragraph = (text: string): JSONDocument => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }]
});

const pngData = "data:image/png;base64,iVBORw0KGgo=";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const kit = (image: Partial<ImageOptions> = {}): LexionExtension[] => [
  StarterKit.configure({ image })
];

const mount = (doc: JSONDocument, extensions: LexionExtension[] = kit()) => {
  const editor = new LexionEditor({ doc, extensions });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
};

const images = (editor: LexionEditor): Array<Record<string, unknown>> => {
  const found: Array<Record<string, unknown>> = [];
  editor.doc.descendants((node) => {
    if (node.type.name === "image") {
      found.push({ ...node.attrs });
    }
  });
  return found;
};

const parseHTML = (editor: LexionEditor, html: string) => {
  const element = document.createElement("div");
  element.innerHTML = html;
  return SchemaDOMParser.fromSchema(editor.schema).parse(element);
};

const deferred = () => {
  let resolve!: (value: string) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const file = (name = "cat.png", type = "image/png"): File => new File(["x"], name, { type });

const paste = (view: EditorView, files: File[]): boolean => {
  const event = {
    clipboardData: { files },
    preventDefault: vi.fn()
  } as unknown as ClipboardEvent;
  return Boolean(view.someProp("handlePaste", (handler) => handler(view, event, Slice.empty)));
};

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const placeholders = (view: EditorView): Element[] => [
  ...view.dom.querySelectorAll(".lexion-image-uploading")
];

describe("isSafeImageSrc", () => {
  test("accepts relative and http(s) URLs", () => {
    for (const src of ["/a.png", "a.png", "https://x.dev/a.png", "HTTP://x.dev/a.png", "//cdn/a"]) {
      expect(isSafeImageSrc(src)).toBe(true);
    }
  });

  test("rejects script and other schemes, including obfuscated ones", () => {
    for (const src of [
      "javascript:alert(1)",
      " JaVa\tScRiPt:alert(1)",
      "vbscript:x",
      "file:///etc/passwd",
      "blob:https://x/1",
      "",
      "  ",
      null,
      42
    ]) {
      expect(isSafeImageSrc(src)).toBe(false);
    }
  });

  test("accepts raster base64 data URLs only with allowBase64", () => {
    expect(isSafeImageSrc(pngData)).toBe(false);
    expect(isSafeImageSrc(pngData, { allowBase64: true })).toBe(true);
    expect(isSafeImageSrc("data:image/svg+xml;base64,PHN2Zz4=", { allowBase64: true })).toBe(false);
    expect(isSafeImageSrc("data:text/html;base64,PHNjcmlwdD4=", { allowBase64: true })).toBe(false);
  });
});

describe("Image schema", () => {
  test("keeps the starter-kit JSON shape", () => {
    const doc: JSONDocument = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "image", attrs: { src: "/a.png", alt: "A", title: null } }]
        }
      ]
    };
    const editor = new LexionEditor({ doc, extensions: [StarterKit] });
    expect(editor.getJSON()).toEqual(doc);
    expect(editor.schema.nodes["image"]?.isInline).toBe(true);
  });

  test("parses safe images and drops unsafe ones", () => {
    const editor = new LexionEditor({ extensions: kit() });
    const doc = parseHTML(
      editor,
      `<p><img src="/a.png" alt="A" title="T"><img src="javascript:alert(1)"><img src="${pngData}"></p>`
    );
    const found: unknown[] = [];
    doc.descendants((node) => {
      if (node.type.name === "image") {
        found.push(node.attrs);
      }
    });
    expect(found).toEqual([{ src: "/a.png", alt: "A", title: "T" }]);
  });

  test("allowBase64 keeps data URLs", () => {
    const editor = new LexionEditor({ extensions: kit({ allowBase64: true }) });
    const doc = parseHTML(editor, `<p><img src="${pngData}"></p>`);
    expect(doc.firstChild?.firstChild?.attrs["src"]).toBe(pngData);
  });

  test("never renders an unsafe src from JSON", () => {
    const editor = new LexionEditor({
      extensions: kit(),
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "image", attrs: { src: "javascript:alert(1)", alt: "x" } }]
          }
        ]
      }
    });
    const fragment = DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.doc.content);
    const img = fragment.querySelector("img");
    expect(img?.hasAttribute("src")).toBe(false);
    expect(img?.getAttribute("alt")).toBe("x");
  });

  test("inline: false makes a block image and HTMLAttributes are rendered", () => {
    const editor = new LexionEditor({
      extensions: kit({ inline: false, HTMLAttributes: { class: "pic" } })
    });
    const type = editor.schema.nodes["image"];
    expect(type?.isBlock).toBe(true);
    const dom = DOMSerializer.fromSchema(editor.schema).serializeNode(
      type!.create({ src: "/a.png" })
    ) as HTMLElement;
    expect(dom.outerHTML).toBe('<img src="/a.png" class="pic">');
  });
});

describe("setImage", () => {
  test("inserts an image at the selection", () => {
    const editor = new LexionEditor({ doc: paragraph("ab"), extensions: kit() });
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 2)));
    expect(editor.commands.setImage({ src: "/a.png", alt: "A" })).toBe(true);
    expect(images(editor)).toEqual([{ src: "/a.png", alt: "A", title: null }]);
    expect(editor.doc.firstChild?.childCount).toBe(3);
  });

  test("refuses unsafe sources", () => {
    const editor = new LexionEditor({ doc: paragraph("ab"), extensions: kit() });
    expect(editor.can().setImage({ src: "javascript:alert(1)" })).toBe(false);
    expect(editor.commands.setImage({ src: pngData })).toBe(false);
    expect(images(editor)).toEqual([]);
  });

  test("inserts a block image in block mode", () => {
    const editor = new LexionEditor({ doc: paragraph("ab"), extensions: kit({ inline: false }) });
    expect(editor.commands.setImage({ src: "/a.png" })).toBe(true);
    expect(editor.doc.content.content.map((node) => node.type.name)).toContain("image");
  });

  test("works with the standalone Image extension", () => {
    const editor = new LexionEditor({
      doc: paragraph("ab"),
      extensions: [StarterKit.configure({ image: false }), Image.configure({ allowBase64: true })]
    });
    expect(editor.commands.setImage({ src: pngData })).toBe(true);
  });
});

describe("Image uploads", () => {
  test("paste shows a placeholder, then inserts the uploaded image in one undo step", async () => {
    const upload = deferred();
    const { editor, view } = mount(paragraph("ab"), kit({ upload: () => upload.promise }));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));

    expect(paste(view, [file()])).toBe(true);
    expect(placeholders(view)).toHaveLength(1);
    expect(placeholders(view)[0]?.getAttribute("data-uploading")).toBe("cat.png");
    expect(images(editor)).toEqual([]);

    // Typing before the placeholder moves it along.
    view.dispatch(view.state.tr.insertText("X", 1));
    upload.resolve("https://cdn.dev/cat.png");
    await flush();

    expect(placeholders(view)).toHaveLength(0);
    expect(images(editor)).toEqual([{ src: "https://cdn.dev/cat.png", alt: null, title: null }]);
    expect(editor.doc.firstChild?.child(0).text).toBe("Xa");

    editor.commands.undo();
    expect(images(editor)).toEqual([]);
  });

  test("with figure: true, an uploaded file becomes an image figure", async () => {
    const { editor, view } = mount(
      paragraph("ab"),
      kit({ figure: true, upload: () => Promise.resolve("https://cdn.dev/cat.png") })
    );
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
    expect(paste(view, [file()])).toBe(true);
    await flush();

    expect(images(editor)).toEqual([]);
    const types: string[] = [];
    editor.doc.forEach((node) => types.push(node.type.name));
    expect(types.slice(0, 2)).toEqual(["paragraph", "image_figure"]);
    expect(editor.doc.child(1).firstChild?.attrs["src"]).toBe("https://cdn.dev/cat.png");
  });

  test("a rejected upload removes the placeholder and reports the error", async () => {
    const upload = deferred();
    const onUploadError = vi.fn();
    const { editor, view } = mount(
      paragraph("ab"),
      kit({ upload: () => upload.promise, onUploadError })
    );
    paste(view, [file()]);
    const error = new Error("offline");
    upload.reject(error);
    await flush();

    expect(placeholders(view)).toHaveLength(0);
    expect(images(editor)).toEqual([]);
    expect(onUploadError).toHaveBeenCalledWith(error, expect.any(File));
  });

  test("an unsafe uploaded URL is not inserted", async () => {
    const onUploadError = vi.fn();
    const { editor, view } = mount(
      paragraph("ab"),
      kit({ upload: () => Promise.resolve("javascript:alert(1)"), onUploadError })
    );
    paste(view, [file()]);
    await flush();
    expect(images(editor)).toEqual([]);
    expect(onUploadError).toHaveBeenCalledTimes(1);
  });

  test("deleting the placeholder's position cancels the insert", async () => {
    const upload = deferred();
    const { editor, view } = mount(paragraph("abcd"), kit({ upload: () => upload.promise }));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
    paste(view, [file()]);
    view.dispatch(view.state.tr.delete(1, 5));
    upload.resolve("/a.png");
    await flush();
    expect(images(editor)).toEqual([]);
  });

  test("ignores files that are not allowed, and files without an upload option", () => {
    const upload = vi.fn(() => Promise.resolve("/a.png"));
    const { view } = mount(paragraph("ab"), kit({ upload, allowedMimeTypes: ["image/png"] }));
    expect(paste(view, [file("a.txt", "text/plain"), file("a.gif", "image/gif")])).toBe(false);
    expect(upload).not.toHaveBeenCalled();

    const plain = mount(paragraph("ab"));
    expect(paste(plain.view, [file()])).toBe(false);
  });

  test("dropped files upload at the drop position", async () => {
    const { editor, view } = mount(
      paragraph("abcd"),
      kit({ upload: (dropped) => Promise.resolve(`/${dropped.name}`) })
    );
    vi.spyOn(view, "posAtCoords").mockReturnValue({ pos: 3, inside: -1 });
    const event = {
      dataTransfer: { files: [file("a.png"), file("b.png")] },
      clientX: 0,
      clientY: 0,
      preventDefault: vi.fn()
    } as unknown as DragEvent;
    const handled = view.someProp("handleDrop", (handler) =>
      handler(view, event, Slice.empty, false)
    );
    expect(handled).toBe(true);
    expect(placeholders(view)).toHaveLength(2);
    await flush();

    const paragraphNode = editor.doc.firstChild!;
    expect(paragraphNode.child(0).text).toBe("ab");
    expect(images(editor).map((attrs) => attrs["src"])).toEqual(["/a.png", "/b.png"]);
    expect(paragraphNode.lastChild?.text).toBe("cd");
  });

  test("a batch keeps its order when uploads finish out of order", async () => {
    const uploads = new Map([
      ["a.png", deferred()],
      ["b.png", deferred()],
      ["c.png", deferred()]
    ]);
    const { editor, view } = mount(
      paragraph("ab"),
      kit({ upload: (pasted) => uploads.get(pasted.name)!.promise })
    );
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    paste(view, [file("a.png"), file("b.png"), file("c.png")]);
    for (const name of ["b.png", "c.png", "a.png"]) {
      uploads.get(name)!.resolve(`/${name}`);
      await flush();
    }
    expect(images(editor).map((attrs) => attrs["src"])).toEqual(["/a.png", "/b.png", "/c.png"]);
  });

  test("uploadImage uploads a file at the selection", async () => {
    const { editor } = mount(paragraph("ab"), kit({ upload: () => Promise.resolve("/up.png") }));
    expect(editor.can().uploadImage(file())).toBe(true);
    expect(editor.commands.uploadImage([file()])).toBe(true);
    await flush();
    expect(images(editor)).toHaveLength(1);
  });

  test("uploadImage is unavailable without an upload option or a view", () => {
    const withoutUpload = mount(paragraph("ab"));
    expect(withoutUpload.editor.can().uploadImage(file())).toBe(false);

    const headless = new LexionEditor({
      doc: paragraph("ab"),
      extensions: kit({ upload: () => Promise.resolve("/a.png") })
    });
    expect(headless.commands.uploadImage(file())).toBe(false);
  });
});

test("the web stylesheet styles images and upload placeholders", () => {
  expect(lexionWebEditorStyles).toContain(".ProseMirror img");
  expect(lexionWebEditorStyles).toContain(".lexion-image-uploading");
});
