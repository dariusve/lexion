import { createApp, defineComponent, h, inject, nextTick, type PropType } from "vue";
import { afterEach, describe, expect, test } from "vitest";
import { NodeSelection } from "prosemirror-state";

import { LexionEditor, Node, type JSONDocument } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  LexionEditorView,
  NodeViewContent,
  NodeViewWrapper,
  VueNodeViewRenderer,
  type VueNodeViewProps
} from "@lexion-rte/vue";

const nodeViewProps = {
  node: { type: Object as PropType<VueNodeViewProps["node"]>, required: true },
  selected: { type: Boolean, required: true },
  updateAttributes: {
    type: Function as PropType<VueNodeViewProps["updateAttributes"]>,
    required: true
  },
  deleteNode: { type: Function as PropType<VueNodeViewProps["deleteNode"]>, required: true }
} as const;

const CounterView = defineComponent({
  props: nodeViewProps,
  setup(props) {
    const theme = inject("theme", "default-theme");
    return () => {
      const count = props.node.attrs["count"] as number;
      return h(
        NodeViewWrapper,
        { class: "counter", "data-selected": String(props.selected), "data-theme": theme },
        () => [
          h(
            "button",
            { type: "button", onClick: () => props.updateAttributes({ count: count + 1 }) },
            String(count)
          ),
          h("button", { type: "button", class: "remove", onClick: () => props.deleteNode() }, "x")
        ]
      );
    };
  }
});

const Counter = Node.create({
  name: "counter",
  spec: () => ({
    group: "block",
    atom: true,
    attrs: { count: { default: 0 } },
    toDOM: () => ["div", { "data-counter": "" }]
  }),
  addNodeView: VueNodeViewRenderer(CounterView)
});

const CalloutView = defineComponent({
  setup() {
    return () =>
      h(NodeViewWrapper, { as: "aside", class: "callout" }, () => [
        h("span", { contenteditable: "false" }, "Note:"),
        h(NodeViewContent, { class: "callout-content" })
      ]);
  }
});

const Callout = Node.create({
  name: "callout",
  spec: () => ({ group: "block", content: "paragraph+", toDOM: () => ["aside", 0] }),
  addNodeView: VueNodeViewRenderer(CalloutView)
});

const doc: JSONDocument = {
  type: "doc",
  content: [
    { type: "counter", attrs: { count: 2 } },
    {
      type: "callout",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Inside" }] }]
    }
  ]
};

const unmounts: Array<() => void> = [];
afterEach(() => {
  for (const unmount of unmounts.splice(0)) {
    unmount();
  }
  document.body.innerHTML = "";
});

const mountApp = async (editor: LexionEditor, show = true) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const state = { show };
  const app = createApp(
    defineComponent({
      setup() {
        return () => (state.show ? h(LexionEditorView, { editor }) : h("div"));
      }
    })
  );
  app.provide("theme", "dark");
  app.mount(container);
  await nextTick();
  unmounts.push(() => app.unmount());
  return { container, app };
};

describe("VueNodeViewRenderer", () => {
  test("renders the component with the app context", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await mountApp(editor);
    const counter = container.querySelector(".ProseMirror .lexion-node-view .counter");
    expect(counter?.querySelector("button")?.textContent).toBe("2");
    expect(counter?.getAttribute("data-theme")).toBe("dark");
  });

  test("updateAttributes, selection and deleteNode", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await mountApp(editor);

    container.querySelector<HTMLButtonElement>(".counter button")!.click();
    await nextTick();
    expect(editor.getJSON()["content"]).toContainEqual({ type: "counter", attrs: { count: 3 } });
    expect(container.querySelector(".counter button")?.textContent).toBe("3");

    editor.commands.focus("end");
    editor.dispatchTransaction(editor.state.tr.setSelection(NodeSelection.create(editor.doc, 0)));
    await nextTick();
    expect(container.querySelector(".counter")?.getAttribute("data-selected")).toBe("true");

    container.querySelector<HTMLButtonElement>(".counter .remove")!.click();
    await nextTick();
    expect(editor.doc.firstChild?.type.name).toBe("callout");
    expect(container.querySelector(".counter")).toBeNull();
  });

  test("NodeViewContent holds the editable content", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await mountApp(editor);
    const content = container.querySelector("aside.callout .callout-content");
    expect(content?.querySelector("[data-node-view-content]")?.textContent).toBe("Inside");
  });

  test("unmounting the app removes the node views", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await mountApp(editor);
    unmounts.pop()!();
    expect(container.querySelector(".counter")).toBeNull();
    expect(editor.view).toBeNull();
  });
});
