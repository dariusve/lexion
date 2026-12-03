---
"@lexion-rte/starter-kit": minor
---

`setTableAttributes(attributes)` and `setCellAttributes(attributes)` set several table or cell style attributes in one undo step, on the table at the selection or on every selected cell (`null` removes one). They need `styles: true`, and refuse unknown names or values the style writer would not write.
