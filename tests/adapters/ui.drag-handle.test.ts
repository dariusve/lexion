import { afterEach, describe, expect, test, vi } from "vitest";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  DragHandle,
  blockAtCoords,
  injectLexionDragHandleStyles,
  lexionDragHandleClassName,
  type DragHandleTarget
} from "@lexion-rte/ui";
import { LexionViewController } from "@lexion-rte/web";

const paragraphs = (...texts: string[]): JSONDocument => ({
  type: "doc",
  content: texts.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] }))
});

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

const mount = (doc: JSONDocument, extensions: LexionExtension[]) => {
  const editor = new LexionEditor({ doc, extensions });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view, controller };
};

/** jsdom has no layout: make the pointer hit the text position `pos`. */
const pointAt = (view: EditorView, pos: number): void => {
  const $pos = view.state.doc.resolve(pos);
  vi.spyOn(view, "posAtCoords").mockReturnValue({
    pos,
    inside: $pos.depth >= 1 ? $pos.before($pos.depth) : -1
  });
};

const hover = (view: EditorView, pos: number): void => {
  pointAt(view, pos);
  view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 10, clientY: 10 }));
};

const handleOf = (): HTMLElement =>
  document.querySelector<HTMLElement>(`.${lexionDragHandleClassName}`)!;

const fakeDataTransfer = () => {
  const data = new Map<string, string>();
  return {
    data,
    dropEffect: "move",
    effectAllowed: "all",
    files: [] as unknown as FileList,
    types: [] as string[],
    clearData: () => data.clear(),
    setData: (format: string, value: string) => data.set(format, value),
    getData: (format: string) => data.get(format) ?? "",
    setDragImage: vi.fn()
  };
};

const dragEvent = (name: string, dataTransfer: ReturnType<typeof fakeDataTransfer>): Event => {
  const event = new Event(name, { bubbles: true, cancelable: true });
  Object.assign(event, { dataTransfer, clientX: 0, clientY: 0 });
  return event;
};

const texts = (editor: LexionEditor): string[] => {
  const result: string[] = [];
  editor.doc.forEach((node) => result.push(node.textContent));
  return result;
};

describe("DragHandle", () => {
  test("appears next to the hovered top-level block and reports it", () => {
    const onNodeChange = vi.fn<(target: DragHandleTarget) => void>();
    const { view } = mount(
      {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "one" }] },
          {
            type: "blockquote",
            content: [{ type: "paragraph", content: [{ type: "text", text: "quoted" }] }]
          }
        ]
      },
      [StarterKit, DragHandle.configure({ onNodeChange })]
    );
    const handle = handleOf();
    expect(handle.hidden).toBe(true);
    expect(handle.draggable).toBe(true);
    expect(handle.getAttribute("aria-label")).toBe("Drag to move");

    hover(view, 2);
    expect(handle.hidden).toBe(false);
    expect(onNodeChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ pos: 0, node: view.state.doc.child(0) })
    );

    // Inside the quote: the handle belongs to the top-level blockquote.
    hover(view, 9);
    expect(onNodeChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ pos: 5, node: view.state.doc.child(1) })
    );
    const calls = onNodeChange.mock.calls.length;
    hover(view, 10);
    expect(onNodeChange).toHaveBeenCalledTimes(calls);

    view.dom.dispatchEvent(new MouseEvent("mouseleave", { relatedTarget: document.body }));
    expect(handle.hidden).toBe(true);
    expect(onNodeChange).toHaveBeenLastCalledWith(expect.objectContaining({ node: null }));
  });

  test("moving the pointer onto the handle keeps it; typing hides it", () => {
    const { view } = mount(paragraphs("one", "two"), [StarterKit, DragHandle]);
    hover(view, 2);
    const handle = handleOf();
    view.dom.dispatchEvent(new MouseEvent("mouseleave", { relatedTarget: handle }));
    expect(handle.hidden).toBe(false);

    view.dispatch(view.state.tr.insertText("x", 2));
    expect(handle.hidden).toBe(true);
  });

  test("dragging the handle moves the block", () => {
    const { editor, view } = mount(paragraphs("one", "two", "three"), [StarterKit, DragHandle]);
    hover(view, 2);
    const handle = handleOf();
    const dataTransfer = fakeDataTransfer();
    handle.dispatchEvent(dragEvent("dragstart", dataTransfer));

    expect(view.state.selection).toBeInstanceOf(NodeSelection);
    expect(view.state.selection.from).toBe(0);
    expect(dataTransfer.data.get("text/plain")).toBe("one");
    expect(dataTransfer.data.get("text/html")).toContain("one");
    expect(view.dragging?.move).toBe(true);

    // Drop at the end of the document (after "three").
    pointAt(view, view.state.doc.content.size);
    view.dom.dispatchEvent(dragEvent("drop", dataTransfer));
    expect(texts(editor).filter((text) => text.length > 0)).toEqual(["two", "three", "one"]);
    expect(view.dragging).toBeNull();

    handle.dispatchEvent(dragEvent("dragend", dataTransfer));
    expect(handle.hidden).toBe(true);
  });

  test("does nothing in read-only views", () => {
    const { view, controller } = mount(paragraphs("one"), [StarterKit, DragHandle]);
    controller.setReadOnly(true);
    hover(view, 2);
    const handle = handleOf();
    expect(handle.hidden).toBe(true);
    const event = dragEvent("dragstart", fakeDataTransfer());
    handle.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  test("uses a provided element and leaves it in place when destroyed", () => {
    const element = document.createElement("button");
    element.setAttribute("aria-label", "Move block");
    document.body.appendChild(element);
    const { controller } = mount(paragraphs("one"), [
      StarterKit,
      DragHandle.configure({ element })
    ]);
    expect(element.draggable).toBe(true);
    expect(element.getAttribute("aria-label")).toBe("Move block");
    expect(document.querySelector(`.${lexionDragHandleClassName}`)).toBeNull();
    controller.destroy();
    controllers.splice(0);
    expect(element.isConnected).toBe(true);
    expect(element.hidden).toBe(true);
  });

  test("the default handle is removed with the view", () => {
    const { controller } = mount(paragraphs("one"), [StarterKit, DragHandle]);
    expect(handleOf()).not.toBeNull();
    controller.destroy();
    controllers.splice(0);
    expect(document.querySelector(`.${lexionDragHandleClassName}`)).toBeNull();
  });

  test("blockAtCoords returns null when nothing is hit", () => {
    const { view } = mount(paragraphs("one"), [StarterKit]);
    vi.spyOn(view, "posAtCoords").mockReturnValue(null);
    expect(blockAtCoords(view, { left: 0, top: 0 })).toBeNull();
  });

  test("injectLexionDragHandleStyles injects once", () => {
    const first = injectLexionDragHandleStyles();
    expect(injectLexionDragHandleStyles()).toBe(first);
    expect(first.textContent).toContain(`.${lexionDragHandleClassName}`);
  });

  test("the default styles let the hidden attribute hide the handle", () => {
    const styles = injectLexionDragHandleStyles().textContent ?? "";
    // `display: flex` on the handle would otherwise override `[hidden]`.
    expect(styles).toMatch(
      new RegExp(`\\.${lexionDragHandleClassName}\\[hidden\\]\\s*\\{\\s*display: none;`)
    );
  });
});
