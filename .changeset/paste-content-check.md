---
"@lexion-rte/core": minor
"@lexion-rte/starter-kit": minor
---

Paste cleanup and content validation (#22). core: `invalidContent: "recover"` repairs invalid `doc` / `setJSON()` content instead of throwing (`repairJSONDocument`: unknown nodes unwrapped, unknown marks and attributes dropped, stray text wrapped, required content filled), reported through `onContentError` and the `contentError` event; `isValidJSONDocument`. starter-kit: `PasteCleanup` (in `StarterKit`) turns Word list paragraphs into real lists, drops Office styles, Google Docs' bold wrapper, comments, `<style>` and `<script>` from pasted HTML; `cleanPastedHTML` for standalone use.
