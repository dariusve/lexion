---
"@lexion-rte/starter-kit": minor
---

Code blocks (#15): `CodeBlock` gets a `language` attribute (`<pre><code class="language-x">`, validated by `normalizeCodeLanguage`), `toggleCodeBlock({ language })`, `setCodeBlockLanguage`, `Tab` / `Shift-Tab` line indentation (`tabSize`), and exits on triple Enter and on ArrowDown at the end of the document. New opt-in `CodeBlockHighlight` highlights code blocks through decorations with any highlighter (`createLowlightHighlighter` for lowlight; async highlighters such as Shiki via `refreshCodeHighlighting`). Code block JSON now includes `attrs: { language }`; documents without it still load.
