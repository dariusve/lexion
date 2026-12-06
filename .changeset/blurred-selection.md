---
"@lexion-rte/starter-kit": minor
"@lexion-rte/web": patch
---

`BlurredSelection` extension: keeps the selection visible while the editor does not have focus, for example while a toolbar popover field has it. The selected text or table cells get the class `lexion-blurred-selection`, which the web stylesheet styles with `--lexion-blurred-selection-color`. The selection itself never changes.
