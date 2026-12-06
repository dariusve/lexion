import { Emoji, Ruby, StarterKit } from "@lexion-rte/starter-kit";
import { Mathematics, type MathRenderer } from "@lexion-rte/starter-kit/mathematics";
import { Audio, Video } from "@lexion-rte/starter-kit/media";
import { createEmojiMenu } from "@lexion-rte/ui";

import { createDemo, doc, p, type Demo } from "./demo.js";

/**
 * A stand-in for a real LaTeX renderer such as KaTeX
 * (`katex.render(latex, element, { displayMode })`): it shows the source in italics.
 */
const render: MathRenderer = (latex, element, { displayMode }) => {
  const output = document.createElement(displayMode ? "div" : "em");
  output.className = "demo-math";
  output.textContent = latex;
  element.appendChild(output);
};

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [
      StarterKit,
      Mathematics.configure({ render }),
      Video,
      Audio,
      Ruby,
      Emoji.configure({
        emojis: () => import("@lexion-rte/starter-kit/emoji").then((module) => module.emojis),
        render: createEmojiMenu()
      })
    ],
    doc: doc(
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Inline math " },
          { type: "inline_math", attrs: { latex: "E = mc^2" } },
          { type: "text", text: ": double-click it, or type $a+b$ to add one." }
        ]
      },
      { type: "block_math", attrs: { latex: "\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}" } },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Ruby: " },
          {
            type: "ruby",
            attrs: {
              pairs: [
                { base: "漢", text: "かん" },
                { base: "字", text: "じ" }
              ]
            }
          },
          { type: "text", text: ". Emoji: type :tada or :fire: here." }
        ]
      },
      { type: "video", attrs: { src: "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ" } },
      p("The first click on the video selects it; the next ones reach the player.")
    )
  });
  demo.button("Add formula", () => {
    demo.editor.commands.insertBlockMath("x^2");
  });
  return demo;
};
