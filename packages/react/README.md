![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/react

React adapter for Lexion.

## Overview

`@lexion-rte/react` exports `LexionEditorView`, a component that wraps ProseMirror wiring for React.

It supports:

- controlled mode (`value`)
- uncontrolled mode (`defaultValue`)
- custom external editor instances
- read-only mode
- node views rendered with React components (`ReactNodeViewRenderer`)
- automatic ProseMirror base white-space safeguards to avoid console CSS warnings

## Install

```bash
pnpm add @lexion-rte/react react react-dom
# to create the editor yourself (custom extensions, shared toolbar):
pnpm add @lexion-rte/core @lexion-rte/starter-kit
```

## Component Props

`LexionEditorViewProps`:

- `editor?: LexionEditor`
- `value?: JSONDocument`
- `defaultValue?: JSONDocument`
- `onChange?: (value, editor) => void`
- `onReady?: (editor) => void`
- `readOnly?: boolean`
- `ariaLabel?: string` / `ariaLabelledBy?: string` (accessible name of the editable area, which has `role="textbox"` and `aria-multiline="true"`; default "Rich text editor")
- `injectStyles?: boolean` (default `true`; injects the editor and status bar stylesheet)
- `className?: string`
- `style?: CSSProperties`

## Uncontrolled Example

```tsx
import { LexionEditorView } from "@lexion-rte/react";

export function EditorScreen() {
  return <LexionEditorView defaultValue={initialDoc} />;
}
```

## Controlled Example

```tsx
import { useState } from "react";
import type { JSONDocument } from "@lexion-rte/core";
import { LexionEditorView } from "@lexion-rte/react";

export function ControlledEditor({ initial }: { initial: JSONDocument }) {
  const [value, setValue] = useState(initial);

  return (
    <LexionEditorView
      value={value}
      onChange={(nextValue) => setValue(nextValue)}
      readOnly={false}
    />
  );
}
```

## External Editor Instance Example

Pass your own `LexionEditor` to share it with a toolbar or other views. Create and destroy it in the same effect so it works under `<StrictMode>`; the view never destroys an editor it did not create.

```tsx
import { useEffect, useState } from "react";
import { LexionEditor } from "@lexion-rte/core";
import { starterKitCommandNames, starterKitExtension } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/react";

export function SharedEditor() {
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
      <LexionEditorView editor={editor} ariaLabel="Document body" />
    </>
  );
}
```

## Node Views With React Components

Render a node with a React component through `ReactNodeViewRenderer` in a node extension's `addNodeView`:

```tsx
import { Node } from "@lexion-rte/core";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps
} from "@lexion-rte/react";

const CounterView = ({ node, updateAttributes, selected }: ReactNodeViewProps) => (
  <NodeViewWrapper className={selected ? "is-selected" : undefined}>
    <button onClick={() => updateAttributes({ count: node.attrs.count + 1 })}>
      Clicked {node.attrs.count} times
    </button>
  </NodeViewWrapper>
);

export const Counter = Node.create({
  name: "counter",
  spec: () => ({ group: "block", atom: true, attrs: { count: { default: 0 } }, toDOM: () => ["div"] }),
  addNodeView: ReactNodeViewRenderer(CounterView)
});

// A node with editable content: place it with <NodeViewContent />.
const CalloutView = () => (
  <NodeViewWrapper as="aside" className="callout">
    <span contentEditable={false}>💡</span>
    <NodeViewContent />
  </NodeViewWrapper>
);
```

- Props (`ReactNodeViewProps`): `node`, `selected`, `updateAttributes(attrs)`, `deleteNode()`, `getPos()`, `editor`, `view`, `decorations`, `innerDecorations`.
- Inside `LexionEditorView`, components render through portals in your React tree, so they see your context providers (theme, router, store). With other adapters they render into their own React root.
- Options (second argument): `as` / `className` for the outer element, `contentAs` for the content element, `stopEvent`, `ignoreMutation`. By default, events on buttons, inputs and other interactive elements outside the content are left to the component.

## Notes

- In controlled mode, pass updated `value` back on every `onChange` call.
- `onChange` fires only when the document changes (not on selection-only changes), including changes made through a shared `editor` (e.g. `editor.execute()` from a toolbar). Values applied through `value` are not echoed back.
- Works under `<StrictMode>`. When no `editor` is passed, the view creates a minimal core editor (`doc`, `paragraph`, `text`, `hard_break`) and destroys it on unmount; pass your own `LexionEditor` with `StarterKit` or other extensions for rich-text editing.
- The component renders the same status bar as other adapters. Hide or change the "Powered by lexion" item with the `branding` option of `LexionEditor`, and theme it with the `--lexion-status-bar-*` custom properties (see `@lexion-rte/web`).
- The editor root enforces required ProseMirror `white-space` styles, so users should not see the `prosemirror.css` warning.
