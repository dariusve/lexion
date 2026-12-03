---
"@lexion-rte/starter-kit": minor
---

`SpecialCharacters` (opt-in, from the new `@lexion-rte/starter-kit/special-characters` entry so other editors do not load its tables): data and a command for a special-character picker.

- Built-in categories:
  - `medical`: units and symbols reports use (°, ±, ×, µ, ², ≤…)
  - `text`, `mathematical`, `currency`, `arrows` and `latin`, close to CKEditor 5's sets.
- Options: `categories` (which built-in ones, in order) and `extraCategories` (your own).
- `editor.storage.specialCharacters` has the `categories` and `search(query)`. The search matches every word of the name, ignoring case and accents, or the character itself.
- `insertSpecialCharacter(character)` inserts at the selection with the marks there. It refuses control and bidi characters and anything over 8 characters.

The picker UI comes in `@lexion-rte/ui` separately.
