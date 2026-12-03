# WProofreader with Lexion

Findings of a spike (December 2026) on running WebSpellChecker's WProofreader, the spelling and grammar checker, on a Lexion editor. WProofreader is a commercial service: you need your own WebSpellChecker license and service ID.

## Summary

WProofreader works with Lexion as it is: it needs no workaround, only an instance on the editor's ProseMirror view element. The `@lexion-rte/wproofreader` package does that for you (see Setup).

- It never changes the editor's content to show errors. Underlines are drawn in a mirror layer (`div.wsc-contenteditable-mirror`) outside the editable element.
- Accepted suggestions become ordinary ProseMirror transactions: one step each, marks kept (bold, italic, text color), the caret right after the replaced word, and one undo step per replacement.
- Typing, autocorrect, `setJSON()` and `destroy()` behave correctly, and no transaction is created while it only checks.
- It does not follow Lexion's read-only mode by itself: it needs `disable()` / `enable()`, which the package calls for you.
- Tested in Safari 27.2 (real Safari and WebKit), Chromium and Firefox.

## Setup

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

Mount the editor with any adapter. The extension loads the bundle once (in the browser only), starts an instance on each mounted view, destroys it with the view, and disables it while the view is read-only. It adds commands (`toggleWProofreader`, `openWProofreaderDialog`, `openWProofreaderSettings`) and toolbar buttons (`createWProofreaderToolbarItems()`). See the [package README](../packages/wproofreader/README.md) for every option.

### Without the package

```ts
import { LexionEditor } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { createLexionWebEditor } from "@lexion-rte/web";

const editor = new LexionEditor({ extensions: [StarterKit] });
const web = createLexionWebEditor({ element, editor });

// The bundle reads its configuration from this global; set it before the script loads.
window.WEBSPELLCHECKER_CONFIG = { autoSearch: false, serviceId: "your-service-id", lang: "en_US" };

const script = document.createElement("script");
script.src = "https://svc.webspellchecker.net/spellcheck31/wscbundle/wscbundle.js";
script.onload = () => {
  window.WEBSPELLCHECKER.init(
    { container: web.view.dom },
    (instance) => {
      proofreader = instance;
    },
    (error) => console.error(error)
  );
};
document.head.appendChild(script);

// Read-only: WProofreader keeps its underlines and menu unless it is disabled too.
const setReadOnly = (readOnly) => {
  web.setReadOnly(readOnly);
  readOnly ? proofreader?.disable() : proofreader?.enable();
};

// Before the view goes away:
proofreader?.destroy();
web.destroy();
```

- `container` is the ProseMirror view element (`web.view.dom`, or `editor.view.dom` once a view is mounted). No `appType` is needed.
- With the npm package `@webspellchecker/wproofreader-sdk-js`, call `WProofreaderSDK.init({ container: view.dom })` instead; it loads the same bundle.
- In framework adapters (React, Vue…), initialize it after the view is mounted and destroy it before the view unmounts. A view that is mounted again needs a new instance.
- Use `autoSearch: false` with an explicit `init`, so only the editor is checked, not every editable element on the page.
- Autocorrect is on by default: common typos (`Teh`, `quik`) are fixed as you type. Pass `autocorrect: false` (to the extension, or to `init`) to turn it off.

## What was tested

The cloud service, the default English dictionary, a Lexion editor with `StarterKit`, `TextStyle` and `Color`. The same 19 automated checks ran in each browser:

| Browser | Driver | Checks |
| --- | --- | --- |
| Safari 27.2 (macOS) | safaridriver (WebDriver), a real Safari window | 17 / 19: both misses are autocorrect fixing the test's typos before they could be replaced (see below) |
| WebKit 27.2 (Safari's engine) | Playwright, headed | 19 / 19 |
| Chromium 159 | Playwright | 19 / 19 |
| Firefox 159 | Playwright | 19 / 19 |

The `@lexion-rte/wproofreader` extension ran the same checks, with the read-only and destroy checks replaced by what it adds: read-only disables WProofreader by itself and editable brings the underlines back, `toggleWProofreader` turns checking off and on, destroying the view destroys WProofreader, and a remounted view gets a new instance that checks again. 20 / 20 in Chromium 159, Firefox 159 and WebKit 27.2.

| Case | Result |
| --- | --- |
| Errors in plain, bold, italic and colored text | All underlined; editor DOM and document unchanged; no transactions |
| Accepting a suggestion | One transaction with one step; marks kept; caret after the word |
| Undo after three replacements | Three undo steps, back to the original document exactly |
| Word split across marks (`<strong>misp</strong>eled`) | Replaced word takes the first part's marks (`<strong>misspelled</strong>`), as in CKEditor 5 |
| List item, blockquote | Replacements work |
| Grammar (`He go to school`) | Flagged and replaced (`He goes to school`) |
| Typing with checking on | Normal input transactions only; caret unaffected; new errors underlined |
| `setJSON()` (switching documents) | New content checked; replacements work |
| Read-only (`setReadOnly(true)`) | Underlines and the menu stay; accepting a suggestion changes nothing (document and DOM stay in sync). `disable()` hides them, `enable()` brings them back |
| Autocorrect while typing (Safari) | `Teh quik` becomes `The quick`; each correction is one step and undoes on its own; `autocorrect: false` turns it off |
| `applyAllSuggestions()` | Every replacement applied with marks kept; one undo step each |
| 300-paragraph document | No transactions from checking; underlines appear progressively |
| `destroy()` | Mirror, menus, badge and the `data-wsc-instance` attribute removed; editing unaffected |
| Console | No errors (Firefox logs font warnings from WebSpellChecker's own icon font) |

Autocorrect only fired in real Safari, where WebDriver sends native key events; Playwright's synthetic typing does not trigger it. Expect it in every browser for real users.

## How replacements are applied

WProofreader first fires a cancelable `customInsertText` event on the container (with the replacement in `event.detail.text`, and the problem word selected in the DOM). If nothing cancels it, it changes the text node in place and fires an `input` event (`inputType: "insertText"`). There is no `beforeinput`. ProseMirror's DOM observer reads that change and turns it into a transaction, which is why marks and history behave like typing.

An integration that wants to apply replacements itself (for example to group them, or to tag the transaction) can listen to `customInsertText`, call `preventDefault()`, map the DOM selection to ProseMirror positions (`view.posAtDOM`) and dispatch its own transaction. The spike found no need to.

## Not covered

- Mobile browsers (iOS Safari, Android Chrome) and IME input (Chinese, Japanese, Korean).
- Windows and Linux builds of the browsers above.
- Keyboard access to WProofreader's own menus and dialog ("Proofread in dialog"), and how screen readers announce them. They are WebSpellChecker's UI, not Lexion's.
- The self-hosted WebSpellChecker server.
- Content Security Policy: the page must allow scripts from and connections to `svc.webspellchecker.net` (or your own server). Electron apps need the same in their CSP.
- Privacy: with the cloud service, the text being checked is sent to WebSpellChecker. For sensitive content (for example medical reports), check that this is allowed, or use the self-hosted server.

## Why a package

The setup without the package is short, and needs no workaround. What the package adds is the lifecycle every integration has to get right: loading the bundle once and only in the browser, starting an instance after each view is mounted (including when a framework re-creates it, for example on a Vue `key` change), destroying it before the view goes away, keeping it disabled while the view is read-only, one instance per view when a page has several editors, and commands and toolbar buttons. It works through a ProseMirror plugin view, so it is the same in every adapter.
