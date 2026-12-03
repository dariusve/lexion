---
"@lexion-rte/ui": minor
---

Link and image-from-URL popovers:

- `createLinkToolbarItem()`: a "Link" button (`Mod-k`) whose popover adds, edits, opens (new tab, `noopener`) or removes the link at the selection. Typed addresses get `https://` or `mailto:` (`normalizeLinkHref`), and links outside the allowed protocols are refused with an announced error. Labels can be translated.
- `createImageUrlToolbarItem()`: asks for an image URL and a text alternative; only `http:`, `https:` and relative URLs are accepted. Runs `setImage` by default (`command: "insertImageFigure"` for block images).
- Items accept a `shortcut` (`"Mod-k"`) that triggers them while focus is in the editor, shown in the tooltip and as `aria-keyshortcuts`.
- `createStarterKitToolbarItems()` now has one `link` item with the popover instead of `set-link` / `unset-link` with a placeholder `href`. Pass `linkAttributes` to keep the old buttons.
