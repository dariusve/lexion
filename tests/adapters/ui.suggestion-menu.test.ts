import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { Mention, SlashCommands, StarterKit, type MentionItem } from "@lexion-rte/starter-kit";
import { createSuggestionMenu, lexionSuggestionMenuClassName } from "@lexion-rte/ui";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

const users: MentionItem[] = [
  { id: "1", label: "Ada" },
  { id: "2", label: "Alan" },
  { id: "3", label: "Grace" }
];

const emptyDoc: JSONDocument = { type: "doc", content: [{ type: "paragraph" }] };

const mountWithMentions = (emptyLabel?: string) => {
  const editor = new LexionEditor({
    doc: emptyDoc,
    extensions: [
      StarterKit,
      Mention.configure({
        items: ({ query }) =>
          users.filter((user) => user.label.toLowerCase().startsWith(query.toLowerCase())),
        render: createSuggestionMenu<MentionItem>({
          itemLabel: (user) => user.label,
          itemDescription: (user) => `#${user.id}`,
          ...(emptyLabel ? { emptyLabel } : {})
        })
      })
    ]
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
  for (let index = 0; index < 5; index += 1) {
    await Promise.resolve();
  }
};

const menu = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(`.${lexionSuggestionMenuClassName}`);
const options = (): string[] =>
  [...(menu()?.querySelectorAll<HTMLElement>("[role=option]") ?? [])].map(
    (option) =>
      `${option.getAttribute("aria-selected") === "true" ? ">" : " "}${option.firstChild?.textContent}`
  );

describe("createSuggestionMenu", () => {
  test("lists items as an accessible listbox under the trigger", async () => {
    const { view } = mountWithMentions();
    type(view, "@a");
    await flush();
    const list = menu();
    expect(list?.getAttribute("role")).toBe("listbox");
    expect(list?.getAttribute("aria-label")).toBe("Suggestions");
    expect(options()).toEqual([">Ada", " Alan"]);
    expect(list?.querySelector(`.${lexionSuggestionMenuClassName}__description`)?.textContent).toBe(
      "#1"
    );
    expect(list?.getAttribute("aria-activedescendant")).toBe(
      list?.querySelector("[role=option]")?.id
    );
    expect(list?.style.top).toMatch(/px$/);
    expect(document.getElementById("lexion-suggestion-menu-styles")).not.toBeNull();
  });

  test("arrow keys move the selection and wrap; Enter picks", async () => {
    const { editor, view } = mountWithMentions();
    type(view, "@a");
    await flush();
    press(view, "ArrowDown");
    expect(options()).toEqual([" Ada", ">Alan"]);
    press(view, "ArrowDown");
    expect(options()).toEqual([">Ada", " Alan"]);
    press(view, "ArrowUp");
    press(view, "Enter");
    expect(editor.doc.textContent).toBe("@Alan ");
    expect(menu()).toBeNull();
  });

  test("updates with the query and resets the selection", async () => {
    const { view } = mountWithMentions();
    type(view, "@");
    await flush();
    expect(options()).toHaveLength(3);
    press(view, "ArrowDown");
    type(view, "g");
    await flush();
    expect(options()).toEqual([">Grace"]);
  });

  test("a click picks and Escape closes", async () => {
    const { editor, view } = mountWithMentions();
    type(view, "@g");
    await flush();
    menu()?.querySelector<HTMLElement>("[role=option]")?.click();
    expect(editor.doc.textContent).toBe("@Grace ");

    type(view, "@a");
    await flush();
    expect(menu()).not.toBeNull();
    press(view, "Escape");
    expect(menu()).toBeNull();
  });

  test("hides without items, or shows the empty label", async () => {
    const hidden = mountWithMentions();
    type(hidden.view, "@zz");
    await flush();
    expect(menu()?.hidden).toBe(true);
    // Enter with no items is left to the editor.
    controllers.pop()?.destroy();
    document.body.innerHTML = "";

    const labelled = mountWithMentions("No people");
    type(labelled.view, "@zz");
    await flush();
    expect(menu()?.hidden).toBe(false);
    expect(menu()?.textContent).toBe("No people");
  });

  test("works for slash commands too", async () => {
    const editor = new LexionEditor({
      doc: emptyDoc,
      extensions: [
        StarterKit,
        SlashCommands.configure({
          render: createSuggestionMenu({ itemLabel: (item) => item.title, className: "slash" })
        })
      ]
    });
    const element = document.createElement("div");
    document.body.appendChild(element);
    const controller = new LexionViewController({ element, editor });
    controllers.push(controller);
    const view = controller.view;
    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    type(view, "/quo");
    await flush();
    expect(menu()?.classList.contains("slash")).toBe(true);
    press(view, "Tab");
    expect(editor.doc.firstChild?.type.name).toBe("blockquote");
  });
});
