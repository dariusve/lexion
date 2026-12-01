import { StarterKit, TaskItem, TaskList } from "@lexion-rte/starter-kit";
import { fromMarkdown, toMarkdown } from "@lexion-rte/tools/markdown";

import { createDemo, type Demo } from "./demo.js";

const initial = `# Markdown

Edit **here** or in the editor. Both stay in sync.

- [x] tables, task lists, ~~strike~~
- [ ] \`code\` and [links](https://lexion.app)

\`\`\`ts
const markdown = toMarkdown(editor);
\`\`\``;

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [StarterKit, TaskList, TaskItem],
    outputs: ["markdown", "json"]
  });
  const textarea = document.createElement("textarea");
  textarea.className = "demo-textarea";
  textarea.setAttribute("aria-label", "Markdown source");
  textarea.value = initial;
  demo.controls.appendChild(textarea);
  fromMarkdown(demo.editor, initial);
  textarea.addEventListener("input", () => fromMarkdown(demo.editor, textarea.value));
  const unsubscribe = demo.editor.subscribe((event) => {
    if (event.source === "transaction" && document.activeElement !== textarea) {
      textarea.value = toMarkdown(demo.editor);
    }
  });
  demo.onDestroy(unsubscribe);
  return demo;
};
