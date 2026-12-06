---
"@lexion-rte/ui": patch
---

The default drag handle styles now hide the handle when it is hidden. Before, `display: flex` overrode the `hidden` attribute, so the handle stayed visible in read-only editors, after edits, and when the pointer left the editor.
