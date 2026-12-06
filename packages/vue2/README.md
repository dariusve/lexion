![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/vue2

Vue 2 adapter utilities for Lexion.

## Overview

`@lexion-rte/vue2` provides a Vue 2 component with `v-model` (HTML by default), and an imperative adapter class for full control.

Primary API:

- `LexionEditorComponent` and `LexionVue2Plugin` (registers `<lexion-editor>`)
- `createLexionVue2Adapter(options?)`
- `LexionVue2Adapter`

## Install

```bash
pnpm add @lexion-rte/vue2 vue@^2.7.0
```

Vue 2.6 and 2.7 are supported.

## Component

```ts
import Vue from "vue";
import { HtmlKit } from "@lexion-rte/starter-kit";
import { LexionVue2Plugin } from "@lexion-rte/vue2";

Vue.use(LexionVue2Plugin); // or components: { LexionEditor: LexionEditorComponent }
```

```html
<lexion-editor
  v-model="html"
  :extensions="extensions"
  :read-only="locked"
  toolbar
  aria-label="Report"
  @ready="onReady"
/>
```

Props:

- `value` (`v-model`): an HTML string by default. With `format="json"` it is a JSON document. An empty value clears the document.
- `format`: `"html"` (default) or `"json"`.
- `extensions`: the editor's extensions (default: the starter kit). Read once, when the component mounts. Pass `[HtmlKit]` for stored HTML with inline styles, tables and figures.
- `readOnly` (default `false`).
- `toolbar`: `false` (default) for none, `true` for the starter-kit items, an array of toolbar items, or `@lexion-rte/ui` toolbar options (without `items` they default to the starter-kit items).
- `ariaLabel` / `ariaLabelledBy`: the accessible name of the editable area.
- `injectStyles` (default `true`): adds the editor and toolbar stylesheets to the document.

Events: `input(value)` (only when the user changes the document), `ready(editor)`, `focus(event)`, `blur(event)`, and `content-loss(report)` when HTML from `value` lost content while parsing (a `ContentLossReport` from `@lexion-rte/tools`; for the initial value it fires before `ready`). See the [Start from HTML](../../docs/START_FROM_HTML.md) guide.

`v-model` causes no update loop. Writing back the value the component just emitted does nothing, and a value equal to the editor's current HTML is not applied again. Values set by the parent are never emitted back. Once mounted, the component exposes the `LexionEditor` as `editor` (`this.$refs.editor.editor`, not reactive), so `editor.getHTML()` and the editor's commands are available. The component destroys its editor when it is destroyed.

### Drag handle

The `@lexion-rte/ui` drag handle works with the component. Add it to `extensions`:

```ts
import { DragHandle, injectLexionDragHandleStyles } from "@lexion-rte/ui";

injectLexionDragHandleStyles();
// <lexion-editor v-model="html" :extensions="[HtmlKit, DragHandle]" />
```

The default handle draws the Remix Icon `ri-draggable`. Without that icon font, style `.lexion-drag-handle` yourself (the Vue 2 sample draws dots with `::before`). The Vue 2 sample and its browser tests (`e2e/vue2.spec.ts`) use it.

## Adapter

The adapter works with JSON and leaves rendering and lifecycle to you.

### Adapter Methods

- `mount(element)`
- `update({ value?, readOnly?, onChange? })`
- `setValue(value)`
- `setReadOnly(readOnly)`
- `execute(command, ...args)`
- `destroy()`
- `editor` getter

Creation options: `editor?` (a `LexionEditor` you created, e.g. with extra extensions; without it an internal editor with the starter kit is created, and a passed editor is never destroyed by the adapter), `value?` (controlled), `defaultValue?`, `readOnly?`, `onChange?(value, editor)`, `onReady?(editor)`, and `ariaLabel` / `ariaLabelledBy` (set at creation) for the accessible name of the editable area, which has `role="textbox"` and `aria-multiline="true"` (default "Rich text editor"). `onChange` fires only when the document changes; values set through `value` / `update()` are not echoed back.

## Vue 2 Options API Example

```ts
import Vue from "vue";
import type { JSONDocument } from "@lexion-rte/core";
import { createLexionVue2Adapter } from "@lexion-rte/vue2";

export default Vue.extend({
  props: {
    value: {
      type: Object as () => JSONDocument | undefined,
      default: undefined
    }
  },
  data() {
    return {
      adapter: createLexionVue2Adapter({
        onChange: (nextValue) => this.$emit("input", nextValue)
      })
    };
  },
  mounted() {
    this.adapter.mount(this.$el as HTMLElement);
  },
  beforeDestroy() {
    this.adapter.destroy();
  },
  watch: {
    value(nextValue: JSONDocument | undefined) {
      if (nextValue) {
        this.adapter.update({ value: nextValue });
      }
    }
  },
  render(h) {
    return h("div");
  }
});
```

## Notes

- Call `destroy()` in `beforeDestroy` to avoid leaked view instances.
- `execute()` throws if called before `mount()`.
