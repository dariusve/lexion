---
"@lexion-rte/web": minor
"@lexion-rte/react": minor
"@lexion-rte/vue": minor
"@lexion-rte/next": minor
"@lexion-rte/nuxt": minor
---

Framework node views (#9).

- `@lexion-rte/react`: `ReactNodeViewRenderer(Component, options?)` for a node extension's `addNodeView`, with `NodeViewWrapper` and `NodeViewContent`. Inside `LexionEditorView`, components render through portals in the app's React tree (context providers work); elsewhere they get their own root.
- `@lexion-rte/vue`: `VueNodeViewRenderer(Component, options?)`, `NodeViewWrapper`, `NodeViewContent`. Inside `LexionEditorView`, components render with the app's context.
- Components receive `node`, `selected`, `updateAttributes`, `deleteNode`, `getPos`, `editor`, `view` and decorations. Options: `as`, `className`, `contentAs`, `stopEvent`, `ignoreMutation`.
- `@lexion-rte/web`: `LexionFrameworkNodeView`, the framework-agnostic base (DOM, selection, mutations, events, attribute updates) for building renderers for other frameworks.
- `@lexion-rte/next` and `@lexion-rte/nuxt` re-export the React and Vue renderers.
- `@lexion-rte/react` and `@lexion-rte/vue` now depend on `prosemirror-model` and `prosemirror-view` (types).
