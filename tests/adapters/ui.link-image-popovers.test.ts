import { afterEach, describe, expect, test, vi } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import {
  createImageUrlToolbarItem,
  createLexionToolbar,
  createLinkToolbarItem,
  formatShortcut,
  lexionToolbarAppearance,
  matchesShortcut,
  normalizeLinkHref,
  toAriaKeyShortcut,
  type LexionToolbar,
  type LexionToolbarItemInput
} from "@lexion-rte/ui";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";

// "go " is 1..4, the link "to the site" spans 4..15, " now" 15..19.
const linkedDoc: JSONDocument = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "go " },
        {
          type: "text",
          text: "to the site",
          marks: [{ type: "link", attrs: { href: "https://example.com", title: null } }]
        },
        { type: "text", text: " now" }
      ]
    }
  ]
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const setup = (
  items: readonly LexionToolbarItemInput[],
  extensions: readonly LexionExtension[] = []
): {
  webEditor: LexionWebEditor;
  editor: LexionEditor;
  host: HTMLElement;
  toolbar: LexionToolbar;
} => {
  const element = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(host, element);
  const editor = new LexionEditor({
    doc: linkedDoc,
    extensions: [starterKitExtension, ...extensions]
  });
  const webEditor = createLexionWebEditor({ element, editor });
  const toolbar = createLexionToolbar({ element: host, editor: webEditor, items });
  cleanups.push(() => {
    toolbar.destroy();
    webEditor.destroy();
    editor.destroy();
  });
  return { webEditor, editor, host, toolbar };
};

const select = (editor: LexionEditor, from: number, to = from): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))
  );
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

const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
const field = (name: string): HTMLInputElement => {
  const input = dialog()?.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!input) {
    throw new Error(`Missing field: ${name}`);
  }
  return input;
};
const dialogButton = (text: string): HTMLButtonElement => {
  const found = Array.from(dialog()?.querySelectorAll("button") ?? []).find(
    (element) => element.textContent === text
  );
  if (!found) {
    throw new Error(`Missing dialog button: ${text}`);
  }
  return found;
};
const submit = (): void => {
  dialog()
    ?.querySelector("form")
    ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
};
const errorText = (): string | null => {
  const error = dialog()?.querySelector<HTMLElement>('[role="alert"]');
  return error && !error.hidden ? error.textContent : null;
};
const linkHrefs = (editor: LexionEditor): { text: string; href: unknown }[] => {
  const found: { text: string; href: unknown }[] = [];
  editor.state.doc.descendants((node) => {
    const link = node.marks.find((mark) => mark.type.name === "link");
    if (node.isText && link) {
      found.push({ text: node.text ?? "", href: link.attrs["href"] });
    }
  });
  return found;
};

describe("normalizeLinkHref", () => {
  test("adds a protocol to host names and mailto: to e-mail addresses", () => {
    expect(normalizeLinkHref(" example.com/a ")).toBe("https://example.com/a");
    expect(normalizeLinkHref("www.example.com")).toBe("https://www.example.com");
    expect(normalizeLinkHref("example.com", { defaultProtocol: "http" })).toBe(
      "http://example.com"
    );
    expect(normalizeLinkHref("name@example.com")).toBe("mailto:name@example.com");
  });

  test("keeps relative links, fragments and allowed protocols", () => {
    expect(normalizeLinkHref("/reports/1")).toBe("/reports/1");
    expect(normalizeLinkHref("#section")).toBe("#section");
    expect(normalizeLinkHref("tel:+15551234")).toBe("tel:+15551234");
    expect(normalizeLinkHref("https://a.test")).toBe("https://a.test");
  });

  test("refuses empty and unsafe values", () => {
    expect(normalizeLinkHref("   ")).toBeNull();
    expect(normalizeLinkHref("javascript:alert(1)")).toBeNull();
    expect(normalizeLinkHref(" JaVa\tScRiPt:alert(1)")).toBeNull();
    expect(normalizeLinkHref("data:text/html,x")).toBeNull();
    expect(normalizeLinkHref("ftp://a.test", { protocols: ["https:"] })).toBeNull();
  });
});

describe("shortcuts", () => {
  test("Mod is Cmd on Apple platforms and Ctrl elsewhere", () => {
    const ctrlK = new KeyboardEvent("keydown", { key: "k", ctrlKey: true });
    const metaK = new KeyboardEvent("keydown", { key: "K", metaKey: true });
    expect(matchesShortcut(ctrlK, "Mod-k", false)).toBe(true);
    expect(matchesShortcut(metaK, "Mod-k", false)).toBe(false);
    expect(matchesShortcut(metaK, "Mod-k", true)).toBe(true);
    expect(matchesShortcut(ctrlK, "Shift-Mod-k", false)).toBe(false);
    expect(toAriaKeyShortcut("Mod-k", false)).toBe("Control+K");
    expect(toAriaKeyShortcut("Mod-k", true)).toBe("Meta+K");
    expect(formatShortcut("Mod-k", false)).toBe("Ctrl+K");
    expect(formatShortcut("Shift-Mod-k", true)).toBe("⇧⌘K");
  });
});

describe("link popover", () => {
  test("the button announces its shortcut", () => {
    const { host } = setup([createLinkToolbarItem()]);
    const trigger = button(host, "link");
    expect(trigger.getAttribute("aria-keyshortcuts")).toMatch(/^(Control|Meta)\+K$/);
    expect(trigger.getAttribute(lexionToolbarAppearance.tooltipAttribute)).toMatch(/^Link \(/);
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
  });

  test("links the selected text", () => {
    const { editor, host, toolbar } = setup([createLinkToolbarItem()]);
    select(editor, 16, 19);
    button(host, "link").click();
    expect(document.activeElement).toBe(field("href"));
    expect(dialog()?.querySelector('input[name="text"]')).toBeNull();
    expect(() => dialogButton("Remove link")).toThrow();

    field("href").value = "lexion.dev";
    submit();
    expect(toolbar.openPopoverId).toBeNull();
    expect(linkHrefs(editor)).toContainEqual({ text: "now", href: "https://lexion.dev" });
  });

  test("with a cursor outside a link asks for the text and inserts it", () => {
    const { editor, host } = setup([createLinkToolbarItem()]);
    select(editor, 19);
    button(host, "link").click();
    field("href").value = "https://a.test";
    field("text").value = " here";
    submit();
    expect(editor.doc.textContent).toBe("go to the site now here");
    expect(linkHrefs(editor)).toContainEqual({ text: " here", href: "https://a.test" });
  });

  test("with a cursor in a link edits it, opens it safely, or removes it", () => {
    const { editor, host, toolbar } = setup([createLinkToolbarItem()]);
    select(editor, 8);
    button(host, "link").click();
    expect(field("href").value).toBe("https://example.com");
    expect(dialog()?.querySelector('input[name="text"]')).toBeNull();

    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    dialogButton("Open link").click();
    expect(open).toHaveBeenCalledWith("https://example.com", "_blank", "noopener,noreferrer");

    field("href").value = "https://changed.test";
    submit();
    expect(linkHrefs(editor)).toEqual([{ text: "to the site", href: "https://changed.test" }]);

    select(editor, 8);
    button(host, "link").click();
    dialogButton("Remove link").click();
    expect(linkHrefs(editor)).toEqual([]);
    expect(toolbar.openPopoverId).toBeNull();
  });

  test("refuses empty and unsafe URLs with an announced error", () => {
    const { editor, host, toolbar } = setup([createLinkToolbarItem()]);
    select(editor, 16, 19);
    button(host, "link").click();
    submit();
    expect(errorText()).toBe("Enter a link URL.");
    expect(field("href").getAttribute("aria-invalid")).toBe("true");

    field("href").value = "javascript:alert(1)";
    submit();
    expect(errorText()).toBe("This kind of link is not allowed.");
    expect(toolbar.openPopoverId).toBe("link");
    expect(linkHrefs(editor)).toEqual([{ text: "to the site", href: "https://example.com" }]);
    expect(field("href").getAttribute("aria-describedby")).toBe(
      dialog()?.querySelector('[role="alert"]')?.id
    );
  });

  test("Mod-k in the editor opens it; Escape returns focus to the button", () => {
    const { webEditor, host, toolbar } = setup([createLinkToolbarItem()]);
    const editorDom = webEditor.editor.view?.dom;
    expect(editorDom).toBeTruthy();
    const apple = /mac|iphone|ipad/i.test(navigator.platform);
    const event = new KeyboardEvent("keydown", {
      key: "k",
      bubbles: true,
      cancelable: true,
      ...(apple ? { metaKey: true } : { ctrlKey: true })
    });
    editorDom?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(toolbar.openPopoverId).toBe("link");

    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
    );
    expect(toolbar.openPopoverId).toBeNull();
    expect(document.activeElement).toBe(button(host, "link"));
  });

  test("the shortcut is ignored outside the editor and while read-only", () => {
    const { host, toolbar } = setup([createLinkToolbarItem({ shortcut: "Alt-k" })]);
    const outside = document.createElement("input");
    document.body.appendChild(outside);
    outside.dispatchEvent(new KeyboardEvent("keydown", { key: "k", altKey: true, bubbles: true }));
    expect(toolbar.openPopoverId).toBeNull();

    toolbar.setReadOnly(true);
    const editorDom = host.ownerDocument.querySelector(".ProseMirror");
    editorDom?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", altKey: true, bubbles: true })
    );
    expect(toolbar.openPopoverId).toBeNull();
  });

  test("labels can be translated and the shortcut turned off", () => {
    const { editor, host } = setup([
      createLinkToolbarItem({ shortcut: null, labels: { title: "Enlace", save: "Guardar" } })
    ]);
    select(editor, 16, 19);
    expect(button(host, "link").hasAttribute("aria-keyshortcuts")).toBe(false);
    button(host, "link").click();
    expect(dialog()?.getAttribute("aria-label")).toBe("Enlace");
    expect(dialogButton("Guardar").type).toBe("submit");
  });
});

describe("image-from-URL popover", () => {
  test("inserts an image with alt text", () => {
    const { editor, host, toolbar } = setup([createImageUrlToolbarItem()]);
    select(editor, 19);
    button(host, "image-url").click();
    expect(document.activeElement).toBe(field("src"));
    field("src").value = " https://cdn.test/a.png ";
    field("alt").value = "Chart";
    submit();
    expect(toolbar.openPopoverId).toBeNull();
    const images: Record<string, unknown>[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "image") images.push(node.attrs);
    });
    expect(images).toEqual([
      expect.objectContaining({ src: "https://cdn.test/a.png", alt: "Chart" })
    ]);
  });

  test("refuses javascript: and data: URLs before running the command", () => {
    const execute = vi.fn(() => true);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const toolbar = createLexionToolbar({
      element: host,
      editor: { execute },
      items: [createImageUrlToolbarItem()]
    });
    cleanups.push(() => toolbar.destroy());
    button(host, "image-url").click();
    for (const value of ["javascript:alert(1)", "data:image/png;base64,AAAA", "  "]) {
      field("src").value = value;
      submit();
      expect(errorText()).not.toBeNull();
    }
    expect(execute).not.toHaveBeenCalled();
  });

  test("reports a command that did not insert anything and stays open", () => {
    const execute = vi.fn(() => false);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const toolbar = createLexionToolbar({
      element: host,
      editor: { execute },
      items: [createImageUrlToolbarItem({ command: "insertImageFigure" })]
    });
    cleanups.push(() => toolbar.destroy());
    button(host, "image-url").click();
    field("src").value = "/images/a.png";
    submit();
    expect(execute).toHaveBeenCalledWith("insertImageFigure", { src: "/images/a.png" });
    expect(errorText()).toBe("The image could not be inserted here.");
    expect(toolbar.openPopoverId).toBe("image-url");
  });
});
