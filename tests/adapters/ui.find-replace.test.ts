import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { FindReplace, getFindState, starterKitExtension } from "@lexion-rte/starter-kit";
import {
  createFindReplaceToolbarItem,
  createLexionToolbar,
  lexionFindReplaceStyles,
  lexionToolbarAppearance,
  lexionToolbarStyles,
  type FindReplaceToolbarItemOptions
} from "@lexion-rte/ui";
import { createLexionWebEditor } from "@lexion-rte/web";

const doc: JSONDocument = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "the cat and the Cat" }] },
    { type: "paragraph", content: [{ type: "text", text: "concatenate" }] }
  ]
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

const setup = (options: FindReplaceToolbarItemOptions = {}) => {
  const element = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(host, element);
  const editor = new LexionEditor({ doc, extensions: [starterKitExtension, FindReplace] });
  const webEditor = createLexionWebEditor({ element, editor });
  const toolbar = createLexionToolbar({
    element: host,
    editor: webEditor,
    items: [createFindReplaceToolbarItem(options)]
  });
  cleanups.push(() => {
    toolbar.destroy();
    webEditor.destroy();
    editor.destroy();
  });
  const trigger = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.itemIdAttribute}="findReplace"]`
  );
  if (!trigger) {
    throw new Error("Missing find button");
  }
  return { editor, webEditor, toolbar, trigger };
};

const dialog = (): HTMLElement => {
  const element = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!element) {
    throw new Error("No popover");
  }
  return element;
};
const input = (name: string): HTMLInputElement => {
  const element = dialog().querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!element) {
    throw new Error(`Missing input: ${name}`);
  }
  return element;
};
const buttonNamed = (label: string): HTMLButtonElement => {
  const element = [...dialog().querySelectorAll("button")].find(
    (candidate) => candidate.textContent === label
  );
  if (!element) {
    throw new Error(`Missing button: ${label}`);
  }
  return element;
};
const status = (): string => dialog().querySelector('[role="status"]')?.textContent ?? "";
const type = (element: HTMLInputElement, value: string): void => {
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
};
const press = (element: HTMLElement, key: string, shiftKey = false): void => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true }));
};
const texts = (editor: LexionEditor): string[] =>
  editor.doc.content.content.map((node) => node.textContent);

describe("createFindReplaceToolbarItem", () => {
  test("searches as you type and shows the match count", () => {
    const { editor, trigger } = setup();
    trigger.click();
    expect(document.activeElement).toBe(input("find"));
    expect(status()).toBe("");
    expect(buttonNamed("Next").disabled).toBe(true);

    type(input("find"), "cat");
    expect(getFindState(editor.state).matches).toHaveLength(3);
    expect(status()).toBe("1 of 3");
    expect(buttonNamed("Next").disabled).toBe(false);

    type(input("find"), "dog");
    expect(status()).toBe("No results");
    expect(buttonNamed("Replace all").disabled).toBe(true);
  });

  test("Enter and Shift+Enter step through the matches", () => {
    const { editor, trigger } = setup();
    trigger.click();
    type(input("find"), "the");
    press(input("find"), "Enter");
    expect(editor.state.selection.from).toBe(1);
    press(input("find"), "Enter");
    expect(status()).toBe("2 of 2");
    expect(editor.state.selection.from).toBe(13);
    press(input("find"), "Enter", true);
    expect(status()).toBe("1 of 2");
    buttonNamed("Previous").click();
    expect(status()).toBe("2 of 2");
  });

  test("match case and whole words", () => {
    const { editor, trigger } = setup();
    trigger.click();
    type(input("find"), "cat");
    input("caseSensitive").click();
    expect(getFindState(editor.state).matches).toHaveLength(2);
    input("wholeWord").click();
    expect(getFindState(editor.state).matches).toHaveLength(1);
    expect(status()).toBe("1 of 1");
  });

  test("replaces the current match or all of them", () => {
    const { editor, trigger } = setup();
    trigger.click();
    type(input("find"), "cat");
    input("wholeWord").click();
    type(input("replace"), "dog");
    press(input("replace"), "Enter");
    expect(texts(editor)).toEqual(["the dog and the Cat", "concatenate"]);
    expect(status()).toBe("1 of 1");

    type(input("find"), "the");
    type(input("replace"), "a");
    buttonNamed("Replace all").click();
    expect(texts(editor)).toEqual(["a dog and a Cat", "concatenate"]);
    expect(status()).toBe("No results");
  });

  test("starts from the selected text and clears the highlights on close", () => {
    const { editor, toolbar, trigger } = setup();
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.doc, 5, 8))
    );
    trigger.click();
    expect(input("find").value).toBe("cat");
    expect(getFindState(editor.state).query).toBe("cat");

    toolbar.closePopover();
    expect(getFindState(editor.state).query).toBe("");
  });

  test("Mod-f in the editor opens it", () => {
    const { webEditor, toolbar } = setup();
    const apple = /mac|iphone|ipad/i.test(navigator.platform);
    webEditor.editor.view?.dom.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "f",
        bubbles: true,
        cancelable: true,
        ...(apple ? { metaKey: true } : { ctrlKey: true })
      })
    );
    expect(toolbar.openPopoverId).toBe("findReplace");
  });

  test("find only: no replace field, usable while read-only", () => {
    const { toolbar } = setup({ replace: false, shortcut: null, labels: { find: "Search" } });
    toolbar.setReadOnly(true);
    // Read-only renders the buttons again.
    const trigger = document.querySelector<HTMLButtonElement>(
      `button[${lexionToolbarAppearance.itemIdAttribute}="findReplace"]`
    );
    expect(trigger?.disabled).toBe(false);
    trigger?.click();
    expect(dialog().querySelector('input[name="replace"]')).toBeNull();
    expect(dialog().querySelector("label")?.textContent).toBe("Search");
  });

  test("styles are part of the full stylesheet", () => {
    expect(lexionToolbarStyles).toContain(lexionFindReplaceStyles);
  });
});
