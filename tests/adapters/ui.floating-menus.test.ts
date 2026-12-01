import { afterEach, describe, expect, test } from "vitest";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { BubbleMenu, FloatingMenu, createLexionToolbar } from "@lexion-rte/ui";
import { LexionViewController } from "@lexion-rte/web";

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const textDoc = (text: string): JSONDocument => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }]
});

const mount = (doc: JSONDocument, extensions: LexionExtension[] = [], readOnly = false) => {
  const editor = new LexionEditor({ doc, extensions: [StarterKit, ...extensions] });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor, readOnly });
  controllers.push(controller);
  return { editor, view: controller.view, controller };
};

const select = (view: EditorView, from: number, to = from): void => {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
};

const focus = (view: EditorView): void => {
  view.dom.focus();
  view.dom.dispatchEvent(new FocusEvent("focus"));
};

const blur = (view: EditorView, relatedTarget: EventTarget | null = null): void => {
  view.dom.dispatchEvent(new FocusEvent("blur", { relatedTarget }));
};

const menuElement = (): HTMLElement => {
  const element = document.createElement("div");
  element.className = "menu";
  element.innerHTML = '<button type="button">B</button><span class="label">Format</span>';
  return element;
};

describe("BubbleMenu", () => {
  test("shows over a focused text selection and hides when it collapses", () => {
    const element = menuElement();
    const { view } = mount(textDoc("hello world"), [BubbleMenu.configure({ element })]);
    expect(element.isConnected).toBe(true);
    expect(element.dataset["lexionMenu"]).toBe("bubbleMenu");
    expect(element.hidden).toBe(true);

    focus(view);
    expect(view.hasFocus()).toBe(true);
    select(view, 1, 6);
    expect(element.hidden).toBe(false);
    expect(element.style.position).toBe("fixed");
    expect(element.style.top).toMatch(/px$/);
    expect(element.style.left).toMatch(/px$/);

    select(view, 3);
    expect(element.hidden).toBe(true);
  });

  test("stays open when focus moves into it, hides on other blurs", () => {
    const element = menuElement();
    const { view } = mount(textDoc("hello"), [BubbleMenu.configure({ element })]);
    focus(view);
    select(view, 1, 6);

    blur(view, element.querySelector("button"));
    expect(element.hidden).toBe(false);

    // A press on a non-focusable part of the menu keeps it open too.
    element.querySelector(".label")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    blur(view);
    expect(element.hidden).toBe(false);

    blur(view);
    expect(element.hidden).toBe(true);
  });

  test("does not show without focus, in read-only views or for node selections", () => {
    const element = menuElement();
    const unfocused = mount(textDoc("hello"), [BubbleMenu.configure({ element })]);
    select(unfocused.view, 1, 6);
    expect(element.hidden).toBe(true);

    const readOnlyElement = menuElement();
    const readOnly = mount(
      textDoc("hello"),
      [BubbleMenu.configure({ element: readOnlyElement })],
      true
    );
    focus(readOnly.view);
    select(readOnly.view, 1, 6);
    expect(readOnlyElement.hidden).toBe(true);
  });

  test("custom shouldShow", () => {
    const element = menuElement();
    const { view } = mount(textDoc("hello"), [
      BubbleMenu.configure({ element, shouldShow: ({ state }) => state.selection.from === 2 })
    ]);
    select(view, 2);
    expect(element.hidden).toBe(false);
    select(view, 3);
    expect(element.hidden).toBe(true);
  });

  test("can be added and removed at runtime, and named for several menus", () => {
    const element = menuElement();
    const linkMenu = menuElement();
    const { editor, view } = mount(textDoc("hello"));
    editor.use(BubbleMenu.configure({ element }));
    editor.use(BubbleMenu.extend({ name: "linkMenu" }).configure({ element: linkMenu }));
    expect(linkMenu.dataset["lexionMenu"]).toBe("linkMenu");

    focus(view);
    select(view, 1, 6);
    expect(element.hidden).toBe(false);
    expect(linkMenu.hidden).toBe(false);

    editor.removeExtension("bubbleMenu");
    // The element was attached by the menu, so it is removed again.
    expect(element.isConnected).toBe(false);
    expect(linkMenu.isConnected).toBe(true);
  });

  test("keeps an element the app placed itself, and hosts a toolbar", () => {
    const host = document.createElement("section");
    document.body.appendChild(host);
    const { editor, view } = mount(textDoc("hello"));
    const menu = document.createElement("div");
    host.appendChild(menu);
    const toolbar = createLexionToolbar({ element: menu, editor, items: [] });
    editor.use(BubbleMenu.configure({ element: menu }));
    focus(view);
    select(view, 1, 6);
    expect(menu.hidden).toBe(false);
    expect(menu.contains(toolbar.element)).toBe(true);
    editor.removeExtension("bubbleMenu");
    expect(menu.parentElement).toBe(host);
    expect(menu.hidden).toBe(true);
  });
});

describe("FloatingMenu", () => {
  const docWith = (...content: JSONDocument[]): JSONDocument => ({ type: "doc", content });

  test("shows in a focused empty top-level paragraph", () => {
    const element = menuElement();
    const { view } = mount(
      docWith({ type: "paragraph", content: [{ type: "text", text: "a" }] }, { type: "paragraph" }),
      [FloatingMenu.configure({ element })]
    );
    focus(view);
    select(view, 4);
    expect(element.hidden).toBe(false);
    select(view, 1);
    expect(element.hidden).toBe(true);
  });

  test("not in code blocks or nested blocks", () => {
    const element = menuElement();
    const code = mount(docWith({ type: "code_block" }), [FloatingMenu.configure({ element })]);
    focus(code.view);
    select(code.view, 1);
    expect(element.hidden).toBe(true);

    const listElement = menuElement();
    const list = mount(
      docWith({
        type: "bullet_list",
        content: [{ type: "list_item", content: [{ type: "paragraph" }] }]
      }),
      [FloatingMenu.configure({ element: listElement })]
    );
    focus(list.view);
    select(list.view, 3);
    expect(listElement.hidden).toBe(true);
  });
});
