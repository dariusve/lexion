---
"@lexion-rte/starter-kit": minor
"@lexion-rte/web": patch
---

`Video` and `Audio` in the new `@lexion-rte/starter-kit/media` entry. `Video` embeds YouTube and Vimeo videos from page or embed URLs: hosts outside the allowlist (`providers`) are refused, every `src` is rewritten to the provider's embed URL, and embeds are privacy-enhanced by default (no-cookie YouTube, Vimeo `dnt=1`). `Audio` is an `<audio controls>` player with a relative or `http(s):` `src`. Commands `setVideo` and `setAudio`; `getVideoEmbedUrl(src)` checks and converts a URL. The web stylesheet sizes videos to the editor width.
