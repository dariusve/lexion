import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import { toHTML } from "@lexion-rte/tools";
import {
  createLexionToolbar,
  injectLexionToolbarStyles,
  type LexionToolbar,
  type LexionToolbarItemInput
} from "@lexion-rte/ui";
import { LexionViewController, getStatusBarItemClassName } from "@lexion-rte/web";

export interface DemoOptions {
  readonly extensions: readonly LexionExtension[];
  readonly doc?: JSONDocument;
  /** Toolbar items above the editor. */
  readonly toolbar?: readonly LexionToolbarItemInput[];
  /** Which outputs to show under the editor. Default: JSON and HTML. */
  readonly outputs?: ReadonlyArray<"json" | "html" | "markdown">;
}

export interface Demo {
  readonly editor: LexionEditor;
  readonly controller: LexionViewController;
  /** Extra controls (buttons, inputs) for the example, above the editor. */
  readonly controls: HTMLElement;
  readonly toolbar: LexionToolbar | null;
  /** Adds a button to `controls`. */
  button(label: string, onClick: () => void): HTMLButtonElement;
  /** Cleanup run when the page changes. */
  onDestroy(cleanup: () => void): void;
  destroy(): void;
}

const create = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement
): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = className;
  parent.appendChild(element);
  return element;
};

/** Mounts an editor with an optional toolbar, a status bar and live output into `host`. */
export const createDemo = (host: HTMLElement, options: DemoOptions): Demo => {
  injectLexionToolbarStyles();
  const controls = create("div", "demo-controls", host);
  const toolbarElement = options.toolbar ? create("div", "demo-toolbar", host) : null;
  const editorElement = create("div", "demo-editor", host);
  const statusBar = create("div", "demo-status", host);
  const outputs = options.outputs ?? ["json", "html"];
  const outputPanel = create("div", "demo-output", host);
  const tabs = create("div", "demo-output-tabs", outputPanel);
  const pre = create("pre", "demo-output-body", outputPanel);
  // Scrollable, so it must be reachable with the keyboard.
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", "Editor output");
  let activeOutput = outputs[0] ?? "json";

  const editor = new LexionEditor({
    extensions: [...options.extensions],
    ...(options.doc ? { doc: options.doc } : {}),
    branding: false
  });

  // markdown-it is only loaded for demos that show Markdown.
  let toMarkdown: ((target: LexionEditor) => string) | null = null;
  if (outputs.includes("markdown")) {
    void import("@lexion-rte/tools/markdown").then((module) => {
      toMarkdown = module.toMarkdown;
      renderOutput();
    });
  }

  const renderOutput = (): void => {
    if (editor.isDestroyed) {
      // A lazy import can finish after the page changed.
      return;
    }
    const text =
      activeOutput === "json"
        ? JSON.stringify(editor.getJSON(), null, 2)
        : activeOutput === "html"
          ? toHTML(editor)
          : (toMarkdown?.(editor) ?? "Loading…");
    pre.textContent = text;
    for (const tab of Array.from(tabs.children)) {
      tab.classList.toggle("is-active", (tab as HTMLElement).dataset["output"] === activeOutput);
    }
  };

  for (const output of outputs) {
    const tab = create("button", "demo-output-tab", tabs);
    tab.type = "button";
    tab.dataset["output"] = output;
    tab.textContent = output.toUpperCase();
    tab.addEventListener("click", () => {
      activeOutput = output;
      renderOutput();
    });
  }

  const controller = new LexionViewController({
    element: editorElement,
    editor,
    onChange: renderOutput,
    onStatusBarChange: (items) => {
      statusBar.replaceChildren(
        ...items.map((item) => {
          const span = document.createElement("span");
          span.className = getStatusBarItemClassName(item);
          span.textContent = item.text;
          return span;
        })
      );
      statusBar.hidden = items.length === 0;
    }
  });

  const toolbar =
    toolbarElement && options.toolbar
      ? createLexionToolbar({ element: toolbarElement, editor, items: options.toolbar })
      : null;

  const cleanups: Array<() => void> = [];
  renderOutput();

  return {
    editor,
    controller,
    controls,
    toolbar,
    button: (label, onClick) => {
      const button = create("button", "demo-button", controls);
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", onClick);
      return button;
    },
    onDestroy: (cleanup) => {
      cleanups.push(cleanup);
    },
    destroy: () => {
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
      toolbar?.destroy();
      controller.destroy();
      editor.destroy();
      host.replaceChildren();
    }
  };
};

/** A paragraph of text, for example documents. */
export const p = (text: string) => ({
  type: "paragraph",
  content: text ? [{ type: "text", text }] : []
});

/** A document of blocks. */
export const doc = (...content: unknown[]): JSONDocument =>
  ({ type: "doc", content }) as JSONDocument;
