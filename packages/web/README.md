![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/web

Vanilla DOM adapter for Lexion.

## Overview

`@lexion-rte/web` mounts a ProseMirror editor into a DOM element and exposes an imperative API.

It supports:

- controlled and uncontrolled usage
- read-only toggling
- command execution
- automatic style injection: ProseMirror base styles plus defaults for placeholders, images, tables and task lists
- `LexionViewController`, the view wiring every framework adapter shares
- `LexionFrameworkNodeView`, a base class for rendering nodes with a UI framework
- lifecycle cleanup

## Install

```bash
pnpm add @lexion-rte/web
```

`@lexion-rte/core` and `@lexion-rte/tools` are installed as dependencies. Install `@lexion-rte/starter-kit` when you want `StarterKit` or other built-in extensions.

## Quick Start

```ts
import { createLexionWebEditor } from "@lexion-rte/web";

const host = document.getElementById("editor");
if (!host) throw new Error("Missing #editor host");

const editor = createLexionWebEditor({
  element: host,
  onChange: (value) => {
    console.log("changed", value);
  }
});
```

## Options

`createLexionWebEditor(options)` options:

- `element: HTMLElement` (required)
- `editor?: LexionEditor`: the editor to render. Without it, an internal editor with the minimal core schema (`doc`, `paragraph`, `text`, `hard_break`) is created; pass your own `new LexionEditor({ extensions: [StarterKit, ...] })` to enable rich-text extensions
- `value?: JSONDocument` (controlled)
- `defaultValue?: JSONDocument` (uncontrolled init)
- `readOnly?: boolean`
- `injectStyles?: boolean` (default `true`)
- `styleInjectionOptions?: { document?: Document; id?: string; target?: HTMLElement }`
- `onChange?: (value, editor) => void` (only when the document changes; values passed through `value` / `setValue()` are not echoed back)
- `onReady?: (editor) => void`
- `ariaLabel?: string` / `ariaLabelledBy?: string` (accessible name of the editable area, which has `role="textbox"` and `aria-multiline="true"`; without either it is named "Rich text editor", `DEFAULT_EDITOR_ARIA_LABEL`)

## Instance API

- `editor`
- `getJSON()`
- `focus()`
- `execute(command, ...args)`
- `can(command, ...args)`: whether a command could run now, without changing anything
- `setValue(value)` (validated like `LexionEditor.setJSON()`: throws `Invalid document: ...`)
- HTML goes through the editor: `editor.getHTML()` and `editor.setContent(html)`. The adapter gives the editor a browser HTML converter (`createHTMLConverter()` from `@lexion-rte/tools`) unless it already has one
- `setReadOnly(readOnly)`
- `update({ value?, readOnly?, onChange?, ariaLabel?, ariaLabelledBy? })` (only the fields passed change)
- `destroy()`

## Building Your Own Adapter: `LexionViewController`

`LexionViewController` is the framework-agnostic core every Lexion adapter is built on. It mounts a ProseMirror view for a `LexionEditor` and handles the editor subscription, controlled-value sync, change emission, read-only state, ARIA attributes and stylesheet injection. Render the status bar yourself from `onStatusBarChange`:

```ts
import { LexionViewController, splitStatusBarItems } from "@lexion-rte/web";

const controller = new LexionViewController({
  element,
  defaultValue,
  ariaLabel: "Message body",
  onChange: (value) => save(value),
  onStatusBarChange: (items) => render(splitStatusBarItems(items))
});

controller.setValue(nextValue); // controlled updates
controller.setReadOnly(true);
controller.destroy(); // also destroys the editor if the controller created it
```

## Styling and Theming

The injected stylesheet (`lexionWebEditorStyles`) includes the status bar styles (`lexionStatusBarStyles`). They use zero-specificity `:where()` selectors, so your own rules for `.lexion-editor-status-bar`, `.lexion-editor-status-bar-group`, `.lexion-editor-status-item` and `.lexion-editor-status-item--branding` always win. For small changes, set these custom properties:

- `--lexion-status-bar-font-size` (default `11px`)
- `--lexion-status-bar-color`
- `--lexion-status-bar-background`
- `--lexion-status-bar-border-color`
- `--lexion-status-bar-padding`

The editor styles use `--lexion-placeholder-color`, `--lexion-selection-color` (selected images), `--lexion-blurred-selection-color` (the selection while the editor is blurred, with the starter-kit `BlurredSelection`), `--lexion-invisible-characters-color` (the marks of the starter-kit `InvisibleCharacters`), `--lexion-details-toggle-hover-background` (the open/close button of `Details`), `--lexion-math-error-color` (formulas the `Mathematics` renderer rejected), `--lexion-comment-color`, `--lexion-comment-border-color` and `--lexion-comment-active-color` (text with a `CommentMark`), `--lexion-image-uploading-color`, `--lexion-table-border-color`, `--lexion-table-header-background`, `--lexion-table-selected-cell-background` and `--lexion-table-resize-handle-color`.

To hide or change the "Powered by lexion" item, pass `branding: false` or `branding: { text, align, className, style }` to the `LexionEditor` constructor.

## Status Bar Helpers

The status bar rendering helpers live in this package (they moved from `@lexion-rte/core`, which keeps deprecated re-exports for now):

- `lexionStatusBarStyles`
- `lexionStatusBarAppearance` (class names)
- `splitStatusBarItems(items)` → `{ start, end }`
- `getStatusBarGroupClassName(align)` / `getStatusBarItemClassName(item)`

## Framework Node Views: `LexionFrameworkNodeView`

`ReactNodeViewRenderer` (`@lexion-rte/react`) and `VueNodeViewRenderer` (`@lexion-rte/vue`) are built on `LexionFrameworkNodeView`. It handles the ProseMirror side of a node view (outer and content elements, selection, mutations, events, attribute updates). To support another framework, subclass it and implement `mount()`, `rerender()` and `unmount()`; options are `as`, `className`, `contentAs`, `stopEvent` and `ignoreMutation`.

## Controlled Example

```ts
import { createLexionWebEditor } from "@lexion-rte/web";

const webEditor = createLexionWebEditor({
  element: document.getElementById("editor")!,
  value: initialDoc
});

webEditor.update({ value: nextDoc, readOnly: false });
```

## Notes

- If you pass a custom `editor`, the adapter will not destroy that editor on `destroy()`.
- The adapter renders an editor status bar and includes the core branding item: `Powered by lexion`. Pass `branding: false` (or `{ text, align, className, style }`) to the `LexionEditor` constructor to hide or change it.
- The view updates when the editor changes from outside it, e.g. `editor.execute()` from a toolbar or another view sharing the same editor.
- Base editor styles are injected automatically. Set `injectStyles: false` if you want to provide your own ProseMirror CSS.
