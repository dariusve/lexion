---
"@lexion-rte/web": minor
---

Controller validation and `can()`.

- **Behavior change:** `LexionViewController.setValue()` / `LexionWebEditor.setValue()` (and the controlled `value`) validate documents like `LexionEditor.setJSON()` and throw `Invalid document: <reason>`; the current document is kept.
- A controlled value equal to one the editor normalized (e.g. it added a trailing paragraph) is recognized as already applied, so re-sending it does not reset history. Normalization never fires `onChange`.
- New `can(command, ...args)` on `LexionViewController` and `LexionWebEditor`.
