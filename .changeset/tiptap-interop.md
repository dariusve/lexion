---
"@lexion-rte/tools": minor
---

Tiptap JSON interop (#25): `fromTiptapJSON` / `toTiptapJSON` map Tiptap's camelCase node names (`bulletList`, `codeBlock`, `hardBreak`, `taskItem`, `tableCell`…), `bold` / `italic` and `orderedList.start` to Lexion's names and back; with a schema, unknown attributes are dropped and names the schema already has are kept. `setTiptapJSON(editor, json)` / `getTiptapJSON(editor)` load and export through an editor. New guide: `docs/MIGRATING_FROM_TIPTAP.md`.
