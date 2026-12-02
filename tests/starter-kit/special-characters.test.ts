import { describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  SpecialCharacters,
  isInsertableCharacter,
  searchSpecialCharacters,
  specialCharacterCategories
} from "@lexion-rte/starter-kit/special-characters";
import { fromHTML, toHTML } from "@lexion-rte/tools";

const editorWith = (html: string, extension = SpecialCharacters): LexionEditor => {
  const editor = new LexionEditor({
    extensions: [StarterKit.configure({ trailingNode: false }), extension]
  });
  fromHTML(editor, html);
  editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.atEnd(editor.state.doc)));
  return editor;
};

describe("special character data", () => {
  test("every category has unique, insertable characters with titles", () => {
    const ids = specialCharacterCategories.map((category) => category.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const category of specialCharacterCategories) {
      expect(category.characters.length).toBeGreaterThan(0);
      const characters = category.characters.map((item) => item.character);
      expect(new Set(characters).size, category.id).toBe(characters.length);
      for (const item of category.characters) {
        expect(isInsertableCharacter(item.character), item.title).toBe(true);
        expect(item.title.length).toBeGreaterThan(2);
      }
    }
  });

  test("includes the units reports need", () => {
    const medical = specialCharacterCategories.find((category) => category.id === "medical");
    const characters = medical?.characters.map((item) => item.character) ?? [];
    for (const character of ["°", "±", "×", "µ", "²", "³", "≤", "≥"]) {
      expect(characters).toContain(character);
    }
  });
});

describe("searchSpecialCharacters", () => {
  test("matches every word of the title, ignoring case and accents", () => {
    const found = searchSpecialCharacters(specialCharacterCategories, "RIGHTWARDS arrow");
    expect(found.map((item) => item.character)).toEqual(expect.arrayContaining(["→", "⇒"]));
    expect(found.map((item) => item.character)).not.toContain("←");
    expect(
      searchSpecialCharacters(specialCharacterCategories, "dégree").map((i) => i.character)
    ).toContain("°");
  });

  test("finds a character itself, without repeats across categories", () => {
    const found = searchSpecialCharacters(specialCharacterCategories, "±");
    expect(found).toEqual([{ character: "±", title: "Plus-minus sign" }]);
    const degrees = searchSpecialCharacters(specialCharacterCategories, "degree sign");
    expect(degrees.filter((item) => item.character === "°")).toHaveLength(1);
  });

  test("an empty query finds nothing", () => {
    expect(searchSpecialCharacters(specialCharacterCategories, "  ")).toEqual([]);
  });
});

describe("isInsertableCharacter", () => {
  test("refuses empty, long and control text", () => {
    expect(isInsertableCharacter("")).toBe(false);
    expect(isInsertableCharacter("abcdefghi")).toBe(false);
    expect(isInsertableCharacter("a\nb")).toBe(false);
    expect(isInsertableCharacter(String.fromCharCode(0x202e))).toBe(false);
    expect(isInsertableCharacter(42)).toBe(false);
    expect(isInsertableCharacter("👍🏽")).toBe(true);
  });
});

describe("SpecialCharacters", () => {
  test("storage has the configured categories and a search", () => {
    const editor = editorWith(
      "<p>x</p>",
      SpecialCharacters.configure({
        categories: ["arrows", "nope", "currency"],
        extraCategories: [
          {
            id: "lab",
            label: "Lab",
            characters: [
              { character: "mmol/L", title: "Millimoles per litre" },
              { character: "bad\u0007", title: "Bell" }
            ]
          }
        ]
      })
    );
    const storage = editor.storage.specialCharacters;
    expect(storage.categories.map((category) => category.id)).toEqual([
      "arrows",
      "currency",
      "lab"
    ]);
    expect(storage.categories[2]?.characters).toEqual([
      { character: "mmol/L", title: "Millimoles per litre" }
    ]);
    expect(storage.search("millimoles").map((item) => item.character)).toEqual(["mmol/L"]);
    expect(storage.search("degree")).toEqual([]);
  });

  test("insertSpecialCharacter inserts at the selection with its marks", () => {
    const editor = editorWith("<p><strong>5 mm</strong></p>");
    expect(editor.execute("insertSpecialCharacter", "²")).toBe(true);
    expect(toHTML(editor)).toBe("<p><strong>5 mm²</strong></p>");
  });

  test("replaces a selected range", () => {
    const editor = editorWith("<p>+/-</p>");
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 4))
    );
    expect(editor.execute("insertSpecialCharacter", "±")).toBe(true);
    expect(toHTML(editor)).toBe("<p>±</p>");
  });

  test("refuses unsafe text", () => {
    const editor = editorWith("<p>x</p>");
    expect(editor.execute("insertSpecialCharacter", "a\u0000")).toBe(false);
    expect(toHTML(editor)).toBe("<p>x</p>");
  });
});
