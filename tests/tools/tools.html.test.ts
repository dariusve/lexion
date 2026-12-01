import { afterEach, describe, expect, test, vi } from "vitest";
import { DOMParser as SchemaDOMParser } from "prosemirror-model";

import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";

const createEditor = (): LexionEditor => new LexionEditor({ extensions: [starterKitExtension] });

describe("@lexion-rte/tools HTML conversion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("fromHTML parses in an inert document, not the live one", () => {
    const parseSpy = vi.spyOn(SchemaDOMParser.prototype, "parse");
    const editor = createEditor();

    fromHTML(editor, "<p>hello</p>");

    expect(parseSpy).toHaveBeenCalledTimes(1);
    const parsedNode = parseSpy.mock.calls[0]?.[0] as Node;
    expect(parsedNode.ownerDocument).not.toBe(document);
    expect(parsedNode.ownerDocument?.defaultView ?? null).toBeNull();
    editor.destroy();
  });

  test("fromHTML with an explicit context document still parses inertly", () => {
    const parseSpy = vi.spyOn(SchemaDOMParser.prototype, "parse");
    const editor = createEditor();

    fromHTML(editor, "<p>hello</p>", { document });

    const parsedNode = parseSpy.mock.calls[0]?.[0] as Node;
    expect(parsedNode.ownerDocument).not.toBe(document);
    editor.destroy();
  });

  test("fromHTML never runs scripts or event handlers and keeps a valid doc", () => {
    const onError = vi.fn();
    (globalThis as { __lexionXss?: () => void }).__lexionXss = onError;
    const editor = createEditor();

    fromHTML(
      editor,
      '<p>safe</p><script>window.__lexionXss()</script><img src="x" onerror="window.__lexionXss()">'
    );

    expect(() => editor.doc.check()).not.toThrow();
    expect(editor.doc.textContent).toBe("safe");
    expect(toHTML(editor)).not.toMatch(/script|onerror|__lexionXss/);
    expect(onError).not.toHaveBeenCalled();

    delete (globalThis as { __lexionXss?: () => void }).__lexionXss;
    editor.destroy();
  });

  test("toHTML serializes through an inert container", () => {
    const createElementSpy = vi.spyOn(document, "createElement");
    const editor = createEditor();
    fromHTML(editor, "<p><strong>bold</strong> text</p>");
    createElementSpy.mockClear();

    expect(toHTML(editor)).toContain("<strong>bold</strong> text");
    expect(createElementSpy).not.toHaveBeenCalled();
    editor.destroy();
  });
});
