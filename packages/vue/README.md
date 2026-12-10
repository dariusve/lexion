![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/vue

Vue 3 adapter for Lexion.

## Overview

`@lexion-rte/vue` exports `LexionEditorView`, a Vue component with `v-model` support.

It supports:

- controlled mode (`modelValue`)
- uncontrolled mode (`defaultValue`)
- custom editor instances
- read-only mode
- node views rendered with Vue components (`VueNodeViewRenderer`)
- automatic ProseMirror base white-space safeguards to avoid console CSS warnings

## Install

```bash
pnpm add @lexion-rte/vue vue
# to create the editor yourself (custom extensions, shared toolbar):
pnpm add @lexion-rte/core @lexion-rte/starter-kit
```

## Props

- `editor?: LexionEditor`
- `modelValue?: JSONDocument`
- `defaultValue?: JSONDocument`
- `readOnly?: boolean`
- `ariaLabel?: string` / `ariaLabelledBy?: string` (accessible name of the editable area, which has `role="textbox"` and `aria-multiline="true"`; default "Rich text editor")
- `injectStyles?: boolean` (default `true`; injects the editor and status bar stylesheet)
- `className?: string`
- `style?: StyleValue`

## Emits

- `update:modelValue` with `JSONDocument`
- `change` with `(value, editor)`
- `ready` with `(editor)`

## `v-model` Example

```vue
<template>
  <LexionEditorView v-model="value" :read-only="false" />
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { JSONDocument } from "@lexion-rte/core";
import { LexionEditorView } from "@lexion-rte/vue";

const value = ref<JSONDocument | undefined>(undefined);
</script>
```

## Uncontrolled Example

```ts
import { defineComponent, h } from "vue";
import { LexionEditorView } from "@lexion-rte/vue";

export default defineComponent({
  setup() {
    return () => h(LexionEditorView, { defaultValue: initialDoc });
  }
});
```

## Node Views With Vue Components

Render a node with a Vue component through `VueNodeViewRenderer` in a node extension's `addNodeView`:

```ts
import { Node } from "@lexion-rte/core";
import { VueNodeViewRenderer } from "@lexion-rte/vue";
import CounterView from "./CounterView.vue";

export const Counter = Node.create({
  name: "counter",
  spec: () => ({ group: "block", atom: true, attrs: { count: { default: 0 } }, toDOM: () => ["div"] }),
  addNodeView: VueNodeViewRenderer(CounterView)
});
```

```vue
<!-- CounterView.vue -->
<script setup lang="ts">
import { NodeViewWrapper, type VueNodeViewProps } from "@lexion-rte/vue";
const props = defineProps<{ node: VueNodeViewProps["node"]; updateAttributes: VueNodeViewProps["updateAttributes"] }>();
</script>

<template>
  <NodeViewWrapper>
    <button @click="props.updateAttributes({ count: props.node.attrs.count + 1 })">
      {{ props.node.attrs.count }}
    </button>
  </NodeViewWrapper>
</template>
```

- The component receives `VueNodeViewProps` as props: `node`, `selected`, `updateAttributes`, `deleteNode`, `getPos`, `editor`, `view`, `decorations`, `innerDecorations`.
- Inside `LexionEditorView` it renders with your app's context (global components, app-level `provide`).
- Use `<NodeViewContent />` where the node's editable content goes. Options match the React renderer (`as`, `className`, `contentAs`, `stopEvent`, `ignoreMutation`).

## Saving and Reloading

Store `getJSON()` (for example as a string) and build a new editor from it later. The document
comes back with the same structure, nested lists included:

```ts
import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";

const saved = JSON.stringify(editor.getJSON());

// Later, e.g. after a page load:
const restored = new LexionEditor({
  doc: JSON.parse(saved) as JSONDocument,
  extensions: [starterKitExtension]
});
```

Pass the restored editor as the `editor` prop; changing that prop remounts the view. Use the same
extensions for saving and loading: a node or mark the configuration does not know cannot be
restored. The Vue 3 sample (`apps/vue-sample`, "Save & reload" panel) runs this round trip and
compares the JSON and HTML, and `e2e/vue3.spec.ts` checks it in real browsers.

## Notes

- In controlled mode, update `modelValue` from `update:modelValue` (or use `v-model`).
- `update:modelValue` and `change` fire only when the document changes, including changes made through a shared `editor` (e.g. a toolbar). Values applied through `modelValue` are not echoed back.
- When no `editor` is passed, the view creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`) and destroys it on unmount; pass your own `LexionEditor` with `StarterKit` or other extensions for rich-text editing. A passed editor is never destroyed.
- The component renders the same status bar as other adapters, including the "Powered by lexion" item. Hide or change it with the `branding` option of `LexionEditor`, and theme it with the `--lexion-status-bar-*` custom properties (see `@lexion-rte/web`).
- The editor root enforces required ProseMirror `white-space` styles, so users should not see the `prosemirror.css` warning.
