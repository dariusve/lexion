---
"@lexion-rte/core": patch
---

`beforePaste` hooks that return synchronously no longer delay the paste. When no hook changes the content, ProseMirror pastes as usual; the paste waits only once a hook returns a promise. Partial clipboard objects (synthetic events) are tolerated.
