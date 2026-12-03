import { afterEach, describe, expect, test, vi } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import {
  FontSize,
  StarterKit,
  TextStyle,
  cleanPastedHTML,
  hasLocalImages,
  replaceWordImages
} from "@lexion-rte/starter-kit";
import { fromHTML } from "@lexion-rte/tools";
import { createLexionWebEditor } from "@lexion-rte/web";

const pngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const png = Uint8Array.from(Buffer.from(pngBase64, "base64"));
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const wmf = new Uint8Array([0xd7, 0xcd, 0xc6, 0x9a, 0, 0]);
const hex = (data: Uint8Array): string => Buffer.from(data).toString("hex");

/** RTF shaped like Word's: each picture in \shppict, with a WMF copy in \nonshppict. */
const wordRtf = (...pictures: Uint8Array[]): string =>
  "{\\rtf1\\ansi{\\*\\generator Word;}\\pard " +
  pictures
    .map(
      (picture) =>
        `{\\*\\shppict{\\pict\\picwgoal1500\\pichgoal750\\${picture === png ? "pngblip" : "jpegblip"} ${hex(picture)}}}` +
        `{\\nonshppict{\\pict\\wmetafile8 ${hex(wmf)}}}`
    )
    .join(" text ") +
  "\\par}";

/** HTML shaped like Word desktop's: VML in a conditional comment, then the `<img>`. */
const wordImage = (name: string): string =>
  `<!--[if gte vml 1]><v:shape style='width:75pt'><v:imagedata src="file:///C:/Users/x/AppData/Local/Temp/msohtmlclip1/01/${name}" o:title=""/></v:shape><![endif]-->` +
  `<![if !vml]><img width=100 height=50 src="file:///C:/Users/x/AppData/Local/Temp/msohtmlclip1/01/${name}" v:shapes="Picture_1"><![endif]>`;

const wordHTML = (body: string): string =>
  `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal{}</style></head><body><p class=MsoNormal>${body}</p></body></html>`;

const dataURL = (bytes: Uint8Array, type: string): string =>
  `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;

describe("replaceWordImages", () => {
  test("gives local images their RTF pictures in order, ignoring the VML copies", async () => {
    const html = `${wordImage("image001.png")} and ${wordImage("image002.jpg")}`;
    expect(hasLocalImages(html)).toBe(true);
    const result = await replaceWordImages(html, wordRtf(png, jpeg), { allowBase64: true });
    expect(result).toContain(`<img width=100 height=50 src="${dataURL(png, "image/png")}"`);
    expect(result).toContain(`src="${dataURL(jpeg, "image/jpeg")}"`);
    // The VML in comments is untouched (the paste cleanup removes it).
    expect(result).toContain('<v:imagedata src="file:///');
    expect(hasLocalImages(result)).toBe(false);
  });

  test("uploads the pictures when `upload` is set; failures are reported and dropped", async () => {
    const files: File[] = [];
    const errors: unknown[] = [];
    let call = 0;
    const result = await replaceWordImages(
      `${wordImage("a.png")}${wordImage("b.png")}${wordImage("c.png")}`,
      wordRtf(png, png, png),
      {
        upload: async (file) => {
          files.push(file);
          call += 1;
          if (call === 2) throw new Error("offline");
          return call === 3 ? "javascript:alert(1)" : "https://cdn.example/1.png";
        },
        onUploadError: (error) => errors.push(error)
      }
    );
    expect(files.map((file) => [file.name, file.type])).toEqual([
      ["word-image-1.png", "image/png"],
      ["word-image-2.png", "image/png"],
      ["word-image-3.png", "image/png"]
    ]);
    expect(files[0]?.size).toBe(png.length);
    expect(result.match(/<img\b/g)).toHaveLength(1);
    expect(result).toContain('src="https://cdn.example/1.png"');
    expect(errors.map((error) => (error as Error).message)).toEqual([
      "offline",
      "Unsafe image URL: javascript:alert(1)"
    ]);
  });

  test("drops local images when the counts differ, or when there is nowhere to store them", async () => {
    const two = `${wordImage("a.png")}${wordImage("b.png")}`;
    const mismatched = await replaceWordImages(two, wordRtf(png), { allowBase64: true });
    expect(mismatched).not.toMatch(/<img\b/);
    const nowhere = await replaceWordImages(two, wordRtf(png, png));
    expect(nowhere).not.toMatch(/<img\b/);
  });

  test("drops pictures over maxBytes and leaves other images alone", async () => {
    const html = `<img src="https://example.com/x.png">${wordImage("a.png")}`;
    const result = await replaceWordImages(html, wordRtf(png), { allowBase64: true, maxBytes: 10 });
    expect(result).toContain('<img src="https://example.com/x.png">');
    expect(result.match(/<img\b/g)).toHaveLength(1);
  });
});

describe("Word paste", () => {
  const cleanups: (() => void)[] = [];
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
    document.body.innerHTML = "";
  });

  const mount = (extensions: LexionExtension[]): LexionEditor => {
    const editor = new LexionEditor({ extensions });
    fromHTML(editor, "<p>x</p>");
    const element = document.createElement("div");
    document.body.appendChild(element);
    const web = createLexionWebEditor({ element, editor });
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2))
    );
    cleanups.push(() => {
      web.destroy();
      editor.destroy();
    });
    return editor;
  };

  const paste = (
    editor: LexionEditor,
    data: Readonly<Record<string, string>>,
    files: readonly unknown[] = []
  ): void => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: {
        types: [...Object.keys(data), ...(files.length > 0 ? ["Files"] : [])],
        getData: (type: string) => data[type] ?? "",
        files
      }
    });
    editor.view?.dom.dispatchEvent(event);
  };

  const images = (editor: LexionEditor): string[] => {
    const found: string[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "image") found.push(String(node.attrs["src"]));
    });
    return found;
  };

  test("a Word desktop paste brings its images from the RTF", async () => {
    const editor = mount([
      StarterKit.configure({ trailingNode: false, image: { allowBase64: true } })
    ]);
    paste(editor, {
      "text/html": wordHTML(`Before ${wordImage("image001.png")} after`),
      "text/plain": "Before  after",
      "text/rtf": wordRtf(png)
    });
    await vi.waitFor(() => expect(images(editor)).toHaveLength(1));
    expect(images(editor)[0]).toBe(dataURL(png, "image/png"));
    expect(editor.state.doc.textContent).toContain("Before");
  });

  test("wordImages: false leaves Word images out", async () => {
    const editor = mount([
      StarterKit.configure({
        trailingNode: false,
        image: { allowBase64: true, wordImages: false }
      })
    ]);
    paste(editor, {
      "text/html": wordHTML(`Before ${wordImage("image001.png")} after`),
      "text/rtf": wordRtf(png)
    });
    await vi.waitFor(() => expect(editor.state.doc.textContent).toContain("Before"));
    expect(images(editor)).toEqual([]);
  });

  test("with HTML on the clipboard, files are not uploaded", async () => {
    const upload = vi.fn(async () => "https://cdn.example/x.png");
    const editor = mount([StarterKit.configure({ trailingNode: false, image: { upload } })]);
    const file = new File([png], "image.png", { type: "image/png" });
    paste(editor, { "text/html": "<p>Copied <strong>cells</strong></p>" }, [file]);
    await vi.waitFor(() => expect(editor.state.doc.textContent).toContain("Copied cells"));
    expect(upload).not.toHaveBeenCalled();

    paste(editor, {}, [file]);
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  });
});

describe("Word block font-size", () => {
  const word = (body: string): string =>
    `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>${body}</body></html>`;

  test("moves a paragraph's font-size onto its text", () => {
    const cleaned = cleanPastedHTML(
      word(
        `<p class=MsoNormal style="font-size:14.0pt;mso-bidi-font-size:11.0pt;line-height:115%">Big <span style="font-size:9.0pt">small</span></p>`
      ),
      document
    );
    const root = document.createElement("div");
    root.innerHTML = cleaned;
    const paragraph = root.querySelector("p");
    expect(paragraph?.getAttribute("style")).toBe("line-height:115%");
    const outer = paragraph?.firstElementChild as HTMLElement | null;
    expect(outer?.tagName).toBe("SPAN");
    expect(outer?.style.fontSize).toBe("14pt");
    expect(outer?.querySelector("span")?.getAttribute("style")).toBe("font-size:9.0pt");
  });

  test("the size becomes a textStyle font size, inner sizes winning", () => {
    const extensions: LexionExtension[] = [
      StarterKit.configure({ trailingNode: false }),
      TextStyle.configure({ styleProperties: ["font-size"] }),
      FontSize
    ];
    const editor = new LexionEditor({ extensions });
    fromHTML(
      editor,
      cleanPastedHTML(
        word(
          `<h2 style="font-size:16.0pt">Title</h2><p class=MsoNormal style="font-size:14.0pt">Big <span style="font-size:9.0pt">small</span></p>`
        ),
        document
      )
    );
    const sizes: [string, unknown][] = [];
    editor.state.doc.descendants((node) => {
      if (node.isText) {
        const mark = node.marks.find((candidate) => candidate.type.name === "textStyle");
        sizes.push([node.text ?? "", mark?.attrs["fontSize"] ?? null]);
      }
    });
    expect(sizes).toEqual([
      ["Title", "16pt"],
      ["Big ", "14pt"],
      ["small", "9pt"]
    ]);
    editor.destroy();
  });

  test("leaves blocks without text, non-Word HTML and list items with paragraphs alone", () => {
    expect(cleanPastedHTML('<p style="font-size:14pt">web</p>', document)).toBe(
      '<p style="font-size:14pt">web</p>'
    );
    const cleaned = cleanPastedHTML(
      word(`<p class=MsoNormal style="font-size:14pt">&nbsp;</p><p class=MsoNormal>x</p>`),
      document
    );
    expect(cleaned).not.toContain("font-size");
  });
});
