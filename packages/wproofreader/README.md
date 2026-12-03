![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/wproofreader

Spelling and grammar checking with WebSpellChecker's [WProofreader](https://webspellchecker.com/wsc-proofreader/), as one Lexion extension. WProofreader is a commercial service: you need your own WebSpellChecker license and service ID (or a self-hosted server). This package is MIT.

The extension:

- loads WebSpellChecker's bundle once per page, in the browser only (server rendering is safe);
- starts a WProofreader instance on every view of the editor when it is mounted, and destroys it with the view, so React, Vue, Vue 2, Angular, Svelte, Solid, Astro, Next, Nuxt and plain `@lexion-rte/web` need no extra code, including when a framework re-creates the view;
- disables WProofreader while the view is read-only (WebSpellChecker does not follow `contenteditable` itself);
- adds the `toggleWProofreader`, `openWProofreaderDialog` and `openWProofreaderSettings` commands, and toolbar buttons for `@lexion-rte/ui`.

WProofreader never changes the editor's content to show errors, and accepted suggestions become ordinary transactions (marks kept, one undo step each). See [WProofreader with Lexion](../../docs/WPROOFREADER.md) for the test results.

## Install

```bash
pnpm add @lexion-rte/wproofreader
```

## Usage

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { WProofreader } from "@lexion-rte/wproofreader";

const editor = new LexionEditor({
  extensions: [
    StarterKit,
    WProofreader.configure({ serviceId: "your-service-id", lang: "en_US", autocorrect: false })
  ]
});
```

Mount the editor with any adapter, as usual. That is all.

## Options

| Option | Default | |
| --- | --- | --- |
| `serviceId` | | Your WebSpellChecker service ID (cloud service) |
| `serviceProtocol`, `serviceHost`, `servicePort`, `servicePath` | | Self-hosted server |
| `bundleUrl` | the cloud bundle | The bundle's URL; for a self-hosted server, its own `…/wscbundle/wscbundle.js` |
| `lang` | the service's | `"en_US"`, `"en_GB"`, `"de_DE"`, `"es_ES"`… |
| `autocorrect` | `true` (WebSpellChecker's) | Fix common typos while typing |
| `autocomplete`, `enableGrammar`, `enableBadgeButton`, `theme` | WebSpellChecker's | |
| `initOptions` | | Any other option of `WEBSPELLCHECKER.init()`, passed as is |
| `config` | | Any other key of `window.WEBSPELLCHECKER_CONFIG` (`autoSearch` is always `false`) |
| `enabled` | `true` | Start with checking on |
| `disableWhenReadOnly` | `true` | Disable WProofreader while the view is read-only |
| `nonce` | | Nonce for the `<script>` element (Content Security Policy) |
| `load` | adds a `<script>` | Load WebSpellChecker yourself; must resolve to `WEBSPELLCHECKER` |
| `onReady(instance, view)` | | Each instance, once ready |
| `onError(error)` | `console.error` | The bundle could not be loaded, or WProofreader failed to start |

The service settings (`serviceId`, `serviceHost`…, `config`) are read by the bundle once, when it loads: every editor on the page shares them. `lang`, `autocorrect` and the other instance options can differ per editor.

## Commands

```ts
editor.commands.toggleWProofreader(); // off and on
editor.commands.toggleWProofreader(false); // off
editor.commands.openWProofreaderDialog(); // "Proofread in dialog"
editor.commands.openWProofreaderSettings();
```

The dialog and settings commands return `false` (and `editor.can()` is `false`) until WProofreader is ready, and while checking is off or the view is read-only. Turning checking off and on is not added to the undo history.

`getWProofreader(editor.view)` returns the instance for a view (for its other methods, such as `applyAllSuggestions()` or `setLang()`), and `isWProofreaderEnabled(editor.state)` tells whether checking is on.

## Toolbar

```ts
import { createLexionToolbar, createStarterKitToolbarItems } from "@lexion-rte/ui";
import { createWProofreaderToolbarItems } from "@lexion-rte/wproofreader";

createLexionToolbar({
  element,
  editor,
  items: [...createStarterKitToolbarItems(), ...createWProofreaderToolbarItems()]
});
```

Three buttons: spell checking on and off (pressed while on), "Proofread in dialog" and settings. Choose them with `items: ["toggle", "dialog"]`, rename them with `labels`, and show labels next to the icons with `withLabels: true`.

## Before going live

- Content Security Policy: allow scripts from and connections to `svc.webspellchecker.net` (or your own server).
- Privacy: with the cloud service, the text being checked is sent to WebSpellChecker. For sensitive content, check that this is allowed, or use the self-hosted server.
- Mobile browsers and IME input were not part of the tests.
