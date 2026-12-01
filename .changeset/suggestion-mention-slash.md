---
"@lexion-rte/starter-kit": minor
"@lexion-rte/ui": minor
"@lexion-rte/core": minor
---

Suggestions, mentions and slash commands (#17).

- starter-kit: `createSuggestionPlugin` (trigger character, query, decoration, async items with stale-result dropping, Escape to dismiss, renderer hooks `onStart` / `onUpdate` / `onExit` / `onKeyDown`, `allowSpaces`, `allowedPrefixes`, `startOfLine`, `allow`) and `findSuggestionMatch`.
- starter-kit: `Mention` node (`id`, `label`; `@label` text; parses `span[data-mention]`) and `SlashCommands` extension with `defaultSlashCommandItems` (Text, Headings 1–3, lists, Quote, Code block, Divider) and `filterSlashCommandItems`. Neither is part of `StarterKit`.
- ui: `createSuggestionMenu`, a framework-agnostic popup renderer (keyboard navigation, click, `listbox` semantics, CSS variables).
- core: built-in `deleteRange({ from, to })` command.
- starter-kit is now compiled with the DOM lib.
