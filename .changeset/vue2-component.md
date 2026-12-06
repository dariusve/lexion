---
"@lexion-rte/vue2": minor
---

Vue 2 component `LexionEditorComponent` (and `LexionVue2Plugin`, registering `<lexion-editor>`), for Vue 2.6 and 2.7. `v-model` is an HTML string by default (`format="json"` switches to JSON). Props: `extensions`, `readOnly`, `toolbar` (`true`, items or toolbar options), `ariaLabel`, `ariaLabelledBy`, `injectStyles`. Events: `input`, `ready`, `focus`, `blur`. The component exposes the editor and causes no update loop when the parent writes back the value it received. The JSON adapter is unchanged. The `vue` peer range now includes 2.6.
