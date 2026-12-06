import { afterEach, describe, expect, test, vi } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  StarterKit,
  TableOfContents,
  UniqueId,
  getTableOfContents,
  type TableOfContentsHeading,
  type TableOfContentsStorage
} from "@lexion-rte/starter-kit";
import { createTableOfContents, lexionTableOfContentsClassNames } from "@lexion-rte/ui";
import { createLexionWebEditor } from "@lexion-rte/web";

const heading = (level: number, text: string) => ({
  type: "heading",
  attrs: { level },
  content: [{ type: "text", text }]
});
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

const doc: JSONDocument = {
  type: "doc",
  content: [
    paragraph("intro"),
    heading(1, "Overview"),
    paragraph("body"),
    heading(2, "Details"),
    { type: "blockquote", content: [heading(3, "Quoted")] },
    heading(2, "End")
  ]
};

const editors: LexionEditor[] = [];
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  editors.splice(0).forEach((editor) => editor.destroy());
  document.body.innerHTML = "";
});

const create = (extensions: LexionExtension[] = [TableOfContents]): LexionEditor => {
  const editor = new LexionEditor({
    doc,
    extensions: [StarterKit.configure({ trailingNode: false }), ...extensions]
  });
  editors.push(editor);
  return editor;
};

const storage = (editor: LexionEditor) =>
  editor.storage["tableOfContents"] as TableOfContentsStorage;

const brief = (headings: readonly TableOfContentsHeading[]) =>
  headings.map((entry) => `${entry.level}:${entry.text}${entry.active ? "*" : ""}`);

const select = (editor: LexionEditor, pos: number) =>
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos))
  );

describe("TableOfContents", () => {
  test("lists headings in order, nested ones too, with the cursor's section active", () => {
    const editor = create();
    // The cursor starts in the intro, before any heading.
    expect(brief(storage(editor).headings)).toEqual([
      "1:Overview",
      "2:Details",
      "3:Quoted",
      "2:End"
    ]);
    const details = storage(editor).headings[1]!;
    expect(details).toMatchObject({ index: 1, id: null, level: 2 });
    expect(editor.doc.nodeAt(details.pos)?.textContent).toBe("Details");

    // In the paragraph after "Overview".
    select(editor, storage(editor).headings[1]!.pos - 2);
    expect(brief(storage(editor).headings)).toEqual([
      "1:Overview*",
      "2:Details",
      "3:Quoted",
      "2:End"
    ]);
  });

  test("uses UniqueId ids when present", () => {
    let next = 0;
    const editor = create([
      UniqueId.configure({ types: ["heading"], generateId: () => `h${++next}` }),
      TableOfContents
    ]);
    expect(storage(editor).headings.map((entry) => entry.id)).toEqual(["h1", "h2", "h3", "h4"]);
  });

  test("onUpdate runs on create and when the list changes, not on unrelated edits", () => {
    const onUpdate = vi.fn();
    const editor = create([TableOfContents.configure({ onUpdate })]);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0]?.[1]).toBe(editor);

    // Typing in the intro shifts positions only.
    editor.dispatchTransaction(editor.state.tr.insertText("more ", 1));
    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Renaming a heading changes the list.
    const overview = storage(editor).headings[0]!;
    editor.dispatchTransaction(editor.state.tr.insertText("1. ", overview.pos + 1));
    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(brief(onUpdate.mock.calls[1]?.[0] as TableOfContentsHeading[])[0]).toBe("1:1. Overview");

    // Moving into a section changes the active heading.
    select(editor, overview.pos + 2);
    expect(onUpdate).toHaveBeenCalledTimes(3);
  });

  test("scrollToHeading moves the cursor to a heading by index or id", () => {
    let next = 0;
    const editor = create([
      UniqueId.configure({ types: ["heading"], generateId: () => `h${++next}` }),
      TableOfContents
    ]);
    expect(editor.commands.scrollToHeading(2)).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe("Quoted");
    expect(editor.state.selection.$from.parentOffset).toBe(0);

    expect(editor.commands.scrollToHeading("h4")).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe("End");

    expect(editor.commands.scrollToHeading(9)).toBe(false);
    expect(editor.commands.scrollToHeading("missing")).toBe(false);
  });

  test("getTableOfContents works on any document and takes node types", () => {
    const editor = create([]);
    expect(brief(getTableOfContents(editor.doc, { types: ["paragraph"] }))).toEqual([
      "1:intro",
      "1:body"
    ]);
  });
});

describe("createTableOfContents", () => {
  test("renders, follows edits, marks the active heading and navigates", () => {
    const editor = create();
    const element = document.createElement("div");
    document.body.appendChild(element);
    const web = createLexionWebEditor({ element, editor });
    cleanups.push(() => web.destroy());
    const host = document.createElement("aside");
    document.body.appendChild(host);
    const toc = createTableOfContents({ element: host, editor: web });
    cleanups.push(() => toc.destroy());

    const nav = host.querySelector("nav")!;
    expect(nav.getAttribute("aria-label")).toBe("Table of contents");
    const buttons = () =>
      Array.from(
        nav.querySelectorAll<HTMLButtonElement>(`.${lexionTableOfContentsClassNames.link}`)
      );
    expect(buttons().map((button) => button.textContent)).toEqual([
      "Overview",
      "Details",
      "Quoted",
      "End"
    ]);
    const depths = Array.from(nav.querySelectorAll<HTMLElement>("li")).map((item) =>
      item.style.getPropertyValue("--lexion-toc-depth")
    );
    expect(depths).toEqual(["0", "1", "2", "1"]);

    buttons()[3]!.click();
    expect(editor.state.selection.$from.parent.textContent).toBe("End");
    expect(buttons()[3]!.getAttribute("aria-current")).toBe("location");

    editor.setContent("<p>none</p>");
    expect(nav.querySelector(`.${lexionTableOfContentsClassNames.empty}`)?.textContent).toBe(
      "No headings"
    );

    toc.destroy();
    expect(host.querySelector("nav")).toBeNull();
  });

  test("onSelect replaces the default; empty heading text is labeled", () => {
    const editor = create();
    editor.setContent({
      type: "doc",
      content: [{ type: "heading", attrs: { level: 2 } }, paragraph("x")]
    });
    const host = document.createElement("div");
    document.body.appendChild(host);
    const onSelect = vi.fn();
    const toc = createTableOfContents({
      element: host,
      editor,
      onSelect,
      labels: { untitled: "(empty)" }
    });
    cleanups.push(() => toc.destroy());
    const button = host.querySelector<HTMLButtonElement>("button")!;
    expect(button.textContent).toBe("(empty)");
    button.click();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ level: 2 }), editor);
  });
});
