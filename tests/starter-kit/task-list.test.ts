import { afterEach, describe, expect, test } from "vitest";
import { DOMParser as SchemaDOMParser, DOMSerializer } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { StarterKit, TaskItem, TaskList } from "@lexion-rte/starter-kit";
import { LexionViewController, lexionWebEditorStyles } from "@lexion-rte/web";

const tasks = (...items: Array<[string, boolean]>): JSONDocument => ({
  type: "doc",
  content: [
    {
      type: "task_list",
      content: items.map(([text, checked]) => ({
        type: "task_item",
        attrs: { checked },
        content: [{ type: "paragraph", content: [{ type: "text", text }] }]
      }))
    }
  ]
});

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const mount = (
  doc: JSONDocument,
  options: { readOnly?: boolean; extensions?: LexionExtension[] } = {}
) => {
  const editor = new LexionEditor({
    doc,
    extensions: options.extensions ?? [StarterKit, TaskList, TaskItem]
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({
    element,
    editor,
    readOnly: options.readOnly ?? false
  });
  controllers.push(controller);
  return { editor, view: controller.view, controller };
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

const press = (view: EditorView, key: string, init: KeyboardEventInit = {}): void => {
  view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })
  );
};

const checkboxes = (view: EditorView): HTMLInputElement[] => [
  ...view.dom.querySelectorAll<HTMLInputElement>('li[data-type="taskItem"] input[type=checkbox]')
];

const click = (checkbox: HTMLInputElement): void => {
  checkbox.checked = !checkbox.checked;
  checkbox.dispatchEvent(new Event("change", { bubbles: true }));
};

const checkedStates = (editor: LexionEditor): boolean[] => {
  const states: boolean[] = [];
  editor.doc.descendants((node) => {
    if (node.type.name === "task_item") {
      states.push(Boolean(node.attrs["checked"]));
    }
  });
  return states;
};

describe("TaskList / TaskItem schema", () => {
  test("renders static HTML and parses it back", () => {
    const editor = new LexionEditor({
      doc: tasks(["Buy milk", true], ["Call Ada", false]),
      extensions: [StarterKit, TaskList, TaskItem]
    });
    const container = document.createElement("div");
    container.appendChild(
      DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.doc.content)
    );
    const ul = container.querySelector('ul[data-type="taskList"]');
    const items = container.querySelectorAll('li[data-type="taskItem"]');
    expect(ul?.className).toBe("task-list");
    expect([...items].map((item) => item.getAttribute("data-checked"))).toEqual(["true", "false"]);
    expect(items[0]?.querySelector("input")?.hasAttribute("checked")).toBe(true);
    expect(items[0]?.querySelector("input")?.getAttribute("aria-label")).toBe("Task: Buy milk");

    const parsed = SchemaDOMParser.fromSchema(editor.schema).parse(container);
    expect(parsed.toJSON()).toEqual(editor.getJSON());
    editor.destroy();
  });

  test("a plain bullet list is not parsed as a task list", () => {
    const editor = new LexionEditor({ extensions: [StarterKit, TaskList, TaskItem] });
    const container = document.createElement("div");
    container.innerHTML = "<ul><li><p>x</p></li></ul>";
    expect(SchemaDOMParser.fromSchema(editor.schema).parse(container).firstChild?.type.name).toBe(
      "bullet_list"
    );
    editor.destroy();
  });
});

describe("TaskItem node view", () => {
  test("checkboxes are labelled with their task and follow edits", () => {
    const { view } = mount({
      type: "doc",
      content: [
        {
          type: "task_list",
          content: [
            {
              type: "task_item",
              attrs: { checked: false },
              content: [{ type: "paragraph", content: [{ type: "text", text: "Buy milk" }] }]
            },
            { type: "task_item", attrs: { checked: true }, content: [{ type: "paragraph" }] }
          ]
        }
      ]
    });
    expect(checkboxes(view).map((box) => box.getAttribute("aria-label"))).toEqual([
      "Task: Buy milk",
      "Task"
    ]);
    const end = view.state.doc.resolve(1 + 1 + 1 + "Buy milk".length);
    view.dispatch(view.state.tr.insertText(" now", end.pos));
    expect(checkboxes(view)[0]?.getAttribute("aria-label")).toBe("Task: Buy milk now");

    const custom = mount(tasks(["x", false]), {
      extensions: [
        StarterKit,
        TaskList,
        TaskItem.configure({ checkboxLabel: (node) => `Erledigt: ${node.textContent}` })
      ]
    });
    expect(checkboxes(custom.view)[0]?.getAttribute("aria-label")).toBe("Erledigt: x");
  });

  test("clicking a checkbox toggles the item", () => {
    const { editor, view } = mount(tasks(["a", false], ["b", true]));
    const boxes = checkboxes(view);
    expect(boxes.map((box) => box.checked)).toEqual([false, true]);
    click(boxes[0]!);
    expect(checkedStates(editor)).toEqual([true, true]);
    expect(view.dom.querySelector('li[data-type="taskItem"]')?.getAttribute("data-checked")).toBe(
      "true"
    );
  });

  test("read-only views ignore clicks unless onReadOnlyChecked accepts them", () => {
    const blocked = mount(tasks(["a", false]), { readOnly: true });
    const box = checkboxes(blocked.view)[0]!;
    click(box);
    expect(checkedStates(blocked.editor)).toEqual([false]);
    expect(box.checked).toBe(false);

    const allowed = mount(tasks(["a", false]), {
      readOnly: true,
      extensions: [StarterKit, TaskList, TaskItem.configure({ onReadOnlyChecked: () => true })]
    });
    click(checkboxes(allowed.view)[0]!);
    expect(checkedStates(allowed.editor)).toEqual([true]);
  });

  test("follows document changes and leaves checkbox events to itself", () => {
    const { editor, view } = mount(tasks(["a", false]));
    editor.commands.focus(3);
    editor.commands.toggleTaskChecked();
    expect(checkboxes(view)[0]?.checked).toBe(true);
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    checkboxes(view)[0]!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});

describe("TaskList editing", () => {
  test.each([
    ["[ ] ", false],
    ["[] ", false],
    ["[x] ", true],
    ["[X] ", true]
  ])("typing %j at a line start creates a task", (typed, checked) => {
    const { editor, view } = mount({ type: "doc", content: [{ type: "paragraph" }] });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    type(view, typed);
    type(view, "todo");
    expect(editor.doc.firstChild?.type.name).toBe("task_list");
    expect(checkedStates(editor)).toEqual([checked]);
    expect(editor.doc.firstChild?.textContent).toBe("todo");
  });

  test("Enter adds an unchecked task, Tab nests, Shift-Tab outdents", () => {
    const { editor, view } = mount(tasks(["done", true]));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 7)));
    press(view, "Enter");
    type(view, "next");
    expect(checkedStates(editor)).toEqual([true, false]);

    press(view, "Tab");
    const outer = editor.doc.firstChild!;
    expect(outer.childCount).toBe(1);
    expect(outer.firstChild?.lastChild?.type.name).toBe("task_list");

    press(view, "Tab", { shiftKey: true });
    expect(editor.doc.firstChild?.childCount).toBe(2);
  });

  test("toggleTaskList wraps and unwraps; toggleTaskChecked flips the item", () => {
    const editor = new LexionEditor({
      doc: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }]
      },
      extensions: [StarterKit, TaskList, TaskItem]
    });
    editor.dispatchTransaction(editor.state.tr.setSelection(TextSelection.create(editor.doc, 1)));
    expect(editor.commands.toggleTaskList()).toBe(true);
    expect(editor.isActive("task_list")).toBe(true);
    expect(editor.commands.toggleTaskChecked()).toBe(true);
    expect(checkedStates(editor)).toEqual([true]);
    expect(editor.commands.toggleTaskList()).toBe(true);
    expect(editor.doc.firstChild?.type.name).toBe("paragraph");
    expect(editor.can().toggleTaskChecked()).toBe(false);
    editor.destroy();
  });

  test("nested: false keeps items flat", () => {
    const { editor, view } = mount(tasks(["a", false]), {
      extensions: [StarterKit, TaskList, TaskItem.configure({ nested: false })]
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
    press(view, "Enter");
    press(view, "Tab");
    expect(editor.doc.firstChild?.childCount).toBe(2);
    expect(lexionWebEditorStyles).toContain('li[data-type="taskItem"]');
  });
});
