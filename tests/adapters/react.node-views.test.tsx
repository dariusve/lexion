import React, { act, createContext, useContext } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, test } from "vitest";
import { NodeSelection } from "prosemirror-state";

import { LexionEditor, Node, type JSONDocument } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  LexionEditorView,
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps
} from "@lexion-rte/react";
import { LexionViewController } from "@lexion-rte/web";

// React needs this to apply `act()` updates in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ThemeContext = createContext("default-theme");

const CounterView = ({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) => {
  const theme = useContext(ThemeContext);
  const count = node.attrs["count"] as number;
  return (
    <NodeViewWrapper className="counter" data-selected={String(selected)} data-theme={theme}>
      <button type="button" onClick={() => updateAttributes({ count: count + 1 })}>
        {count}
      </button>
      <button type="button" className="remove" onClick={deleteNode}>
        x
      </button>
    </NodeViewWrapper>
  );
};

const Counter = Node.create({
  name: "counter",
  spec: () => ({
    group: "block",
    atom: true,
    attrs: { count: { default: 0 } },
    toDOM: () => ["div", { "data-counter": "" }]
  }),
  addNodeView: ReactNodeViewRenderer(CounterView)
});

const CalloutView = () => (
  <NodeViewWrapper as="aside" className="callout">
    <span contentEditable={false}>Note:</span>
    <NodeViewContent className="callout-content" />
  </NodeViewWrapper>
);

const Callout = Node.create({
  name: "callout",
  spec: () => ({ group: "block", content: "paragraph+", toDOM: () => ["aside", 0] }),
  addNodeView: ReactNodeViewRenderer(CalloutView)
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

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) {
    await cleanup();
  }
  document.body.innerHTML = "";
});

const renderInView = async (editor: LexionEditor, theme = "dark") => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <ThemeContext.Provider value={theme}>
        <LexionEditorView editor={editor} />
      </ThemeContext.Provider>
    );
  });
  cleanups.push(() => act(() => root.unmount()));
  return { container, root };
};

describe("ReactNodeViewRenderer in LexionEditorView", () => {
  test("renders the component through a portal that sees app context", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await renderInView(editor);

    const counter = container.querySelector(".ProseMirror .lexion-node-view .counter");
    expect(counter?.querySelector("button")?.textContent).toBe("2");
    expect(counter?.getAttribute("data-theme")).toBe("dark");
  });

  test("updateAttributes updates the document and re-renders", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await renderInView(editor);
    const button = () => container.querySelector<HTMLButtonElement>(".counter button")!;

    await act(async () => {
      button().click();
    });
    expect(editor.getJSON()["content"]).toContainEqual({ type: "counter", attrs: { count: 3 } });
    expect(button().textContent).toBe("3");
  });

  test("selected follows node selection, and deleteNode removes the node", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await renderInView(editor);

    // A document starting with an atom already has a node selection on it, so move away
    // first and then select it.
    await act(async () => {
      editor.commands.focus("end");
    });
    expect(container.querySelector(".counter")?.getAttribute("data-selected")).toBe("false");
    await act(async () => {
      editor.dispatchTransaction(editor.state.tr.setSelection(NodeSelection.create(editor.doc, 0)));
    });
    expect(container.querySelector(".counter")?.getAttribute("data-selected")).toBe("true");

    await act(async () => {
      container.querySelector<HTMLButtonElement>(".counter .remove")!.click();
    });
    expect(editor.doc.firstChild?.type.name).toBe("callout");
    expect(container.querySelector(".counter")).toBeNull();
  });

  test("NodeViewContent holds the editable content", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await renderInView(editor);

    const content = container.querySelector("aside.callout .callout-content");
    expect(content?.querySelector("[data-node-view-content]")?.textContent).toBe("Inside");

    await act(async () => {
      editor.commands.focus(editor.doc.firstChild!.nodeSize + 2);
      editor.dispatchTransaction(editor.state.tr.insertText("!"));
    });
    expect(content?.textContent).toContain("!");
  });

  test("events on interactive elements are left to the component", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container } = await renderInView(editor);
    const view = editor.view!;
    const button = container.querySelector(".counter button")!;
    const pos = 0;
    const nodeView = (
      view as unknown as {
        docView: { children: Array<{ spec?: { stopEvent?: (event: Event) => boolean } }> };
      }
    ).docView.children[pos]!;
    const event = new MouseEvent("mousedown", { bubbles: true });
    Object.defineProperty(event, "target", { value: button });
    expect(nodeView.spec?.stopEvent?.(event)).toBe(true);
  });

  test("unmounting the view removes the portals", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const { container, root } = await renderInView(editor);
    await act(async () => {
      root.render(<div className="empty" />);
    });
    expect(container.querySelector(".counter")).toBeNull();
    expect(editor.view).toBeNull();
  });
});

describe("ReactNodeViewRenderer without LexionEditorView", () => {
  test("renders into its own root (e.g. with the web adapter)", async () => {
    const editor = new LexionEditor({ doc, extensions: [StarterKit, Counter, Callout] });
    const element = document.createElement("div");
    document.body.appendChild(element);
    let controller: LexionViewController | undefined;
    await act(async () => {
      controller = new LexionViewController({ element, editor });
    });
    // Own roots unmount on a timer (unmounting synchronously during a render warns).
    cleanups.push(() =>
      act(async () => {
        controller?.destroy();
        await new Promise((resolve) => setTimeout(resolve, 0));
      })
    );

    const counter = element.querySelector(".counter");
    expect(counter?.querySelector("button")?.textContent).toBe("2");
    // No provider above this root: the context default is used.
    expect(counter?.getAttribute("data-theme")).toBe("default-theme");
  });
});
