# Adapter Examples

This guide shows practical patterns for each adapter, for adding a toolbar, and for creating a custom adapter without moving editor business logic outside core/extensions.

Every adapter accepts an `editor` option. Without it, the adapter creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`); pass your own `LexionEditor` with `StarterKit` (and any other extensions like tables, placeholder, mentions…) for rich-text editing or to share one editor with a toolbar. A passed editor is never destroyed by the adapter.

## Web Toolbar Example

Use `@lexion-rte/web` plus starter-kit command names. The web adapter injects base ProseMirror styles automatically, so you should not see the `white-space: pre-wrap` warning.

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit, starterKitCommandNames } from "@lexion-rte/starter-kit";
import { createLexionWebEditor } from "@lexion-rte/web";

const toolbarButtons = [
  { label: "Paragraph", command: starterKitCommandNames.setParagraph },
  { label: "Bold", command: starterKitCommandNames.toggleBold },
  { label: "Code Block", command: starterKitCommandNames.toggleCodeBlock },
  { label: "Bullet List", command: starterKitCommandNames.wrapBulletList },
  { label: "Undo", command: starterKitCommandNames.undo }
];

const coreEditor = new LexionEditor({ extensions: [StarterKit] });
const editor = createLexionWebEditor({
  element: document.getElementById("editor")!,
  editor: coreEditor
});

toolbarButtons.forEach((buttonConfig) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = buttonConfig.label;
  button.addEventListener("click", () => {
    editor.execute(buttonConfig.command);
  });
  document.getElementById("toolbar")!.appendChild(button);
});
```

## Toolbar UI Package (`@lexion-rte/ui`)

Use the shared toolbar UI package when you want icon buttons, tooltips, and grouped dropdown menus without wiring DOM events manually.
If the editor instance exposes `focus()`, the toolbar will call it before command execution to preserve selection behavior while clicking toolbar buttons.

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { createLexionWebEditor } from "@lexion-rte/web";
import {
  createLexionToolbar,
  createToolbarSeparatorItem,
  lexionToolbarIcons,
  injectLexionToolbarStyles
} from "@lexion-rte/ui";

injectLexionToolbarStyles();

const coreEditor = new LexionEditor({ extensions: [StarterKit] });
const editor = createLexionWebEditor({
  element: document.getElementById("editor")!,
  editor: coreEditor
});

createLexionToolbar({
  element: document.getElementById("toolbar")!,
  editor,
  items: [
    {
      id: "inline-format",
      iconClass: lexionToolbarIcons.textFormat,
      title: "Inline format",
      items: [
        { id: "bold", iconClass: lexionToolbarIcons.bold, label: "Bold", command: "toggleBold" },
        { id: "italic", iconClass: lexionToolbarIcons.italic, label: "Italic", command: "toggleItalic" },
        { id: "underline", iconClass: lexionToolbarIcons.underline, label: "Underline", command: "toggleUnderline" }
      ]
    },
    createToolbarSeparatorItem("sep-main"),
    { id: "undo", iconClass: lexionToolbarIcons.undo, title: "Undo", command: "undo" }
  ]
});
```

The toolbar is keyboard accessible out of the box: `role="toolbar"` (label it with `ariaLabel`), one Tab stop, arrow-key navigation, and dropdown menus that open with `ArrowDown` and close with `Escape`.

### Reflecting the Selection (`active`)

Toggle items show a pressed state (`aria-pressed` plus the `lexion-toolbar-ui__button--active` class), and items whose command cannot run are disabled. With a `LexionEditor` (or a `LexionWebEditor`) the toolbar does this by itself, using `editor.can()` and core `isActive`:

```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { createLexionToolbar, createStarterKitToolbarItems } from "@lexion-rte/ui";
import { createLexionWebEditor } from "@lexion-rte/web";

const core = new LexionEditor({ extensions: [starterKitExtension] });
createLexionWebEditor({ element: document.getElementById("editor")!, editor: core });

createLexionToolbar({
  element: document.getElementById("toolbar")!,
  editor: core,
  ariaLabel: "Formatting",
  items: createStarterKitToolbarItems()
});
```

For custom commands, pass `activeChecks: { myCommand: (state, args) => boolean }`, or set `autoUpdate: false` and call `toolbar.setItemsActive()` from `core.subscribe()` yourself.

## Sample Adapter Class

A minimal adapter composes:
1. toolbar DOM
2. editor mount DOM
3. command bindings

```ts
import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { StarterKit, starterKitCommandNames } from "@lexion-rte/starter-kit";
import { createLexionWebEditor } from "@lexion-rte/web";

export class MyToolbarAdapter {
  private readonly coreEditor: LexionEditor;
  private readonly editor;

  constructor(element: HTMLElement, value?: JSONDocument) {
    const editorHost = document.createElement("div");
    const toolbar = document.createElement("div");

    element.append(toolbar, editorHost);

    this.coreEditor = new LexionEditor({
      extensions: [StarterKit],
      ...(value ? { doc: value } : {})
    });
    this.editor = createLexionWebEditor({
      element: editorHost,
      editor: this.coreEditor
    });

    const bold = document.createElement("button");
    bold.textContent = "Bold";
    bold.onclick = () => {
      this.editor.execute(starterKitCommandNames.toggleBold);
    };

    toolbar.appendChild(bold);
  }

  destroy(): void {
    this.editor.destroy();
    this.coreEditor.destroy();
  }
}
```

## React Toolbar Pattern

Use an external `LexionEditor` so toolbar and editor view share one instance. Create and destroy it in the same effect so it works under `<StrictMode>`. The view subscribes to the editor, so commands run from the toolbar update it (and fire `onChange`) without extra wiring:

```tsx
import { useEffect, useState } from "react";
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension, starterKitCommandNames } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/react";

export const ReactToolbarExample = () => {
  const [editor, setEditor] = useState<LexionEditor | null>(null);

  useEffect(() => {
    const created = new LexionEditor({ extensions: [starterKitExtension] });
    setEditor(created);
    return () => created.destroy();
  }, []);

  if (!editor) {
    return null;
  }

  return (
    <>
      <button onClick={() => editor.execute(starterKitCommandNames.toggleBold)}>Bold</button>
      <LexionEditorView editor={editor} />
    </>
  );
};
```

## Bubble and Floating Menus

`BubbleMenu` shows any element (often a second `LexionToolbar`) over a text selection; `FloatingMenu` shows one next to an empty line. Both are extensions, so add them with the editor or with `editor.use()`:

```ts
import { BubbleMenu, createLexionToolbar, createStarterKitToolbarItems } from "@lexion-rte/ui";

const bubble = document.createElement("div");
createLexionToolbar({ element: bubble, editor: core, items: createStarterKitToolbarItems().slice(0, 4) });
core.use(BubbleMenu.configure({ element: bubble }));
```

See the [ui README](../packages/ui/README.md#bubble-menu-and-floating-menu) for placement and `shouldShow`.

## Framework Node Views

Nodes can be rendered by framework components: `ReactNodeViewRenderer` (`@lexion-rte/react`, also re-exported by `@lexion-rte/next`) and `VueNodeViewRenderer` (`@lexion-rte/vue`, also re-exported by `@lexion-rte/nuxt`). Both are used as a node extension's `addNodeView` and share the ProseMirror side (`LexionFrameworkNodeView` in `@lexion-rte/web`), so other frameworks can add a renderer by implementing `mount`, `rerender` and `unmount`. See the React and Vue package READMEs for examples.

## Vue Toolbar Pattern

Use the same external `LexionEditor` instance from setup state:

```vue
<template>
  <main>
    <button type="button" @click="toggleBold">Bold</button>
    <LexionEditorView :editor="editor" />
  </main>
</template>

<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension, starterKitCommandNames } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/vue";

const editor = new LexionEditor({ extensions: [starterKitExtension] });

const toggleBold = (): void => {
  editor.execute(starterKitCommandNames.toggleBold);
};

onBeforeUnmount(() => {
  editor.destroy();
});
</script>
```

## Vue 2 Adapter Pattern

For `v-model` with an HTML string, use the `<lexion-editor>` component (`LexionEditorComponent`, see [Start from HTML](START_FROM_HTML.md)). For full control with JSON, use the adapter with Vue 2 lifecycle hooks:

```ts
import Vue from "vue";
import { createLexionVue2Adapter, type LexionVue2Adapter } from "@lexion-rte/vue2";

export default Vue.extend({
  template: `<main><div ref="editorHost"></div></main>`,
  data() {
    return {
      adapter: null as LexionVue2Adapter | null
    };
  },
  mounted() {
    const host = this.$refs.editorHost as HTMLElement | undefined;
    if (!host) {
      throw new Error("Missing editor host ref");
    }

    this.adapter = createLexionVue2Adapter({
      onChange: (value) => this.$emit("input", value)
    });
    this.adapter.mount(host);
  },
  beforeDestroy() {
    this.adapter?.destroy();
  }
});
```

## Angular Adapter Pattern

Use `@lexion-rte/angular` in component lifecycle hooks:

```ts
import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
import { createLexionAngularAdapter } from "@lexion-rte/angular";

@Component({
  selector: "app-editor",
  template: `<div #editorHost></div>`
})
export class EditorComponent implements AfterViewInit, OnDestroy {
  @ViewChild("editorHost", { static: true })
  private editorHost!: ElementRef<HTMLElement>;

  private readonly adapter = createLexionAngularAdapter();

  ngAfterViewInit(): void {
    this.adapter.attach(this.editorHost.nativeElement);
  }

  ngOnDestroy(): void {
    this.adapter.destroy();
  }
}
```

## Svelte Adapter Pattern

Use the `lexion` action:

```svelte
<script lang="ts">
  import { lexion } from "@lexion-rte/svelte";
</script>

<div use:lexion={{ onChange: (value) => console.log(value) }}></div>
```

## Solid Adapter Pattern

Use `@lexion-rte/solid` with a Solid component and JSX:

```tsx
import { createSignal, onCleanup, onMount } from "solid-js";
import { render } from "solid-js/web";
import type { JSONDocument } from "@lexion-rte/core";
import { createLexionSolidAdapter } from "@lexion-rte/solid";

const App = () => {
  let host!: HTMLDivElement;
  const [value, setValue] = createSignal<JSONDocument | undefined>(undefined);
  const adapter = createLexionSolidAdapter({
    onChange: (nextValue) => setValue(nextValue)
  });

  onMount(() => {
    adapter.mount(host);
  });

  onCleanup(() => {
    adapter.destroy();
  });

  return (
    <main>
      <div ref={(element) => {
        host = element;
      }} />
      <pre>{JSON.stringify(value(), null, 2)}</pre>
    </main>
  );
};

render(() => <App />, document.getElementById("app")!);
```

## Astro Adapter Pattern

Use `@lexion-rte/astro` from a client script:

```astro
<div id="editor"></div>
<script>
  import { mountLexionAstroEditor } from "@lexion-rte/astro";

  const element = document.getElementById("editor");
  if (element) {
    mountLexionAstroEditor({ element });
  }
</script>
```

## Next.js Adapter Pattern

Use the Next client wrapper:

```tsx
"use client";

import { LexionNextEditorView } from "@lexion-rte/next";

export default function EditorPage() {
  return <LexionNextEditorView />;
}
```

## Nuxt Adapter Pattern

Use the Nuxt SSR-safe adapter with `ClientOnly`:

```vue
<template>
  <ClientOnly>
    <LexionNuxtEditorView v-model="value" />
  </ClientOnly>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { JSONDocument } from "@lexion-rte/core";
import { LexionNuxtEditorView } from "@lexion-rte/nuxt";

const value = ref<JSONDocument>(doc);
</script>
```

## Playground Implementation

A runnable sample adapter is included in:
- `apps/playground/src/web-toolbar-example.ts`
- `apps/playground/src/vue-examples.ts`
- `apps/playground/src/react-examples.tsx`

Exports:
- `SampleToolbarAdapter`
- `mountWebToolbarExample(element)`
- `mountVueToolbarExample(element)`
- `mountReactToolbarExample(element)`

## Runnable Adapter Sample Apps

The repository includes a runnable sample app for every adapter package:
- `apps/web-sample`
- `apps/react-sample`
- `apps/vue-sample`
- `apps/vue2-sample`
- `apps/angular-sample`
- `apps/svelte-sample`
- `apps/solid-sample`
- `apps/astro-sample`
- `apps/next-sample`
- `apps/nuxt-sample`

Framework-native app entrypoints:
- `apps/web-sample/src/main.ts` (vanilla web)
- `apps/react-sample/src/main.tsx` (React + Vite)
- `apps/vue-sample/src/main.ts` (Vue 3 + Vite; its "Save & reload" panel saves the JSON of nested lists, rebuilds the editor from it and compares)
- `apps/vue2-sample/src/main.ts` (Vue 2 + Vite)
- `apps/angular-sample/src/main.ts` (Angular standalone bootstrap)
- `apps/svelte-sample/src/App.svelte` (Svelte component app)
- `apps/solid-sample/src/main.ts` (Solid runtime app)
- `apps/astro-sample/src/pages/index.astro` (Astro page app)
- `apps/next-sample/app/page.tsx` (Next.js App Router)
- `apps/nuxt-sample/app.vue` (Nuxt app)

Run any sample from the repository root:

```bash
pnpm dev:web-sample
pnpm dev:react-sample
pnpm dev:vue-sample
pnpm dev:vue2-sample
pnpm dev:angular-sample
pnpm dev:svelte-sample
pnpm dev:solid-sample
pnpm dev:astro-sample
pnpm dev:next-sample
pnpm dev:nuxt-sample
```
