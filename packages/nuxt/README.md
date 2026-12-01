![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/nuxt

Nuxt adapter for Lexion.

## Overview

`@lexion-rte/nuxt` exports `LexionNuxtEditorView`, a Nuxt-friendly wrapper around the Vue adapter.

It is intended for client-side rendering in Nuxt.

## Install

```bash
pnpm add @lexion-rte/nuxt nuxt vue
```

## Usage with `ClientOnly`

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

const value = ref<JSONDocument | undefined>(undefined);
</script>
```

## Props

- `editor?: LexionEditor`
- `modelValue?: JSONDocument`
- `defaultValue?: JSONDocument`
- `readOnly?: boolean`
- `ariaLabel?: string` / `ariaLabelledBy?: string` (accessible name of the editable area, which has `role="textbox"` and `aria-multiline="true"`)
- `injectStyles?: boolean` (default `true`)
- `className?: string`
- `style?: StyleValue`

## Emits

- `update:modelValue`
- `change`
- `ready`

## Node Views

`VueNodeViewRenderer`, `NodeViewWrapper` and `NodeViewContent` are re-exported from `@lexion-rte/vue`. See the [Vue README](../vue/README.md#node-views-with-vue-components).

## Notes

- Wrap with `<ClientOnly>` to avoid SSR DOM constraints.
- Prop and event behavior mirrors `@lexion-rte/vue`.
