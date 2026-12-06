import {
  LexionEditor,
  type JSONDocument,
  type LexionEditorEvents,
  type LexionExtension
} from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { createHTMLConverter } from "@lexion-rte/tools";
import {
  createLexionToolbar,
  createStarterKitToolbarItems,
  injectLexionToolbarStyles,
  type LexionToolbar,
  type LexionToolbarItemInput,
  type LexionToolbarOptions
} from "@lexion-rte/ui";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";

/** What `value` / `input` carry: an HTML string (default) or a JSON document. */
export type LexionEditorValueFormat = "html" | "json";

/** Toolbar options of the component; `element`, `editor` and `readOnly` are set by it. */
export type LexionEditorComponentToolbarOptions = Omit<
  LexionToolbarOptions,
  "element" | "editor" | "readOnly"
>;

/**
 * The `toolbar` prop: `true` for the starter-kit items, an array of items, or toolbar options
 * (without `items` they default to the starter-kit items). `false` (default) shows none.
 */
export type LexionEditorComponentToolbar =
  boolean | readonly LexionToolbarItemInput[] | LexionEditorComponentToolbarOptions;

type Value = string | JSONDocument;

interface Props {
  readonly value: Value | null | undefined;
  readonly format: LexionEditorValueFormat;
  readonly extensions: readonly LexionExtension[] | undefined;
  readonly readOnly: boolean;
  readonly toolbar: LexionEditorComponentToolbar;
  readonly ariaLabel: string | undefined;
  readonly ariaLabelledBy: string | undefined;
  readonly injectStyles: boolean;
}

/** Non-reactive state of one component instance. */
interface Instance {
  readonly editor: LexionEditor;
  readonly web: LexionWebEditor;
  readonly toolbar: LexionToolbar | null;
  readonly stop: readonly (() => void)[];
  /** The last value emitted through `input`, so writing it back does nothing. */
  lastEmitted: Value | null;
  /** True while a value from the parent is applied, so it is not emitted back. */
  applying: boolean;
}

type CreateElement = (tag: string, data?: object, children?: readonly unknown[]) => unknown;

/** The parts of a Vue 2 instance the component uses (no runtime import of `vue`). */
interface Vm extends Props {
  editor: LexionEditor | null;
  lexion: Instance | null;
  readonly $refs: Readonly<Record<string, unknown>>;
  $emit(event: string, ...args: readonly unknown[]): unknown;
}

const isEmptyValue = (value: Value | null | undefined): value is null | undefined | "" =>
  value === null || value === undefined || value === "";

const currentValue = (vm: Vm, editor: LexionEditor): Value =>
  vm.format === "json" ? editor.getJSON() : editor.getHTML();

const toolbarOptions = (
  toolbar: LexionEditorComponentToolbar
): LexionEditorComponentToolbarOptions | null => {
  if (toolbar === false) {
    return null;
  }
  if (toolbar === true) {
    return { items: createStarterKitToolbarItems() };
  }
  if (Array.isArray(toolbar)) {
    return { items: toolbar as readonly LexionToolbarItemInput[] };
  }
  const options = toolbar as LexionEditorComponentToolbarOptions;
  return options.items ? options : { ...options, items: createStarterKitToolbarItems() };
};

/** Applies a value from the parent, unless it is what the editor already holds. */
const applyValue = (vm: Vm, instance: Instance, value: Value | null | undefined): void => {
  if (value === instance.lastEmitted) {
    return;
  }
  const { editor } = instance;
  instance.lastEmitted = null;
  instance.applying = true;
  try {
    if (isEmptyValue(value)) {
      editor.setContent(vm.format === "json" ? { type: "doc" } : "");
    } else if (typeof value === "string") {
      if (vm.format === "json") {
        throw new Error('LexionEditor: `value` is a string but `format` is "json".');
      }
      if (value !== editor.getHTML()) {
        editor.setContent(value, {
          onContentLoss: (report) => vm.$emit("content-loss", report)
        });
      }
    } else {
      if (vm.format === "html") {
        throw new Error('LexionEditor: `value` is an object but `format` is "html".');
      }
      instance.web.setValue(value);
    }
  } finally {
    instance.applying = false;
  }
};

/**
 * Vue 2 component (2.6 and 2.7): `<lexion-editor v-model="html" />`.
 *
 * - `value` / `input`: an HTML string by default, a JSON document with `format="json"`. A value
 *   the component just emitted is not applied again, so `v-model` causes no update loop.
 * - `extensions` (default: the starter kit) is read once, when the component mounts.
 * - `readOnly`, `toolbar` (see `LexionEditorComponentToolbar`), `ariaLabel`, `ariaLabelledBy`.
 * - `injectStyles` (default `true`): add the editor and toolbar stylesheets to the document.
 * - Events: `ready(editor)`, `focus(event)`, `blur(event)`, `input(value)`, and
 *   `content-loss(report)` when HTML from `value` lost content while parsing (see
 *   `ContentLossReport` in `@lexion-rte/tools`). Emitted before `ready` for the initial value.
 * - `editor`: the `LexionEditor` once mounted (`this.$refs.editor.editor`), else `undefined`.
 *   Not reactive.
 *
 * Register it with `Vue.use(LexionVue2Plugin)` or `components: { LexionEditor: LexionEditorComponent }`.
 */
export const LexionEditorComponent = {
  name: "LexionEditor",
  props: {
    value: { type: [String, Object], default: undefined },
    format: {
      type: String,
      default: "html",
      validator: (format: string) => format === "html" || format === "json"
    },
    extensions: { type: Array, default: undefined },
    readOnly: { type: Boolean, default: false },
    toolbar: { type: [Boolean, Array, Object], default: false },
    ariaLabel: { type: String, default: undefined },
    ariaLabelledBy: { type: String, default: undefined },
    injectStyles: { type: Boolean, default: true }
  },
  watch: {
    value(this: Vm, value: Value | null | undefined): void {
      if (this.lexion) {
        applyValue(this, this.lexion, value);
      }
    },
    readOnly(this: Vm, readOnly: boolean): void {
      this.lexion?.web.setReadOnly(readOnly);
      this.lexion?.toolbar?.setReadOnly(readOnly);
    }
  },
  mounted(this: Vm): void {
    const editorHost = this.$refs["editor"] as HTMLElement;
    const toolbarHost = this.$refs["toolbar"] as HTMLElement | undefined;
    const editor = new LexionEditor({
      extensions: this.extensions ?? [starterKitExtension],
      html: createHTMLConverter({ document: editorHost.ownerDocument })
    });

    const web = createLexionWebEditor({
      element: editorHost,
      editor,
      readOnly: this.readOnly,
      injectStyles: this.injectStyles,
      ...(this.ariaLabel !== undefined ? { ariaLabel: this.ariaLabel } : {}),
      ...(this.ariaLabelledBy !== undefined ? { ariaLabelledBy: this.ariaLabelledBy } : {}),
      onChange: () => {
        const instance = this.lexion;
        if (!instance || instance.applying) {
          return;
        }
        instance.lastEmitted = currentValue(this, editor);
        this.$emit("input", instance.lastEmitted);
      }
    });

    let toolbar: LexionToolbar | null = null;
    try {
      const options = toolbarOptions(this.toolbar);
      if (options && toolbarHost) {
        if (this.injectStyles) {
          injectLexionToolbarStyles({ document: toolbarHost.ownerDocument });
        }
        toolbar = createLexionToolbar({
          ...options,
          element: toolbarHost,
          editor: web,
          readOnly: this.readOnly
        });
      }
    } catch (error) {
      // Invalid toolbar items: do not leave a mounted editor behind.
      web.destroy();
      editor.destroy();
      throw error;
    }

    const stop = [
      editor.on("focus", ({ event }: LexionEditorEvents["focus"]) => this.$emit("focus", event)),
      editor.on("blur", ({ event }: LexionEditorEvents["blur"]) => this.$emit("blur", event))
    ];

    // Plain (non-reactive) properties: Vue 2 only observes what `data()` returns, and must not
    // walk the editor.
    this.lexion = { editor, web, toolbar, stop, lastEmitted: null, applying: false };
    if (!isEmptyValue(this.value)) {
      applyValue(this, this.lexion, this.value);
    }
    this.editor = editor;
    this.$emit("ready", editor);
  },
  beforeDestroy(this: Vm): void {
    const instance = this.lexion;
    if (!instance) {
      return;
    }
    this.lexion = null;
    this.editor = null;
    for (const stop of instance.stop) {
      stop();
    }
    instance.toolbar?.destroy();
    instance.web.destroy();
    instance.editor.destroy();
  },
  render(this: Vm, h: CreateElement): unknown {
    const toolbar = this.toolbar === false ? [] : [h("div", { ref: "toolbar" })];
    return h("div", { class: "lexion-vue2-editor" }, [...toolbar, h("div", { ref: "editor" })]);
  }
};

/** The part of the Vue 2 constructor `LexionVue2Plugin` uses. */
export interface LexionVue2PluginTarget {
  component(name: string, definition: object): unknown;
}

/** `Vue.use(LexionVue2Plugin)` registers `<lexion-editor>` (`LexionEditor`) globally. */
export const LexionVue2Plugin = {
  install(target: LexionVue2PluginTarget): void {
    target.component("LexionEditor", LexionEditorComponent);
  }
};
