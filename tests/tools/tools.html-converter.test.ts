import { describe, expect, test, vi } from "vitest";

import { LexionEditor } from "@lexion-rte/core";
import { HtmlKit, StarterKit } from "@lexion-rte/starter-kit";
import { createHTMLConverter, fromHTML, toHTML } from "@lexion-rte/tools";
import { createLexionWebEditor } from "@lexion-rte/web";

const storedHTML =
  '<p style="text-align: center"><span style="font-size: 12pt; color: #c00000">Total</span></p>' +
  "<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>";

describe("createHTMLConverter", () => {
  test("getHTML writes the same HTML as toHTML, with the editor's extensions", () => {
    const editor = new LexionEditor({ extensions: [HtmlKit], html: createHTMLConverter() });
    editor.setContent(storedHTML);
    expect(editor.getHTML()).toBe(toHTML(editor));
    expect(editor.getHTML()).toContain("font-size: 12pt");
    expect(editor.getHTML()).toContain("<td><p>a</p></td>");

    const viaTools = new LexionEditor({ extensions: [HtmlKit] });
    fromHTML(viaTools, storedHTML);
    expect(editor.getJSON()).toEqual(viaTools.getJSON());
    editor.destroy();
    viaTools.destroy();
  });

  test("setContent passes onContentLoss to the parser", () => {
    const editor = new LexionEditor({ extensions: [StarterKit], html: createHTMLConverter() });
    const onContentLoss = vi.fn();
    editor.setContent("<p>kept</p>", { onContentLoss });
    expect(onContentLoss).not.toHaveBeenCalled();

    editor.setContent('<p>text</p><table><tr><td>cell</td></tr></table><img src="a.png">', {
      onContentLoss
    });
    expect(onContentLoss).toHaveBeenCalledTimes(1);
    expect(onContentLoss.mock.calls[0]?.[0]).toMatchObject({ lost: true });
    editor.destroy();
  });

  test("parses inertly: no handler runs and no image loads", () => {
    const editor = new LexionEditor({ extensions: [StarterKit], html: createHTMLConverter() });
    const onerror = vi.fn();
    (globalThis as { lexionConverterProbe?: () => void }).lexionConverterProbe = onerror;
    editor.setContent(
      '<p>x<img src="x" onerror="lexionConverterProbe()"></p><script>lexionConverterProbe()</script>'
    );
    expect(onerror).not.toHaveBeenCalled();
    expect(editor.getHTML()).not.toContain("onerror");
    expect(editor.getHTML()).not.toContain("script");
    delete (globalThis as { lexionConverterProbe?: () => void }).lexionConverterProbe;
    editor.destroy();
  });
});

describe("@lexion-rte/web HTML converter", () => {
  test("a mounted editor gets a browser converter", () => {
    const element = document.createElement("div");
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const web = createLexionWebEditor({ element, editor });
    expect(web.editor.htmlConverter).not.toBeNull();
    web.editor.setContent("<p>Hello <strong>world</strong></p>");
    expect(web.editor.getHTML()).toBe("<p>Hello <strong>world</strong></p>");
    expect(element.querySelector(".ProseMirror strong")?.textContent).toBe("world");
    web.destroy();
    editor.destroy();
  });

  test("a converter the app set is kept", () => {
    const converter = createHTMLConverter();
    const editor = new LexionEditor({ extensions: [StarterKit], html: converter });
    const web = createLexionWebEditor({ element: document.createElement("div"), editor });
    expect(editor.htmlConverter).toBe(converter);
    web.destroy();
    editor.destroy();
  });

  test("setContent(html) updates the view and fires onChange like setJSON", () => {
    const onChange = vi.fn();
    const element = document.createElement("div");
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const web = createLexionWebEditor({ element, editor, onChange });
    web.editor.setContent("<h1>Heading</h1>");
    expect(element.querySelector(".ProseMirror h1")?.textContent).toBe("Heading");
    expect(onChange).toHaveBeenCalledTimes(1);
    web.destroy();
    editor.destroy();
  });
});
