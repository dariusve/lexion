import { afterEach, describe, expect, test, vi } from "vitest";
import Vue from "vue2";

import type { JSONDocument, LexionEditor } from "@lexion-rte/core";
import { HtmlKit } from "@lexion-rte/starter-kit";
import { LexionEditorComponent, LexionVue2Plugin } from "@lexion-rte/vue2";

Vue.config.productionTip = false;
Vue.config.devtools = false;

interface EditorRef {
  readonly editor: LexionEditor | undefined;
  readonly $el: HTMLElement;
}

interface Harness {
  readonly vm: Vue & { value: unknown; readOnly: boolean; show: boolean; format: string };
  readonly ref: () => EditorRef | undefined;
  readonly inputs: unknown[];
  readonly events: { name: string; payload: unknown }[];
}

const mounted: Vue[] = [];

const mountEditor = (
  data: { value?: unknown; format?: string; readOnly?: boolean },
  props: Record<string, unknown> = {}
): Harness => {
  const inputs: unknown[] = [];
  const events: { name: string; payload: unknown }[] = [];
  const host = document.createElement("div");
  document.body.appendChild(host);
  const vm = new Vue({
    components: { LexionEditor: LexionEditorComponent },
    data: () => ({ format: "html", readOnly: false, show: true, ...data }),
    render(h) {
      const self = this as unknown as { value: unknown; format: string; readOnly: boolean };
      if (!(this as unknown as { show: boolean }).show) {
        return h("div");
      }
      return h("div", [
        h("lexion-editor", {
          ref: "editor",
          props: { ...props, value: self.value, format: self.format, readOnly: self.readOnly },
          on: {
            input: (value: unknown) => {
              inputs.push(value);
              self.value = value;
            },
            ready: (editor: unknown) => events.push({ name: "ready", payload: editor }),
            focus: (event: unknown) => events.push({ name: "focus", payload: event }),
            blur: (event: unknown) => events.push({ name: "blur", payload: event }),
            "content-loss": (report: unknown) =>
              events.push({ name: "content-loss", payload: report })
          }
        })
      ]);
    }
  }).$mount(host);
  mounted.push(vm);
  return {
    vm: vm as Harness["vm"],
    ref: () => vm.$refs["editor"] as unknown as EditorRef | undefined,
    inputs,
    events
  };
};

const editorOf = (harness: Harness): LexionEditor => {
  const editor = harness.ref()?.editor;
  if (!editor) {
    throw new Error("editor not mounted");
  }
  return editor;
};

const typeText = (editor: LexionEditor, text: string): void => {
  editor.chain().focus("end").insertContent(text).run();
};

afterEach(() => {
  for (const vm of mounted.splice(0)) {
    vm.$destroy();
    vm.$el.remove();
  }
});

describe("@lexion-rte/vue2 LexionEditorComponent", () => {
  test("v-model with HTML: initial value, edits emit HTML, write-back does not reapply", async () => {
    const harness = mountEditor({ value: "<p>Hello</p>" });
    const editor = editorOf(harness);
    expect(harness.ref()?.$el.querySelector(".ProseMirror p")?.textContent).toBe("Hello");
    expect(harness.events.map((event) => event.name)).toEqual(["ready"]);
    expect(harness.events[0]?.payload).toBe(editor);
    expect(harness.inputs).toEqual([]);

    const setContent = vi.spyOn(editor, "setContent");
    typeText(editor, ", world");
    expect(harness.inputs).toEqual(["<p>Hello, world</p>"]);
    await Vue.nextTick();
    expect(setContent).not.toHaveBeenCalled();
    expect(harness.inputs).toHaveLength(1);
  });

  test("a new HTML value from the parent replaces the document without emitting input", async () => {
    const harness = mountEditor({ value: "<p>One</p>" });
    const editor = editorOf(harness);
    harness.vm.value = "<h2>Two</h2>";
    await Vue.nextTick();
    expect(editor.doc.child(0).type.name).toBe("heading");
    expect(harness.inputs).toEqual([]);

    // Same HTML as the editor already holds: nothing is replaced.
    const setContent = vi.spyOn(editor, "setContent");
    harness.vm.value = editor.getHTML();
    await Vue.nextTick();
    expect(setContent).not.toHaveBeenCalled();
  });

  test("writing back an older emitted value after a parent change applies it", async () => {
    const harness = mountEditor({ value: "<p>A</p>" });
    const editor = editorOf(harness);
    typeText(editor, "B");
    const emitted = harness.inputs[0];
    expect(emitted).toBe("<p>AB</p>");
    harness.vm.value = "<p>C</p>";
    await Vue.nextTick();
    harness.vm.value = emitted;
    await Vue.nextTick();
    expect(editor.getHTML()).toBe("<p>AB</p>");
  });

  test('v-model with format="json"', async () => {
    const doc: JSONDocument = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "json" }] }]
    };
    const harness = mountEditor({ value: doc, format: "json" });
    const editor = editorOf(harness);
    expect(editor.doc.textContent).toBe("json");

    typeText(editor, "!");
    const emitted = harness.inputs[0] as JSONDocument;
    expect(emitted).toEqual(editor.getJSON());
    await Vue.nextTick();
    expect(harness.inputs).toHaveLength(1);

    harness.vm.value = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "next" }] }]
    };
    await Vue.nextTick();
    expect(editor.doc.textContent).toBe("next");
    expect(harness.inputs).toHaveLength(1);
  });

  test("emits content-loss when HTML from value drops content", async () => {
    const harness = mountEditor({ value: "<p>kept</p><table><tr><td>cell</td></tr></table>" });
    expect(harness.events.map((event) => event.name)).toEqual(["content-loss", "ready"]);
    expect(harness.events[0]?.payload).toMatchObject({ lost: true, tables: { count: 1 } });

    harness.vm.value = "<p>fine</p>";
    await Vue.nextTick();
    expect(harness.events).toHaveLength(2);
  });

  test("an empty value clears the document", async () => {
    const harness = mountEditor({ value: "<p>x</p>" });
    harness.vm.value = "";
    await Vue.nextTick();
    expect(editorOf(harness).doc.textContent).toBe("");
  });

  test("readOnly is applied and follows the prop, also on the toolbar", async () => {
    const harness = mountEditor({ value: "<p>x</p>", readOnly: true }, { toolbar: true });
    const root = harness.ref()!.$el;
    const editable = root.querySelector(".ProseMirror")!;
    const toolbar = root.querySelector('[role="toolbar"]')!;
    expect(editable.getAttribute("contenteditable")).toBe("false");
    expect(toolbar.getAttribute("aria-disabled")).toBe("true");

    harness.vm.readOnly = false;
    await Vue.nextTick();
    expect(editable.getAttribute("contenteditable")).toBe("true");
    expect(toolbar.getAttribute("aria-disabled")).not.toBe("true");
  });

  test("toolbar: none by default, starter-kit items with true, custom items with an array", () => {
    const none = mountEditor({});
    expect(none.ref()!.$el.querySelector('[role="toolbar"]')).toBeNull();

    const preset = mountEditor({}, { toolbar: true });
    expect(document.getElementById("lexion-toolbar-ui-styles")).not.toBeNull();
    expect(preset.ref()!.$el.querySelectorAll('[role="toolbar"] button').length).toBeGreaterThan(5);

    const custom = mountEditor(
      {},
      {
        toolbar: [
          { id: "bold", label: "Bold", iconClass: "lexion-icon-bold", command: "toggleBold" }
        ]
      }
    );
    const buttons = custom.ref()!.$el.querySelectorAll('[role="toolbar"] button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.textContent).toContain("Bold");
  });

  test("uses the extensions prop", () => {
    const harness = mountEditor(
      { value: '<p><span style="font-size: 12pt">big</span></p>' },
      { extensions: [HtmlKit] }
    );
    expect(editorOf(harness).getHTML()).toContain("font-size: 12pt");
  });

  test("emits focus and blur", () => {
    const harness = mountEditor({});
    const editable = harness.ref()!.$el.querySelector<HTMLElement>(".ProseMirror")!;
    editable.dispatchEvent(new FocusEvent("focus"));
    editable.dispatchEvent(new FocusEvent("blur"));
    expect(harness.events.map((event) => event.name)).toEqual(["ready", "focus", "blur"]);
    expect(harness.events[1]?.payload).toBeInstanceOf(FocusEvent);
  });

  test("destroys the editor and the view when the component is removed", async () => {
    const harness = mountEditor({ value: "<p>x</p>" }, { toolbar: true });
    const editor = editorOf(harness);
    const root = harness.ref()!.$el;
    harness.vm.show = false;
    await Vue.nextTick();
    expect(editor.isDestroyed).toBe(true);
    expect(root.querySelector(".ProseMirror")).toBeNull();
    expect(root.querySelector('[role="toolbar"]')).toBeNull();
  });

  test("LexionVue2Plugin registers <lexion-editor>", () => {
    const component = vi.fn();
    LexionVue2Plugin.install({ component });
    expect(component).toHaveBeenCalledWith("LexionEditor", LexionEditorComponent);
  });
});
