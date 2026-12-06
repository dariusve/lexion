# @lexion-rte/wproofreader

## 0.1.1

### Patch Changes

- Updated dependencies [28b5984]
  - @lexion-rte/core@0.6.0

## 0.1.0

### Minor Changes

- 50ee830: New package `@lexion-rte/wproofreader`: WebSpellChecker's WProofreader (spelling and grammar checking) as one extension, `WProofreader.configure({ serviceId, lang })`. It loads the bundle once per page in the browser only, starts an instance on every mounted view and destroys it with the view (so every adapter works, including when a framework re-creates the view), and disables WProofreader while the view is read-only. Commands `toggleWProofreader`, `openWProofreaderDialog` and `openWProofreaderSettings`; `createWProofreaderToolbarItems()` for the `@lexion-rte/ui` toolbar; `getWProofreader(view)`, `isWProofreaderEnabled(state)` and `loadWebSpellChecker()`. Options for self-hosted servers, CSP nonces and custom loading. Bring your own WebSpellChecker license. `@lexion-rte/ui` adds the `spellCheck` and `proofread` icons.

### Patch Changes

- Updated dependencies [70bbcd2]
- Updated dependencies [e0b92c6]
- Updated dependencies [81e3c49]
- Updated dependencies [db26cdf]
  - @lexion-rte/core@0.5.0
