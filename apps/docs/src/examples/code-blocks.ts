// a11y-light: highlight colors with WCAG AA contrast.
import "highlight.js/styles/a11y-light.css";
import { common, createLowlight } from "lowlight";
import { CodeBlockHighlight, StarterKit, createLowlightHighlighter } from "@lexion-rte/starter-kit";

import { createDemo, doc, type Demo } from "./demo.js";

const lowlight = createLowlight(common);

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [
      StarterKit,
      CodeBlockHighlight.configure({ highlighter: createLowlightHighlighter(lowlight) })
    ],
    outputs: ["html", "markdown"],
    doc: doc({
      type: "code_block",
      attrs: { language: "ts" },
      content: [
        {
          type: "text",
          text: "const editor = new LexionEditor({\n  extensions: [StarterKit]\n});\neditor.commands.toggleBold(); // Tab indents"
        }
      ]
    })
  });
  for (const language of ["ts", "python", "css", "json"]) {
    demo.button(language, () => demo.editor.commands.setCodeBlockLanguage(language));
  }
  return demo;
};
