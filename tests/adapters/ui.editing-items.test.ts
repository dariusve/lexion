import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, isActive, type LexionExtension } from "@lexion-rte/core";
import {
  BlockStyles,
  ListStyles,
  StarterKit,
  Subscript,
  Superscript
} from "@lexion-rte/starter-kit";
import { SpecialCharacters } from "@lexion-rte/starter-kit/special-characters";
import { fromHTML } from "@lexion-rte/tools";
import {
  createEditingToolbarItems,
  createLexionToolbar,
  createListPropertiesToolbarItem,
  createSpecialCharactersToolbarItem,
  lexionSpecialCharactersClassNames,
  lexionToolbarAppearance,
  type LexionToolbar,
  type LexionToolbarItemInput
} from "@lexion-rte/ui";

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const allExtensions: LexionExtension[] = [
  StarterKit.configure({ trailingNode: false }),
  SpecialCharacters,
  ListStyles,
  BlockStyles,
  Subscript,
  Superscript
];

const setup = (
  html: string,
  items: readonly LexionToolbarItemInput[],
  extensions: LexionExtension[] = allExtensions
): { editor: LexionEditor; host: HTMLElement; toolbar: LexionToolbar } => {
  const editor = new LexionEditor({ extensions });
  fromHTML(editor, html);
  const host = document.createElement("div");
  document.body.appendChild(host);
  const toolbar = createLexionToolbar({ element: host, editor, items });
  cleanups.push(() => {
    toolbar.destroy();
    editor.destroy();
  });
  return { editor, host, toolbar };
};

const textPos = (editor: LexionEditor, text: string): number => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text?.includes(text)) {
      found = pos + (node.text?.indexOf(text) ?? 0);
    }
  });
  if (found < 0) throw new Error(`No text ${text}`);
  return found;
};
const cursorAt = (editor: LexionEditor, pos: number, to = pos): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos, to))
  );
};
const button = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.itemIdAttribute}="${id}"]`
  );
  if (!element) throw new Error(`Missing toolbar button: ${id}`);
  return element;
};
const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
const characters = (): HTMLButtonElement[] =>
  Array.from(
    dialog()?.querySelectorAll<HTMLButtonElement>(
      `.${lexionSpecialCharactersClassNames.character}`
    ) ?? []
  );
const key = (element: Element, name: string): void => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
};
const typeInto = (input: HTMLInputElement, value: string): void => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};
const listAttrs = (editor: LexionEditor): Record<string, unknown> => {
  let attrs: Record<string, unknown> = {};
  editor.state.doc.descendants((node) => {
    if (node.type.name.endsWith("_list") && Object.keys(attrs).length === 0) attrs = node.attrs;
  });
  return attrs;
};

describe("special characters picker", () => {
  test("browses a category with the keyboard and inserts at the cursor", () => {
    const { editor, host, toolbar } = setup("<p>ab</p>", [createSpecialCharactersToolbarItem()]);
    cursorAt(editor, textPos(editor, "b"));
    button(host, "special-characters").click();
    const search = dialog()?.querySelector<HTMLInputElement>('input[name="search"]');
    expect(document.activeElement).toBe(search);
    const first = characters()[0];
    expect(first?.getAttribute("aria-label")).toBeTruthy();
    expect(first?.tabIndex).toBe(0);
    expect(characters()[1]?.tabIndex).toBe(-1);

    key(search as Element, "ArrowDown");
    expect(document.activeElement).toBe(first);
    key(first as Element, "ArrowRight");
    const second = characters()[1];
    expect(document.activeElement).toBe(second);
    expect(second?.tabIndex).toBe(0);
    const inserted = second?.textContent ?? "";
    second?.click();
    expect(toolbar.openPopoverId).toBeNull();
    expect(editor.state.doc.textContent).toBe(`a${inserted}b`);
  });

  test("search shows matches across categories and announces the count", () => {
    const { editor, host } = setup("<p>x</p>", [createSpecialCharactersToolbarItem()]);
    cursorAt(editor, 1);
    button(host, "special-characters").click();
    const search = dialog()?.querySelector<HTMLInputElement>('input[name="search"]');
    if (!search) throw new Error("Missing search");
    const status = dialog()?.querySelector('[role="status"]');
    typeInto(search, "degree");
    expect(characters().map((item) => item.textContent)).toContain("°");
    expect(status?.textContent).toMatch(/^\d+ characters found\.$/);

    typeInto(search, "zzzz-no-such-character");
    expect(characters()).toHaveLength(0);
    expect(status?.textContent).toBe("No characters found.");

    typeInto(search, "");
    expect(characters().length).toBeGreaterThan(0);
    expect(status?.textContent).toBe("");
  });

  test("the category select switches the grid; custom categories work without the extension's storage", () => {
    const { editor, host } = setup("<p>x</p>", [
      createSpecialCharactersToolbarItem({
        categories: [
          { id: "one", label: "One", characters: [{ character: "→", title: "Right arrow" }] },
          {
            id: "two",
            label: "Two",
            characters: [
              { character: "€", title: "Euro sign" },
              { character: "£", title: "Pound sign" }
            ]
          }
        ]
      })
    ]);
    cursorAt(editor, 1);
    button(host, "special-characters").click();
    expect(characters().map((item) => item.textContent)).toEqual(["→"]);
    const select = dialog()?.querySelector<HTMLSelectElement>('select[name="category"]');
    if (!select) throw new Error("Missing select");
    select.value = "two";
    select.dispatchEvent(new Event("change"));
    expect(characters().map((item) => item.textContent)).toEqual(["€", "£"]);
    expect(dialog()?.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Two");

    const search = dialog()?.querySelector<HTMLInputElement>('input[name="search"]');
    typeInto(search as HTMLInputElement, "pound");
    expect(characters().map((item) => item.textContent)).toEqual(["£"]);
  });

  test("is disabled without the SpecialCharacters extension", () => {
    const { editor, host } = setup(
      "<p>x</p>",
      [createSpecialCharactersToolbarItem()],
      [StarterKit.configure({ trailingNode: false })]
    );
    cursorAt(editor, 1);
    expect(button(host, "special-characters").disabled).toBe(true);
  });
});

describe("list properties panel", () => {
  test("edits the style, start and reversed order of a numbered list", () => {
    const { editor, host, toolbar } = setup('<ol start="3"><li><p>one</p></li></ol>', [
      createListPropertiesToolbarItem()
    ]);
    cursorAt(editor, textPos(editor, "one"));
    button(host, "list-properties").click();
    const style = dialog()?.querySelector<HTMLSelectElement>('select[name="listStyleType"]');
    const start = dialog()?.querySelector<HTMLInputElement>('input[name="start"]');
    const reversed = dialog()?.querySelector<HTMLInputElement>('input[name="reversed"]');
    if (!style || !start || !reversed) throw new Error("Missing fields");
    expect(document.activeElement).toBe(style);
    expect(start.value).toBe("3");
    expect(Array.from(style.options).map((option) => option.value)).toContain("upper-roman");

    style.value = "upper-roman";
    start.value = "5";
    reversed.checked = true;
    dialog()
      ?.querySelector("form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(toolbar.openPopoverId).toBeNull();
    expect(listAttrs(editor)).toMatchObject({
      listStyleType: "upper-roman",
      order: 5,
      reversed: true
    });
    // One undo step reverts the whole panel.
    editor.execute("undo");
    expect(listAttrs(editor)).toMatchObject({ listStyleType: null, order: 3, reversed: false });
  });

  test("a bullet list offers bullet styles only and no start field", () => {
    const { editor, host } = setup('<ul style="list-style-type: square"><li><p>one</p></li></ul>', [
      createListPropertiesToolbarItem()
    ]);
    cursorAt(editor, textPos(editor, "one"));
    button(host, "list-properties").click();
    const style = dialog()?.querySelector<HTMLSelectElement>('select[name="listStyleType"]');
    expect(style?.value).toBe("square");
    expect(Array.from(style?.options ?? []).map((option) => option.value)).toEqual([
      "",
      "disc",
      "circle",
      "square"
    ]);
    expect(dialog()?.querySelector('input[name="start"]')).toBeNull();
    expect(dialog()?.querySelector('input[name="reversed"]')).toBeNull();
    if (!style) throw new Error("Missing select");
    style.value = "";
    dialog()
      ?.querySelector("form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(listAttrs(editor)["listStyleType"]).toBeNull();
  });

  test("refuses an invalid start number and changes nothing", () => {
    const { editor, host, toolbar } = setup("<ol><li><p>one</p></li></ol>", [
      createListPropertiesToolbarItem()
    ]);
    cursorAt(editor, textPos(editor, "one"));
    const before = editor.state.doc;
    button(host, "list-properties").click();
    const start = dialog()?.querySelector<HTMLInputElement>('input[name="start"]');
    if (!start) throw new Error("Missing start");
    start.value = "-2";
    dialog()
      ?.querySelector("form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(toolbar.openPopoverId).toBe("list-properties");
    expect(start.getAttribute("aria-invalid")).toBe("true");
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(
      "Enter a whole number from 0 to 999999."
    );
    expect(editor.state.doc).toBe(before);
  });

  test("is disabled outside a list", () => {
    const { editor, host } = setup("<p>x</p>", [createListPropertiesToolbarItem()]);
    cursorAt(editor, 1);
    expect(button(host, "list-properties").disabled).toBe(true);
  });
});

describe("editing buttons", () => {
  test("subscript and superscript toggle and show as pressed", () => {
    const { editor, host } = setup("<p>H2O</p>", createEditingToolbarItems());
    const two = textPos(editor, "2");
    cursorAt(editor, two, two + 1);
    expect(button(host, "subscript").getAttribute("aria-pressed")).toBe("false");
    button(host, "subscript").click();
    expect(isActive(editor.state, "subscript")).toBe(true);
    expect(button(host, "subscript").getAttribute("aria-pressed")).toBe("true");

    button(host, "superscript").click();
    expect(isActive(editor.state, "superscript")).toBe(true);
    expect(isActive(editor.state, "subscript")).toBe(false);
    expect(button(host, "subscript").getAttribute("aria-pressed")).toBe("false");
  });

  test("indent moves a paragraph with BlockStyles; outdent moves it back", () => {
    const { editor, host } = setup("<p>text</p>", createEditingToolbarItems());
    cursorAt(editor, 1);
    expect(button(host, "outdent").disabled).toBe(true);
    button(host, "indent").click();
    expect(editor.state.doc.firstChild?.attrs["indent"]).toBeTruthy();
    expect(button(host, "outdent").disabled).toBe(false);
    button(host, "outdent").click();
    expect(editor.state.doc.firstChild?.attrs["indent"]).toBeNull();
  });

  test('indent: "list" nests list items without BlockStyles', () => {
    const { editor, host } = setup(
      "<ul><li><p>one</p></li><li><p>two</p></li></ul>",
      createEditingToolbarItems({ indent: "list", items: ["outdent", "indent"] }),
      [StarterKit.configure({ trailingNode: false })]
    );
    expect(
      Array.from(host.querySelectorAll(`[${lexionToolbarAppearance.itemIdAttribute}]`)).map(
        (element) => element.getAttribute(lexionToolbarAppearance.itemIdAttribute)
      )
    ).toEqual(["outdent", "indent"]);
    cursorAt(editor, textPos(editor, "two"));
    button(host, "indent").click();
    expect(editor.state.doc.firstChild?.childCount).toBe(1);
  });

  test("block quote, line and strikethrough", () => {
    const { editor, host } = setup("<p>text</p>", createEditingToolbarItems());
    cursorAt(editor, 1, 5);
    button(host, "strike").click();
    expect(button(host, "strike").getAttribute("aria-pressed")).toBe("true");
    button(host, "blockquote").click();
    expect(editor.state.doc.firstChild?.type.name).toBe("blockquote");
    expect(button(host, "blockquote").getAttribute("aria-pressed")).toBe("true");
    button(host, "horizontal-rule").click();
    let rules = 0;
    editor.state.doc.descendants((node) => {
      if (node.type.name === "horizontal_rule") rules += 1;
    });
    expect(rules).toBe(1);
  });

  test("subscript and superscript are disabled without their marks", () => {
    const { editor, host } = setup("<p>text</p>", createEditingToolbarItems(), [
      StarterKit.configure({ trailingNode: false })
    ]);
    cursorAt(editor, 1, 3);
    expect(button(host, "subscript").disabled).toBe(true);
    expect(button(host, "superscript").disabled).toBe(true);
    expect(button(host, "strike").disabled).toBe(false);
  });
});
