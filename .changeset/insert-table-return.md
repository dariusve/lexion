---
"@lexion-rte/starter-kit": patch
---

`insertTable` now returns `true` (and `can().insertTable()` reports `true`) when the cursor has marks such as bold or a font size. The table was inserted as a copy carrying those marks, so the command could not find it, returned `false` and inserted nothing, which also kept a toolbar's "Insert table" item disabled. The table no longer inherits the cursor's marks and is found by position.
