# Extension Development

## Goal
Implement editor features as reusable extensions in `packages/starter-kit` or the relevant premium package.

## Choosing the Package Boundary

Put a feature in `packages/starter-kit` when it is part of the baseline community editing experience.

Put a feature in a premium package when it is commercially licensed, depends on entitlement checks, or is part of a paid workflow such as AI, collaboration, comments, revision history, or admin tooling.

Keep neutral contracts in `@lexion-rte/core` only when they are reusable across both tracks without embedding pricing or licensing behavior.

## Extension Contract
A `LexionExtension` can provide:
- `key`: unique id.
- `priority`: ordering weight, default `100` (`DEFAULT_EXTENSION_PRIORITY`). Higher priorities come first: their nodes and marks are added to the schema first (their `parseDOM` rules win) and their editor plugins run first (their key bindings win). Ties keep registration order.
- `nodes` / `marks`: ProseMirror `NodeSpec` / `MarkSpec` maps that the extension adds to the editor schema. This is the preferred way to add schema: any number of extensions can contribute specs, and core composes them into one schema.
- `globalAttributes`: attributes added to node or mark types defined elsewhere (see [Global Attributes](#global-attributes)).
- `storage()`: creates per-editor storage, reachable as `editor.storage[key]`.
- `schema`: a complete schema instance or factory (legacy; prefer `nodes` / `marks`). At most one extension per editor may set it; it becomes the base that `nodes` / `marks` are added to.
- `extensions`: nested extensions, registered depth first before the parent. Removing the parent removes them too. This is how `StarterKit` bundles its parts.
- `commands(context)`: command map. A handler receives `{ editor, schema, state, dispatch? }`. `dispatch` is `undefined` when the command is only checked with `editor.can()`: return whether it could run and change nothing (the same contract as a ProseMirror command).
- `editorPlugins(context)`: editor plugins (ProseMirror `Plugin` instances). Called once per extension; the same instances are reused when other extensions are added or removed, so plugin state survives. To normalize the document after construction, `setJSON()` and extension changes, react to the `LEXION_INIT_META` transaction meta in `appendTransaction`.
- `keyboardShortcuts(context)`: key bindings as ProseMirror commands. An editor-based binding is a function that ignores its arguments: `({ editor }) => ({ "Mod-b": () => editor.commands.toggleBold() })`.
- `inputRules(context)`: rules applied while typing (`InputRule`, `textblockTypeInputRule`, `wrappingInputRule` are re-exported from core).
- `pasteRules(context)`: rules applied to pasted text (`PasteRule`, `markPasteRule`).
- `nodeViews(context)`: node views by node type name. Every adapter view uses them, with no adapter code.
- `onUpdate`, `onSelectionUpdate`, `onTransaction`, `onFocus`, `onBlur`: editor event hooks (same payloads as `editor.on()`).
- `statusBarItems(context)`: status bar entries.
- `onCreate` / `onDestroy`: lifecycle hooks. If `onCreate` throws during `editor.use()`, `onDestroy` is called and the editor rolls back.

Schema-related fields (`schema`, `nodes`, `marks`, `globalAttributes`) are only allowed for extensions passed to the `LexionEditor` constructor. The schema is fixed at construction, so `editor.use()` throws for an extension that sets any of them.

Extensions added later with `editor.use(extension)` can be removed with `editor.removeExtension(key)` (`removePlugin` is a deprecated alias).

## Schema Composition

Core builds the editor schema with `composeSchema(extensions, explicitSchema?)` (also exported for server-side use):

1. The base is the `schema` constructor option, else the single extension with a full `schema`, else the core schema (`doc`, `paragraph`, `text`, `hard_break`).
2. The `nodes` and `marks` of every extension are appended in priority order. Base node order is kept, so the default block type does not change.
3. Defining a node or mark name that already exists throws (`Extension "x" defines node "y", which is already defined by …`). Specs are never silently replaced.

```ts
import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";

const calloutExtension: LexionExtension = {
  key: "callout",
  nodes: {
    callout: {
      group: "block",
      content: "paragraph+",
      parseDOM: [{ tag: "aside.callout" }],
      toDOM: () => ["aside", { class: "callout" }, 0]
    }
  },
  commands: ({ schema }) => ({
    insertCallout: ({ state, dispatch }) => {
      const callout = schema.nodes["callout"]!.createAndFill();
      if (!callout) return false;
      dispatch?.(state.tr.replaceSelectionWith(callout));
      return true;
    }
  })
};

const editor = new LexionEditor({ extensions: [starterKitExtension, calloutExtension] });
```

## Authoring With `Node`, `Mark` and `Extension`

The factories build a `LexionExtension` from hooks, Tiptap-style. The `name` is the extension key and, for `Node` / `Mark`, the type name.

```ts
import { Extension, Mark, Node } from "@lexion-rte/core";

export const Callout = Node.create<{ tone: string; HTMLAttributes: Record<string, string> }>({
  name: "callout",
  addOptions: () => ({ tone: "info", HTMLAttributes: {} }),
  spec: ({ options }) => ({
    group: "block",
    content: "paragraph+",
    attrs: { tone: { default: options.tone } },
    parseDOM: [{ tag: "aside" }],
    toDOM: (node) => ["aside", { ...options.HTMLAttributes, "data-tone": node.attrs.tone }, 0]
  }),
  addCommands: ({ name, schema }) => ({
    insertCallout: ({ state, dispatch }) => {
      const node = schema.nodes[name]!.createAndFill();
      if (!node) return false;
      dispatch?.(state.tr.replaceSelectionWith(node));
      return true;
    }
  })
});

export const Marker = Mark.create({
  name: "marker",
  spec: () => ({ parseDOM: [{ tag: "mark" }], toDOM: () => ["mark", 0] })
});
```

Hooks: `addOptions`, `addStorage`, `addGlobalAttributes`, `addCommands`, `addKeyboardShortcuts`, `addInputRules`, `addPasteRules`, `addEditorPlugins`, `addStatusBarItems`, `addExtensions`, `onCreate`, `onDestroy`, `onUpdate`, `onSelectionUpdate`, `onTransaction`, `onFocus`, `onBlur`, and `spec` (plus `addNodeView` for nodes). Each receives `{ name, options, parent, … }`; schema hooks also get `schema`, and lifecycle/status bar hooks get `editor` and this extension's `storage`.

- `Callout.configure({ tone: "warning" })` returns a new definition with options deep-merged over the defaults. The original is unchanged, so one definition can be configured differently per editor.
- `Callout.extend({ name: "note", spec: ({ parent }) => ({ ...parent!(), group: "block note" }) })` returns a new definition. Hooks it defines replace the parent's and can call the original through `parent`; hooks it leaves out are inherited. Inherited hooks see the child's `name` and `options`.
- `Callout.storageOf(editor)` returns this extension's typed storage in `editor`.

## Shortcuts, Input Rules, Paste Rules and Node Views

```ts
import { Extension, InputRule, Node, markPasteRule } from "@lexion-rte/core";

export const Arrows = Extension.create({
  name: "arrows",
  addInputRules: () => [new InputRule(/->$/, "→"), new InputRule(/\(c\)$/, "©")]
});

export const MarkdownBoldPaste = Extension.create({
  name: "markdownBoldPaste",
  // Pasted `**text**` becomes bold `text`.
  addPasteRules: () => [markPasteRule({ find: /[*][*]([^*]+)[*][*]/, type: "strong" })]
});

export const Shortcuts = Extension.create({
  name: "shortcuts",
  addKeyboardShortcuts: ({ editor }) => ({
    "Mod-Shift-x": () => editor.chain().toggleBold().toggleItalic().run()
  })
});

export const Counter = Node.create({
  name: "counter",
  spec: () => ({ group: "block", atom: true, attrs: { count: { default: 0 } }, toDOM: () => ["div"] }),
  addNodeView: () => (node) => {
    const dom = document.createElement("button");
    dom.textContent = String(node.attrs.count);
    return { dom };
  }
});
```

- Within an extension, plugins are ordered: key bindings, `editorPlugins`, input rules, paste rules, node views. Across extensions, priority decides (higher first).
- Paste rules run on text the user pasted (transactions with the `uiEvent: "paste"` meta), skip code blocks, and become part of the paste's undo step. With capture groups, `markPasteRule` keeps only the last group and marks it.
- `markInputRule({ find, type, getAttributes? })` applies a mark when its syntax is typed: the last capture group is marked and the rest of the match removed; use a lookbehind such as `(?<=^|\s)` for context to keep. It never fires in code.
- `BaseKeymap` (starter kit) binds `Backspace` to undo the last input rule first.

## Global Attributes

`globalAttributes` (or the `addGlobalAttributes` hook) adds attributes to existing node or mark types. Core adds the attribute spec (default `null` unless `default` is set), wraps tag `parseDOM` rules with `parseDOM(element)` and wraps `toDOM` with `renderDOM(value, attrs)`; `class` and `style` are appended to what the type already renders (a class is not repeated, and a style property set twice takes the new value).

Two options are for catch-all attributes that store whatever HTML is left over, such as `HtmlSupport`'s `htmlAttributes`:

- `keepExisting: true`: the attribute's output never replaces what the type or another attribute renders. Existing attributes and style properties stay, and its classes are added without repeats.
- `prune(value, rendered)`: called once every attribute is parsed, with the DOM attributes the type renders without this one. Return the value minus what is rendered anyway, so it does not come back when another attribute is later cleared.

The starter kit ships a complete `TextAlign`; this is a reduced version of it:

```ts
import { Extension } from "@lexion-rte/core";

export const Align = Extension.create<{ types: string[] }>({
  name: "align",
  addOptions: () => ({ types: ["paragraph", "heading"] }),
  addGlobalAttributes: ({ options }) => [
    {
      types: options.types,
      attributes: {
        textAlign: {
          default: "left",
          parseDOM: (element) => element.style.textAlign || undefined,
          renderDOM: (value) => (value === "left" ? null : { style: `text-align: ${value}` })
        }
      }
    }
  ]
});
```

Types missing from the schema are skipped. Adding an attribute a type already has throws.

## Minimal Template
```ts
import type { LexionExtension } from "@lexion-rte/core";

export const myExtension: LexionExtension = {
  key: "my-extension",
  commands: () => ({
    myCommand: ({ state, dispatch }) => {
      dispatch?.(state.tr.insertText("Hi"));
      return true;
    }
  }),
  editorPlugins: () => []
};
```

## Typing Your Commands
Declare argument tuples so `editor.execute()` and `editor.can()` are type-checked:

```ts
declare module "@lexion-rte/core" {
  interface LexionCommands {
    myCommand: [];
  }
}
```

## Registering an Extension
```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { myExtension } from "./my-extension";

const editor = new LexionEditor({
  extensions: [starterKitExtension, myExtension]
});
```

## Framework-Style Extension Usage

### React (`.tsx`)
```tsx
import { useEffect, useState } from "react";
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/react";
import { myExtension } from "./my-extension";

export const EditorScreen = () => {
  // Create and destroy in the same effect so the editor survives <StrictMode> remounts.
  const [editor, setEditor] = useState<LexionEditor | null>(null);

  useEffect(() => {
    const created = new LexionEditor({ extensions: [starterKitExtension, myExtension] });
    setEditor(created);
    return () => created.destroy();
  }, []);

  return editor ? <LexionEditorView editor={editor} /> : null;
};
```

### Vue (`.vue`)
```vue
<template>
  <LexionEditorView :editor="editor" />
</template>

<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { LexionEditorView } from "@lexion-rte/vue";
import { myExtension } from "./my-extension";

const editor = new LexionEditor({
  extensions: [starterKitExtension, myExtension]
});

onBeforeUnmount(() => {
  editor.destroy();
});
</script>
```

### Angular (`.component.ts`)
Every adapter takes the same `editor` option (`LexionWebEditor`, Vue 2, Svelte, Solid and Astro too):

```ts
import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import { createLexionAngularAdapter } from "@lexion-rte/angular";
import { myExtension } from "./my-extension";

@Component({
  selector: "app-editor",
  template: `<div #editorHost></div>`
})
export class EditorComponent implements AfterViewInit, OnDestroy {
  @ViewChild("editorHost", { static: true })
  private editorHost!: ElementRef<HTMLElement>;

  private readonly editor = new LexionEditor({
    extensions: [starterKitExtension, myExtension]
  });

  private readonly adapter = createLexionAngularAdapter({ editor: this.editor });

  ngAfterViewInit(): void {
    this.adapter.attach(this.editorHost.nativeElement);
  }

  ngOnDestroy(): void {
    this.adapter.destroy(); // a passed editor is not destroyed by the adapter
    this.editor.destroy();
  }
}
```

## Rules for Contributors
1. Put feature logic in `packages/starter-kit` or the relevant premium package, not adapters.
2. Keep extension command names stable and explicit.
3. Avoid side effects in extension module scope.
4. Add schema with `nodes` / `marks`, not a full `schema`, and pass schema-contributing extensions to the constructor (not `editor.use()`).
5. Do not add entitlement or plan logic to adapters or `@lexion-rte/core`.

## Validation Checklist
1. Add tests under `tests/starter-kit/` (or the matching `tests/` folder). Tests import package sources, so no build is needed.
2. Add a live example to the docs site (`apps/docs/src/examples/`, see [Getting Started](GETTING_STARTED.md#repository-layout)).
3. Run `pnpm run ci` (format, lint, typecheck, build, tests with coverage).
4. Verify behavior in the docs site (`pnpm dev:docs`) and, for adapter-facing changes, in the sample apps under `apps/*-sample`.
5. Add a changeset (`pnpm changeset`).
