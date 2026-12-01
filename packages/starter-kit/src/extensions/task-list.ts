import { InputRule } from "prosemirror-inputrules";
import type { Node as DocNode, NodeType } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { findWrapping } from "prosemirror-transform";
import type { EditorView, NodeView } from "prosemirror-view";
import { Node } from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { isBlockActive } from "../helpers.js";

/** The task list and item node names; `TaskList` refers to items by `itemTypeName`. */
export interface TaskListOptions extends HTMLAttributesOptions {
  /** Name of the item node type. Default `"task_item"`. */
  readonly itemTypeName: string;
}

export interface TaskItemOptions extends HTMLAttributesOptions {
  /** Allow nested task lists inside items. Default `true`. */
  readonly nested: boolean;
  /**
   * Whether checkboxes can be toggled while the view is read-only. Return `true` to accept
   * the change. Default: not toggleable.
   */
  readonly onReadOnlyChecked: ((node: DocNode, checked: boolean) => boolean) | null;
  /**
   * Accessible name of an item's checkbox (`aria-label`); the checked state is announced
   * separately. Default: `Task: <first line of the item>`, or `Task` when it is empty.
   */
  readonly checkboxLabel: (node: DocNode) => string;
}

/** Default `TaskItemOptions.checkboxLabel`. */
export const taskCheckboxLabel = (node: DocNode): string => {
  const text = (node.firstChild?.textContent ?? "").trim();
  return text ? `Task: ${text}` : "Task";
};

/**
 * Checklist (`<ul data-type="taskList">`). Typing `[ ] ` or `[x] ` at the start of a line
 * creates one. Use with `TaskItem`.
 */
export const TaskList = Node.create<TaskListOptions>({
  name: "task_list",
  addOptions: () => ({ itemTypeName: "task_item", HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "block",
        content: `${options.itemTypeName}+`,
        parseDOM: [{ tag: 'ul[data-type="taskList"]', priority: 60 }],
        toDOM: () => ["ul", { "data-type": "taskList", class: "task-list" }, 0]
      },
      options.HTMLAttributes
    ),
  addCommands: ({ name }) => ({
    toggleTaskList: (context) => {
      const list = getNodeType(name, context.schema);
      if (isBlockActive(context.state, list)) {
        const item = context.schema.nodes[list.contentMatch.defaultType?.name ?? ""];
        return item ? liftListItem(item)(context.state, context.dispatch) : false;
      }
      return wrapInList(list)(context.state, context.dispatch);
    }
  }),
  addKeyboardShortcuts: ({ name, schema }) => ({
    "Shift-Mod-9": wrapInList(getNodeType(name, schema))
  }),
  addInputRules: ({ name, schema, options }) => {
    const list = getNodeType(name, schema);
    const item = getNodeType(options.itemTypeName, schema);
    return [
      new InputRule(/^\s*\[([ xX]?)\]\s$/, (state, match, start, end) => {
        const tr = state.tr.delete(start, end);
        const $start = tr.doc.resolve(start);
        const range = $start.blockRange();
        const wrapping = range && findWrapping(range, list);
        if (!range || !wrapping) {
          return null;
        }
        const checked = (match[1] ?? "").toLowerCase() === "x";
        const wrappers = wrapping.map((wrapper) =>
          wrapper.type === item ? { type: item, attrs: { checked } } : wrapper
        );
        return tr.wrap(range, wrappers);
      })
    ];
  }
});

/** A task with a checkbox, rendered by a plain-DOM node view that works in every adapter. */
class TaskItemView implements NodeView {
  public readonly dom: HTMLElement;
  public readonly contentDOM: HTMLElement;
  private readonly checkbox: HTMLInputElement;
  private node: DocNode;

  public constructor(
    node: DocNode,
    private readonly view: EditorView,
    private readonly getPos: () => number | undefined,
    private readonly options: TaskItemOptions
  ) {
    this.node = node;
    const document = view.dom.ownerDocument;
    this.dom = document.createElement("li");
    this.dom.dataset["type"] = "taskItem";
    for (const [name, value] of Object.entries(options.HTMLAttributes)) {
      this.dom.setAttribute(name, value);
    }

    const label = document.createElement("label");
    label.contentEditable = "false";
    this.checkbox = document.createElement("input");
    this.checkbox.type = "checkbox";
    this.checkbox.addEventListener("mousedown", (event) => {
      // Keep the editor selection where it is.
      event.preventDefault();
    });
    this.checkbox.addEventListener("change", () => {
      this.toggle(this.checkbox.checked);
    });
    label.appendChild(this.checkbox);
    this.dom.appendChild(label);

    this.contentDOM = document.createElement("div");
    this.dom.appendChild(this.contentDOM);
    this.sync();
  }

  private toggle(checked: boolean): void {
    const pos = this.getPos();
    const allowed =
      this.view.editable || (this.options.onReadOnlyChecked?.(this.node, checked) ?? false);
    if (pos === undefined || !allowed) {
      this.checkbox.checked = Boolean(this.node.attrs["checked"]);
      return;
    }
    this.view.dispatch(
      this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, checked })
    );
  }

  private sync(): void {
    const checked = Boolean(this.node.attrs["checked"]);
    this.checkbox.checked = checked;
    const label = this.options.checkboxLabel(this.node);
    if (this.checkbox.getAttribute("aria-label") !== label) {
      this.checkbox.setAttribute("aria-label", label);
    }
    this.dom.dataset["checked"] = String(checked);
  }

  public update(node: DocNode): boolean {
    if (node.type !== this.node.type) {
      return false;
    }
    this.node = node;
    this.sync();
    return true;
  }

  public stopEvent(event: Event): boolean {
    return event.target === this.checkbox;
  }

  public ignoreMutation(mutation: {
    readonly target: globalThis.Node;
    readonly type: string;
  }): boolean {
    // Checkbox and attribute changes are ours; content changes are ProseMirror's.
    return mutation.type !== "selection" && !this.contentDOM.contains(mutation.target);
  }
}

const itemType = (name: string, schema: Parameters<typeof getNodeType>[1]): NodeType =>
  getNodeType(name, schema);

/** Task list item (`checked`). Enter splits, Tab / Shift-Tab indent and outdent. */
export const TaskItem = Node.create<TaskItemOptions>({
  name: "task_item",
  addOptions: () => ({
    nested: true,
    onReadOnlyChecked: null,
    checkboxLabel: taskCheckboxLabel,
    HTMLAttributes: {}
  }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        content: options.nested ? "paragraph block*" : "paragraph+",
        defining: true,
        attrs: { checked: { default: false } },
        parseDOM: [
          {
            tag: 'li[data-type="taskItem"]',
            priority: 60,
            getAttrs: (element) => ({ checked: element.getAttribute("data-checked") === "true" })
          }
        ],
        toDOM: (node) => [
          "li",
          { "data-type": "taskItem", "data-checked": String(Boolean(node.attrs["checked"])) },
          [
            "label",
            { contenteditable: "false" },
            [
              "input",
              {
                type: "checkbox",
                ...(node.attrs["checked"] ? { checked: "checked" } : {}),
                disabled: "disabled",
                "aria-label": options.checkboxLabel(node)
              }
            ]
          ],
          ["div", 0]
        ]
      },
      options.HTMLAttributes
    ),
  addCommands: ({ name }) => ({
    toggleTaskChecked: (context) => {
      const item = itemType(name, context.schema);
      const { $from } = context.state.selection;
      for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth);
        if (node.type === item) {
          context.dispatch?.(
            context.state.tr.setNodeMarkup($from.before(depth), undefined, {
              ...node.attrs,
              checked: !node.attrs["checked"]
            })
          );
          return true;
        }
      }
      return false;
    }
  }),
  addKeyboardShortcuts: ({ name, schema, options }) => {
    const item = itemType(name, schema);
    return {
      Enter: splitListItem(item, { checked: false }),
      ...(options.nested ? { Tab: sinkListItem(item) } : {}),
      "Shift-Tab": liftListItem(item)
    };
  },
  addNodeView:
    ({ options }) =>
    (node, view, getPos) =>
      new TaskItemView(node, view, getPos, options)
});

// Typed `editor.execute()` / `editor.commands` for the task list commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    toggleTaskList: [];
    toggleTaskChecked: [];
  }
}
