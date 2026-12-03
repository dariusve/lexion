---
"@lexion-rte/starter-kit": minor
---

Link commands for the link popover:

- `setLink` with an empty selection inside a link now changes the whole link (it returned `false` before). With a cursor outside a link it still returns `false`.
- New `insertLink({ href, title?, text? })` replaces the selection with linked text (default: the `href`), keeping the formatting at the cursor. Typing after it does not extend the link.
