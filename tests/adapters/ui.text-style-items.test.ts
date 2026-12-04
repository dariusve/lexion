import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, getAttributes, type JSONDocument } from "@lexion-rte/core";
import {
  BackgroundColor,
  Color,
  FontSize,
  StarterKit,
  TextStyle,
  starterKitExtension
} from "@lexion-rte/starter-kit";
import {
  lexionColorPalette,
  createBlockFormatToolbarItem,
  createColorToolbarItem,
  createFontSizeToolbarItem,
  createLexionToolbar,
  lexionToolbarAppearance,
  ptFontSizes,
  type LexionToolbar,
  type LexionToolbarItemInput
} from "@lexion-rte/ui";

// "Title" is 1..6 (heading), "plain red" 8..17 with "red" (14..17) colored.
const doc: JSONDocument = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "plain " },
        {
          type: "text",
          text: "red",
          marks: [{ type: "textStyle", attrs: { color: "hsl(0, 75%, 60%)", fontSize: "13px" } }]
        }
      ]
    }
  ]
};

/** The same text without styles, for an editor without `TextStyle`. */
const plainDoc: JSONDocument = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] },
    { type: "paragraph", content: [{ type: "text", text: "plain red" }] }
  ]
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const setup = (
  items: readonly LexionToolbarItemInput[],
  styled = true
): { editor: LexionEditor; host: HTMLElement; toolbar: LexionToolbar } => {
  const editor = new LexionEditor({
    doc: styled ? doc : plainDoc,
    extensions: styled
      ? [
          StarterKit,
          TextStyle.configure({ styleProperties: ["color", "font-size", "background-color"] }),
          Color,
          BackgroundColor,
          FontSize
        ]
      : [starterKitExtension]
  });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const toolbar = createLexionToolbar({ element: host, editor, items });
  cleanups.push(() => {
    toolbar.destroy();
    editor.destroy();
  });
  return { editor, host, toolbar };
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

const option = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}="${id}"]`
  );
  if (!element) {
    throw new Error(`Missing option: ${id}`);
  }
  return element;
};

const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
const swatch = (label: string): HTMLButtonElement => {
  const element = dialog()?.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!element) {
    throw new Error(`Missing swatch: ${label}`);
  }
  return element;
};
const key = (element: Element, name: string): void => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
};
const textStyle = (editor: LexionEditor): Record<string, unknown> =>
  getAttributes(editor.state, "textStyle");
const label = (element: HTMLElement): string | null | undefined =>
  element.querySelector(`.${lexionToolbarAppearance.labelClassName}`)?.textContent;

describe("color picker", () => {
  test("shows the palette with the current color pressed and focused", () => {
    const { editor, host } = setup([createColorToolbarItem()]);
    select(editor, 15);
    button(host, "font-color").click();
    expect(dialog()?.getAttribute("aria-label")).toBe("Font Color");
    expect(dialog()?.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      "Font colors"
    );
    expect(dialog()?.querySelectorAll('[role="group"] button')).toHaveLength(
      lexionColorPalette.length
    );
    // "hsl(0, 75%, 60%)" in the document matches the palette's "hsl(0,75%,60%)".
    expect(swatch("Red").getAttribute("aria-pressed")).toBe("true");
    expect(swatch("Blue").getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(swatch("Red"));
    expect(swatch("Red").tabIndex).toBe(0);
    expect(swatch("Blue").tabIndex).toBe(-1);
  });

  test("applies a color in the palette's format and closes", () => {
    const { editor, host, toolbar } = setup([createColorToolbarItem()]);
    select(editor, 8, 13);
    button(host, "font-color").click();
    swatch("Blue").click();
    expect(toolbar.openPopoverId).toBeNull();
    select(editor, 9);
    expect(textStyle(editor)["color"]).toBe("hsl(240,75%,60%)");
  });

  test("removes the color and keeps other styles", () => {
    const { editor, host } = setup([createColorToolbarItem()]);
    select(editor, 14, 17);
    button(host, "font-color").click();
    Array.from(dialog()?.querySelectorAll("button") ?? [])
      .find((element) => element.textContent === "Remove color")
      ?.click();
    select(editor, 15);
    expect(textStyle(editor)["color"]).toBeNull();
    expect(textStyle(editor)["fontSize"]).toBe("13px");
  });

  test("arrow keys move between swatches by column and row", () => {
    const { editor, host } = setup([createColorToolbarItem({ columns: 5 })]);
    select(editor, 9);
    button(host, "font-color").click();
    const first = swatch("Black");
    expect(document.activeElement).toBe(first);
    key(first, "ArrowRight");
    expect(document.activeElement).toBe(swatch("Dim grey"));
    key(swatch("Dim grey"), "ArrowDown");
    expect(document.activeElement).toBe(swatch("Orange"));
    expect(swatch("Orange").tabIndex).toBe(0);
    expect(first.tabIndex).toBe(-1);
    key(swatch("Orange"), "End");
    expect(document.activeElement).toBe(swatch("Purple"));
  });

  test("background color uses its own commands", () => {
    const { editor, host } = setup([createColorToolbarItem({ type: "backgroundColor" })]);
    select(editor, 8, 13);
    button(host, "font-background-color").click();
    expect(dialog()?.getAttribute("aria-label")).toBe("Font Background Color");
    swatch("Yellow").click();
    select(editor, 9);
    expect(textStyle(editor)["backgroundColor"]).toBe("hsl(60,75%,60%)");
  });

  test("accepts a valid hex color and refuses anything else", () => {
    const { editor, host, toolbar } = setup([createColorToolbarItem()]);
    select(editor, 8, 13);
    button(host, "font-color").click();
    const input = dialog()?.querySelector<HTMLInputElement>('input[name="color"]');
    const form = dialog()?.querySelector("form");
    if (!input || !form) throw new Error("Missing custom color field");
    for (const value of ["red; background:url(x)", "#12", "javascript:alert(1)"]) {
      input.value = value;
      form.dispatchEvent(new Event("submit", { cancelable: true }));
      expect(input.getAttribute("aria-invalid")).toBe("true");
    }
    expect(toolbar.openPopoverId).toBe("font-color");
    input.value = "#1D4ED8";
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(toolbar.openPopoverId).toBeNull();
    select(editor, 9);
    expect(textStyle(editor)["color"]).toBe("#1d4ed8");
  });

  test("can leave out the custom field and use another palette", () => {
    const { editor, host } = setup([
      createColorToolbarItem({
        customColor: false,
        colors: [{ color: "#000000", label: "Ink" }]
      })
    ]);
    select(editor, 9);
    button(host, "font-color").click();
    expect(dialog()?.querySelector("input")).toBeNull();
    expect(swatch("Ink").style.backgroundColor).not.toBe("");
  });

  test("is disabled when the Color extension is missing", () => {
    const { host } = setup([createColorToolbarItem()], false);
    expect(button(host, "font-color").disabled).toBe(true);
  });
});

describe("font size dropdown", () => {
  test("checks the size at the selection, with Default for none", () => {
    const { editor, host } = setup([createFontSizeToolbarItem()]);
    select(editor, 9);
    expect(option(host, "default").getAttribute("aria-checked")).toBe("true");
    expect(label(button(host, "font-size"))).toBe("Default");

    select(editor, 15);
    expect(option(host, "size-13px").getAttribute("aria-checked")).toBe("true");
    expect(option(host, "default").getAttribute("aria-checked")).toBe("false");
    expect(label(button(host, "font-size"))).toBe("13");
    expect(button(host, "font-size").getAttribute("aria-label")).toBe("Font Size: 13");
  });

  test("sets and resets the size", () => {
    const { editor, host } = setup([createFontSizeToolbarItem()]);
    select(editor, 8, 13);
    button(host, "font-size").click();
    option(host, "size-21px").click();
    select(editor, 9);
    expect(textStyle(editor)["fontSize"]).toBe("21px");

    select(editor, 14, 17);
    button(host, "font-size").click();
    option(host, "default").click();
    select(editor, 15);
    expect(textStyle(editor)["fontSize"]).toBeNull();
    expect(textStyle(editor)["color"]).toBe("hsl(0, 75%, 60%)");
  });

  test("accepts custom sizes and labels", () => {
    const { editor, host } = setup([
      createFontSizeToolbarItem({
        sizes: [{ value: "12pt", label: "12 pt" }],
        labels: { title: "Tamaño", default: "Predeterminado" }
      })
    ]);
    select(editor, 9);
    expect(label(button(host, "font-size"))).toBe("Predeterminado");
    expect(option(host, "size-12pt").textContent).toContain("12 pt");
  });

  test("shows a size that is not one of the options as it is written", () => {
    const { editor, host } = setup([createFontSizeToolbarItem({ sizes: ptFontSizes })]);
    select(editor, 15);
    // "13px" is not a pt option: nothing is checked, the trigger shows the value.
    expect(host.querySelector('[aria-checked="true"]')).toBeNull();
    expect(label(button(host, "font-size"))).toBe("13px");
    expect(button(host, "font-size").getAttribute("aria-label")).toBe("Font Size: 13px");

    select(editor, 14, 17);
    editor.execute("setFontSize", "13.5pt");
    select(editor, 15);
    expect(label(button(host, "font-size"))).toBe("13.5pt");

    select(editor, 14, 17);
    button(host, "font-size").click();
    option(host, "size-12pt").click();
    select(editor, 15);
    expect(option(host, "size-12pt").getAttribute("aria-checked")).toBe("true");
    expect(label(button(host, "font-size"))).toBe("12");

    select(editor, 9);
    expect(label(button(host, "font-size"))).toBe("Default");
  });

  test("ptFontSizes are point sizes from 8 to 24", () => {
    expect(ptFontSizes.map((size) => size.value)).toEqual([
      "8pt",
      "9pt",
      "10pt",
      "11pt",
      "12pt",
      "14pt",
      "16pt",
      "18pt",
      "24pt"
    ]);
    expect(ptFontSizes[4]?.label).toBe("12");
  });

  test("its options are disabled without the FontSize extension", () => {
    const { host } = setup([createFontSizeToolbarItem()], false);
    expect(option(host, "size-13px").disabled).toBe(true);
  });
});

describe("block format dropdown", () => {
  test("shows and checks the format at the selection", () => {
    const { editor, host } = setup([createBlockFormatToolbarItem()], false);
    select(editor, 2);
    expect(label(button(host, "block-format"))).toBe("Heading 2");
    expect(option(host, "heading-2").getAttribute("role")).toBe("menuitemradio");
    expect(option(host, "heading-2").getAttribute("aria-checked")).toBe("true");
    select(editor, 9);
    expect(label(button(host, "block-format"))).toBe("Paragraph");
  });

  test("changes the format, and choosing the current one keeps it", () => {
    const { editor, host } = setup([createBlockFormatToolbarItem()], false);
    select(editor, 2);
    button(host, "block-format").click();
    option(host, "heading-2").click();
    expect(editor.state.doc.firstChild?.type.name).toBe("heading");
    expect(editor.state.doc.firstChild?.attrs["level"]).toBe(2);

    button(host, "block-format").click();
    option(host, "heading-1").click();
    expect(editor.state.doc.firstChild?.attrs["level"]).toBe(1);

    button(host, "block-format").click();
    option(host, "paragraph").click();
    expect(editor.state.doc.firstChild?.type.name).toBe("paragraph");
  });
});
