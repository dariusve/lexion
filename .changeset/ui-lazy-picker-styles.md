---
"@lexion-rte/ui": minor
---

Smaller bundles for apps that do not use every picker. The package declares `"sideEffects": false`, so bundlers drop unused modules. `injectLexionToolbarStyles()` now adds only the toolbar and popover styles (new export `lexionToolbarBaseStyles`); the color, table, special characters, list properties and image resize pickers add their own styles the first time they are used, in documents where `injectLexionToolbarStyles()` ran. `lexionToolbarStyles` still holds every style, for apps that ship the CSS themselves. A toolbar with the starter-kit items is about 2 kB smaller gzipped.
