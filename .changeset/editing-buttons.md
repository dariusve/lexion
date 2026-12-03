---
"@lexion-rte/ui": minor
---

Special characters picker, list properties and editing buttons:

- `createSpecialCharactersToolbarItem()`: search, category select and a keyboard grid over the `SpecialCharacters` extension's categories (or your own `categories`). Each character is named by its title and the number of matches is announced.
- `createListPropertiesToolbarItem()`: list style, start number and reversed order for the list around the cursor, through the `ListStyles` commands. Only changed values are applied, as one undo step.
- `createEditingToolbarItems()`: Decrease indent, Increase indent, Block quote, Horizontal line, Strikethrough, Subscript and Superscript, with pressed states. `indent: "list"` works without `BlockStyles`.
- `lexionFormClassNames.checkbox` for checkbox rows in popover forms.
