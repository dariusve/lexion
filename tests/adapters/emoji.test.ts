import { afterEach, describe, expect, test, vi } from "vitest";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import {
  Emoji,
  StarterKit,
  searchEmojis,
  type EmojiItem,
  type EmojiOptions
} from "@lexion-rte/starter-kit";
import { emojis } from "@lexion-rte/starter-kit/emoji";
import { createEmojiMenu, lexionSuggestionMenuClassName } from "@lexion-rte/ui";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.editor.destroy();
    controller.destroy();
  }
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

const emptyDoc: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };

const mount = (options: Partial<EmojiOptions> = {}) => {
  const editor = new LexionEditor({
    doc: emptyDoc,
    extensions: [StarterKit, Emoji.configure({ emojis, render: createEmojiMenu(), ...options })]
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  const view = controller.view;
  view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
  return { editor, view };
};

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

const flush = async (): Promise<void> => {
  for (let index = 0; index < 10; index += 1) {
    await Promise.resolve();
  }
};

const menu = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(`.${lexionSuggestionMenuClassName}`);
const labels = (): string[] =>
  [...(menu()?.querySelectorAll<HTMLElement>("[role=option]") ?? [])].map(
    (option) => option.firstChild?.textContent ?? ""
  );

describe("emoji data", () => {
  test("every entry has an emoji, a name and unique shortcodes", () => {
    expect(emojis.length).toBeGreaterThan(300);
    const seen = new Set<string>();
    for (const item of emojis) {
      expect(item.emoji).not.toBe("");
      expect(item.name).not.toBe("");
      for (const code of item.shortcodes) {
        expect(code).toMatch(/^[a-z0-9_+-]+$/);
        expect(seen.has(code), code).toBe(false);
        seen.add(code);
      }
    }
  });
});

describe("searchEmojis", () => {
  test("shortcode prefixes first, then contained names, then search words", () => {
    const list: EmojiItem[] = [
      { emoji: "A", name: "big smile", shortcodes: ["grin"], tags: [] },
      { emoji: "B", name: "smile", shortcodes: ["smile"] },
      { emoji: "C", name: "cat", shortcodes: ["cat"], tags: ["smiling"] }
    ];
    expect(searchEmojis(list, "smi").map((item) => item.emoji)).toEqual(["B", "A", "C"]);
    expect(searchEmojis(list, "SMI", 1).map((item) => item.emoji)).toEqual(["B"]);
    expect(searchEmojis(list, "zzz")).toEqual([]);
    expect(searchEmojis(emojis, "+1")[0]?.emoji).toBe("👍");
  });
});

describe("Emoji", () => {
  test("typing :query shows matches; picking inserts the character", async () => {
    const { editor, view } = mount();
    type(view, "Hi :thu");
    await flush();
    expect(labels()[0]).toBe("👍  :+1:");
    press(view, "Enter");
    expect(editor.doc.textContent).toBe("Hi 👍");
    expect(editor.getHTML()).toBe("<p>Hi 👍</p>");
    expect(menu()?.hidden ?? true).toBe(true);
  });

  test("needs minQueryLength characters after the trigger", async () => {
    const { view } = mount();
    type(view, ":s");
    await flush();
    expect(menu()).toBeNull();
    type(view, "m");
    await flush();
    expect(labels().length).toBeGreaterThan(0);
  });

  test("a time or a word followed by a colon does not trigger", async () => {
    const { view } = mount();
    type(view, "at 10:30 and Note:sm");
    await flush();
    expect(menu()?.hidden ?? true).toBe(true);
  });

  test("a typed :shortcode: becomes the emoji", () => {
    const { editor, view } = mount();
    type(view, "Done :white_check_mark: and :not_a_code: ok");
    expect(editor.doc.textContent).toBe("Done ✅ and :not_a_code: ok");
  });

  test("a loader is called once, on first use; shortcodes convert once loaded", async () => {
    const loader = vi.fn(async () => emojis);
    const { editor, view } = mount({ emojis: loader });
    expect(loader).not.toHaveBeenCalled();
    expect(editor.storage.emoji.emojis).toBeNull();

    type(view, ":tada");
    await flush();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(labels()[0]).toBe("🎉  :tada:");
    type(view, ": ");
    expect(editor.doc.textContent).toBe("🎉 ");

    type(view, ":fire:");
    expect(editor.doc.textContent).toBe("🎉 🔥");
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test("shortcodes: false keeps typed shortcodes as text", () => {
    const { editor, view } = mount({ shortcodes: false });
    type(view, ":fire:");
    expect(editor.doc.textContent).toBe(":fire:");
  });
});
