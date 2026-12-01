import { afterEach, describe, expect, test, vi } from "vitest";
import type { Node as DocNode } from "prosemirror-model";
import type { EditorView, ViewMutationRecord } from "prosemirror-view";

import { LexionEditor, Node } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  LexionFrameworkNodeView,
  LexionViewController,
  type LexionNodeViewOptions
} from "@lexion-rte/web";

/** Minimal renderer: writes a label into `dom` and keeps the content element. */
class PlainNodeView extends LexionFrameworkNodeView {
  public renders = 0;
  public unmounted = false;

  public mount(): void {
    this.rerender();
  }

  protected rerender(): void {
    this.renders += 1;
    this.dom.dataset["selected"] = String(this.selected);
    if (this.contentDOM && this.contentDOM.parentElement !== this.dom) {
      this.dom.appendChild(this.contentDOM);
    }
  }

  protected unmount(): void {
    this.unmounted = true;
  }
}

const created: PlainNodeView[] = [];

const nodeExtension = (options: LexionNodeViewOptions = {}) =>
  Node.create({
    name: "box",
    spec: () => ({ group: "block", content: "paragraph+", toDOM: () => ["section", 0] }),
    addNodeView:
      ({ editor }) =>
      (node, view, getPos, decorations, innerDecorations) => {
        const nodeView = new (
          PlainNodeView as unknown as new (...args: unknown[]) => PlainNodeView
        )(editor, node, view, getPos, decorations, innerDecorations, options);
        nodeView.mount();
        created.push(nodeView);
        return nodeView;
      }
  });

const mount = (options?: LexionNodeViewOptions) => {
  const editor = new LexionEditor({
    extensions: [StarterKit, nodeExtension(options)],
    doc: {
      type: "doc",
      content: [
        { type: "box", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] }
      ]
    }
  });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  return { editor, controller, view: controller.view, nodeView: created[created.length - 1]! };
};

afterEach(() => {
  created.length = 0;
  document.body.innerHTML = "";
});

const mutation = (type: string, target: globalThis.Node): ViewMutationRecord =>
  ({ type, target }) as unknown as ViewMutationRecord;

describe("LexionFrameworkNodeView", () => {
  test("creates block elements with a content element and the node type", () => {
    const { nodeView } = mount({ className: "extra" });
    expect(nodeView.dom.tagName).toBe("DIV");
    expect(nodeView.dom.className).toBe("lexion-node-view extra");
    expect(nodeView.dom.dataset["nodeViewType"]).toBe("box");
    expect(nodeView.contentDOM?.textContent).toBe("a");
  });

  test("ignores mutations outside the content, not inside it", () => {
    const { nodeView } = mount();
    const outside = document.createElement("span");
    nodeView.dom.appendChild(outside);
    expect(nodeView.ignoreMutation(mutation("childList", outside))).toBe(true);
    expect(
      nodeView.ignoreMutation(mutation("characterData", nodeView.contentDOM!.firstChild!))
    ).toBe(false);
    expect(nodeView.ignoreMutation(mutation("attributes", nodeView.contentDOM!))).toBe(true);
    expect(nodeView.ignoreMutation(mutation("selection", nodeView.dom))).toBe(false);
  });

  test("stops events on interactive elements outside the content only", () => {
    const { nodeView } = mount();
    const button = document.createElement("button");
    nodeView.dom.appendChild(button);
    const eventOn = (target: EventTarget): Event => {
      const event = new Event("mousedown");
      Object.defineProperty(event, "target", { value: target });
      return event;
    };
    expect(nodeView.stopEvent(eventOn(button))).toBe(true);
    expect(nodeView.stopEvent(eventOn(nodeView.dom))).toBe(false);
    expect(nodeView.stopEvent(eventOn(nodeView.contentDOM!))).toBe(false);
  });

  test("custom stopEvent and ignoreMutation receive the props", () => {
    const stopEvent = vi.fn(() => true);
    const ignoreMutation = vi.fn(() => false);
    const { nodeView } = mount({ stopEvent, ignoreMutation });
    expect(nodeView.stopEvent(new Event("keydown"))).toBe(true);
    expect(nodeView.ignoreMutation(mutation("childList", nodeView.dom))).toBe(false);
    expect((stopEvent.mock.calls[0] as unknown[])[1]).toMatchObject({ selected: false });
    expect(ignoreMutation).toHaveBeenCalled();
  });

  test("re-renders on node updates, keeps type changes out and unmounts on destroy", () => {
    const { editor, controller, nodeView } = mount();
    const before = nodeView.renders;
    editor.dispatchTransaction(editor.state.tr.insertText("b", 2));
    expect(nodeView.renders).toBeGreaterThan(before);
    const other = editor.schema.nodes["paragraph"]!.create() as DocNode;
    expect(nodeView.update(other, [], undefined as never)).toBe(false);
    controller.destroy();
    expect(nodeView.unmounted).toBe(true);
  });

  test("updateAttributes and deleteNode do nothing once the node is gone", () => {
    const { nodeView } = mount();
    const props = nodeView as unknown as {
      getPos: () => number | undefined;
      props: {
        updateAttributes: (attrs: Record<string, unknown>) => void;
        deleteNode: () => void;
      };
    };
    const view = (nodeView as unknown as { view: EditorView }).view;
    const dispatch = vi.spyOn(view, "dispatch");
    Object.defineProperty(nodeView, "getPos", { value: () => undefined });
    props.props.updateAttributes({ x: 1 });
    props.props.deleteNode();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
