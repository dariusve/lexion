# WProofreader with Lexion

Findings of a spike (December 2026) on running WebSpellChecker's WProofreader, the spelling and grammar checker, on a Lexion editor. WProofreader is a commercial service: you need your own WebSpellChecker license and service ID.

## Summary

WProofreader works with Lexion as it is, with no adapter: initialize it on the editor's ProseMirror view element.

- It never changes the editor's content to show errors. Underlines are drawn in a mirror layer (`div.wsc-contenteditable-mirror`) outside the editable element.
- Accepted suggestions become ordinary ProseMirror transactions: one step each, marks kept (bold, italic, text color), the caret right after the replaced word, and one undo step per replacement.
- Typing, `setJSON()`, read-only mode and `destroy()` behave correctly, and no transaction is created while it only checks.

## Setup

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

// Before the view goes away:
proofreader?.destroy();
web.destroy();
```

- `container` is the ProseMirror view element (`web.view.dom`, or `editor.view.dom` once a view is mounted). No `appType` is needed.
- With the npm package `@webspellchecker/wproofreader-sdk-js`, call `WProofreaderSDK.init({ container: view.dom })` instead; it loads the same bundle.
- In framework adapters (React, Vue…), initialize it after the view is mounted and destroy it before the view unmounts. A view that is mounted again needs a new instance.
- Use `autoSearch: false` with an explicit `init`, so only the editor is checked, not every editable element on the page.

## What was tested

Chromium (Playwright), the cloud service, the default English dictionary, a Lexion editor with `StarterKit`, `TextStyle` and `Color`.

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
| Read-only (`setReadOnly(true)`) | Underlines and the menu go away on their own |
| `applyAllSuggestions()` | Every replacement applied with marks kept; one undo step each |
| 300-paragraph document | No transactions from checking; underlines appear progressively |
| `destroy()` | Mirror, menus, badge and the `data-wsc-instance` attribute removed; editing unaffected |
| Console | No errors or warnings |

## How replacements are applied

WProofreader first fires a cancelable `customInsertText` event on the container (with the replacement in `event.detail.text`, and the problem word selected in the DOM). If nothing cancels it, it changes the text node in place and fires an `input` event (`inputType: "insertText"`). There is no `beforeinput`. ProseMirror's DOM observer reads that change and turns it into a transaction, which is why marks and history behave like typing.

An integration that wants to apply replacements itself (for example to group them, or to tag the transaction) can listen to `customInsertText`, call `preventDefault()`, map the DOM selection to ProseMirror positions (`view.posAtDOM`) and dispatch its own transaction. The spike found no need to.

## Not covered

- Firefox, Safari, mobile browsers and IME input.
- Keyboard access to WProofreader's own menus and dialog ("Proofread in dialog"), and how screen readers announce them. They are WebSpellChecker's UI, not Lexion's.
- The self-hosted WebSpellChecker server.
- Content Security Policy: the page must allow scripts from and connections to `svc.webspellchecker.net` (or your own server). Electron apps need the same in their CSP.
- Privacy: with the cloud service, the text being checked is sent to WebSpellChecker. For sensitive content (for example medical reports), check that this is allowed, or use the self-hosted server.

## Should Lexion ship an adapter?

Not for correctness: the setup above is a few lines and needs no workaround. A small `@lexion-rte/wproofreader` package would only be a convenience: creating and destroying the instance with the view in each framework adapter, typed options, and enable / disable commands. WebSpellChecker's own Tiptap extension (`@webspellchecker/wproofreader-tiptap`) is exactly that: it calls `init({ container: view.dom })` and wraps `enable`, `disable` and `destroy`.
