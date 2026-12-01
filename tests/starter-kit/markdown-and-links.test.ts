import { afterEach, describe, expect, test, vi } from "vitest";
import { Fragment, Slice } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const emptyDoc: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };

const mount = (
  options: {
    extensions?: LexionExtension[];
    doc?: JSONDocument;
    readOnly?: boolean;
    /** Cursor position; default the end of the document. */
    cursor?: number;
  } = {}
) => {
  const editor = new LexionEditor({
    doc: options.doc ?? emptyDoc,
    extensions: options.extensions ?? [StarterKit]
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({
    element,
    editor,
    readOnly: options.readOnly ?? false
  });
  controllers.push(controller);
  const view = controller.view;
  view.dispatch(
    view.state.tr.setSelection(
      options.cursor === undefined
        ? TextSelection.atEnd(view.state.doc)
        : TextSelection.create(view.state.doc, options.cursor)
    )
  );
  return { editor, view };
};

/** Types `text` at the cursor the way ProseMirror's input handling would. */
const type = (view: EditorView, text: string): void => {
  for (const char of text) {
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (handler) =>
      handler(view, from, to, char, () => view.state.tr.insertText(char, from, to))
    );
    if (!handled) {
      view.dispatch(view.state.tr.insertText(char, from, to));
    }
  }
};

const press = (view: EditorView, key: string): void => {
  view.dom.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
};

/** Pastes plain text the way the view does (handlePaste first, then the paste transaction). */
const paste = (view: EditorView, text: string): void => {
  const slice = new Slice(Fragment.from(view.state.schema.text(text)), 0, 0);
  const handled = view.someProp("handlePaste", (handler) =>
    handler(view, new Event("paste") as ClipboardEvent, slice)
  );
  if (!handled) {
    view.dispatch(
      view.state.tr.replaceSelection(slice).setMeta("paste", true).setMeta("uiEvent", "paste")
    );
  }
};

/** The marks of the text that reads `text`, as mark names. */
const marksOf = (editor: LexionEditor, text: string): string[] => {
  let names: string[] | null = null;
  editor.doc.descendants((node) => {
    if (node.isText && node.text === text) {
      names = node.marks.map((mark) => mark.type.name);
    }
  });
  if (names === null) {
    throw new Error(`No text node "${text}" in ${JSON.stringify(editor.getJSON())}`);
  }
  return names;
};

const linkHrefOf = (editor: LexionEditor, text: string): string | undefined => {
  let href: string | undefined;
  editor.doc.descendants((node) => {
    const link = node.marks.find((mark) => mark.type.name === "link");
    if (node.isText && node.text === text && link) {
      href = link.attrs["href"] as string;
    }
  });
  return href;
};

describe("Markdown mark input rules", () => {
  test.each([
    ["**bold**", "bold", "strong"],
    ["__bold__", "bold", "strong"],
    ["*em*", "em", "em"],
    ["_em_", "em", "em"],
    ["`code`", "code", "code"],
    ["~~gone~~", "gone", "strike"]
  ])("typing %s marks %s", (typed, text, mark) => {
    const { editor, view } = mount();
    type(view, `x ${typed}`);
    expect(editor.doc.textContent).toBe(`x ${text}`);
    expect(marksOf(editor, text)).toEqual([mark]);

    // The mark does not continue into the next typed text.
    type(view, " next");
    expect(marksOf(editor, " next")).toEqual([]);
  });

  test("only fires at a word start, so snake_case and a**b** stay text", () => {
    const { editor, view } = mount();
    type(view, "snake_case_name a**b** ");
    expect(editor.doc.textContent).toBe("snake_case_name a**b** ");
    expect(view.dom.querySelector("em, strong")).toBeNull();
  });

  test("typing **bold** does not trigger italic on the way", () => {
    const { editor, view } = mount();
    type(view, "**bold**");
    expect(marksOf(editor, "bold")).toEqual(["strong"]);
  });

  test("does not fire inside code blocks or code marks", () => {
    const { editor, view } = mount({
      doc: { type: "doc", content: [{ type: "code_block" }] },
      cursor: 1
    });
    type(view, "**x**");
    expect(editor.doc.textContent).toBe("**x**");
  });

  test("Backspace right after the rule gives back the typed text", () => {
    const { editor, view } = mount();
    type(view, "**bold**");
    press(view, "Backspace");
    expect(editor.doc.textContent).toBe("**bold**");
    expect(view.dom.querySelector("strong")).toBeNull();
  });
});

describe("Markdown mark paste rules", () => {
  test("pasted Markdown marks become marks", () => {
    const { editor, view } = mount();
    paste(view, "a **b** c *d* e `f` g ~~h~~");
    expect(editor.doc.textContent).toBe("a b c d e f g h");
    expect(marksOf(editor, "b")).toEqual(["strong"]);
    expect(marksOf(editor, "d")).toEqual(["em"]);
    expect(marksOf(editor, "f")).toEqual(["code"]);
    expect(marksOf(editor, "h")).toEqual(["strike"]);
  });
});

describe("Link autolink", () => {
  test("typing a space after a URL links it", () => {
    const { editor, view } = mount();
    type(view, "see https://lexion.dev/docs ");
    expect(editor.doc.textContent).toBe("see https://lexion.dev/docs ");
    expect(linkHrefOf(editor, "https://lexion.dev/docs")).toBe("https://lexion.dev/docs");
    // The space after it is not part of the link.
    type(view, "more");
    expect(marksOf(editor, " more")).toEqual([]);
  });

  test("www. URLs get https and trailing punctuation stays out", () => {
    const { editor, view } = mount();
    type(view, "go www.lexion.dev. ");
    expect(linkHrefOf(editor, "www.lexion.dev")).toBe("https://www.lexion.dev");
    expect(marksOf(editor, ". ")).toEqual([]);
  });

  test("can be turned off and does not fire in code blocks", () => {
    const off = mount({ extensions: [StarterKit.configure({ link: { autolink: false } })] });
    type(off.view, "https://a.dev ");
    expect(off.view.dom.querySelector("a")).toBeNull();

    const code = mount({ doc: { type: "doc", content: [{ type: "code_block" }] }, cursor: 1 });
    type(code.view, "https://a.dev ");
    expect(code.view.dom.querySelector("a")).toBeNull();
  });

  test("respects the protocol allowlist", () => {
    const { view } = mount({
      extensions: [StarterKit.configure({ link: { protocols: ["mailto:"] } })]
    });
    type(view, "https://a.dev ");
    expect(view.dom.querySelector("a")).toBeNull();
  });
});

describe("Link on paste", () => {
  const selectWord = (view: EditorView, from: number, to: number): void => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
  };

  test("pasting a URL over selected text links the text", () => {
    const { editor, view } = mount({
      doc: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "read the docs" }] }]
      }
    });
    selectWord(view, 10, 14);
    paste(view, "https://lexion.dev/docs");
    expect(editor.doc.textContent).toBe("read the docs");
    expect(linkHrefOf(editor, "docs")).toBe("https://lexion.dev/docs");
  });

  test("pasting non-URL text over a selection replaces it as usual", () => {
    const { editor, view } = mount({
      doc: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "old" }] }]
      }
    });
    selectWord(view, 1, 4);
    paste(view, "new text");
    expect(editor.doc.textContent).toBe("new text");
  });

  test("URLs inside pasted text become links", () => {
    const { editor, view } = mount();
    paste(view, "see https://a.dev and www.b.dev, ok");
    expect(linkHrefOf(editor, "https://a.dev")).toBe("https://a.dev");
    expect(linkHrefOf(editor, "www.b.dev")).toBe("https://www.b.dev");
  });

  test("linkOnPaste: false turns both off", () => {
    const { editor, view } = mount({
      extensions: [StarterKit.configure({ link: { linkOnPaste: false } })],
      doc: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "docs" }] }]
      }
    });
    selectWord(view, 1, 5);
    paste(view, "https://a.dev");
    expect(editor.doc.textContent).toBe("https://a.dev");
    expect(view.dom.querySelector("a")).toBeNull();
  });
});

describe("Link open on click", () => {
  const linkedDoc: JSONDocument = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "site",
            marks: [{ type: "link", attrs: { href: "https://lexion.dev", title: null } }]
          }
        ]
      }
    ]
  };

  const click = (view: EditorView, pos: number): boolean =>
    view.someProp("handleClick", (handler) =>
      handler(view, pos, new MouseEvent("click", { button: 0 }))
    ) ?? false;

  test("opens links in read-only views by default, not while editing", () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);

    const editing = mount({ doc: linkedDoc });
    expect(click(editing.view, 2)).toBe(false);
    expect(open).not.toHaveBeenCalled();

    const reading = mount({ doc: linkedDoc, readOnly: true });
    expect(click(reading.view, 2)).toBe(true);
    expect(open).toHaveBeenCalledWith("https://lexion.dev", "_blank", "noopener,noreferrer");
  });

  test("openOnClick: true opens while editing, false never", () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const always = mount({
      doc: linkedDoc,
      extensions: [StarterKit.configure({ link: { openOnClick: true } })]
    });
    expect(click(always.view, 2)).toBe(true);

    const never = mount({
      doc: linkedDoc,
      readOnly: true,
      extensions: [StarterKit.configure({ link: { openOnClick: false } })]
    });
    expect(click(never.view, 2)).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
