# Clipboard fixtures

Synthetic `text/html` clipboard content in the format desktop and web spreadsheets write, used by `tests/starter-kit/spreadsheet-paste.test.ts`. They contain no real data. They are kept byte for byte (`.prettierignore`): attribute quoting, `<style>` class rules and whitespace are part of what is tested.

- `desktop-spreadsheet.html`: a full HTML document with `<style>` class rules (`.xl65`), `x:num` / `x:fmla` attributes, `.5pt` borders in `windowtext`, and `StartFragment` comments.
- `web-spreadsheet.html`: the `<google-sheets-html-origin>` wrapper, a `width:0px` table with `table-layout:fixed`, inline cell styles and `data-sheets-*` attributes.
