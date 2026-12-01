import {
  Color,
  FontFamily,
  FontSize,
  Highlight,
  StarterKit,
  Subscript,
  Superscript,
  TextAlign,
  TextStyle
} from "@lexion-rte/starter-kit";

import { createDemo, doc, p, type Demo } from "./demo.js";

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      Highlight.configure({ multicolor: true }),
      Subscript,
      Superscript,
      TextAlign
    ],
    doc: doc(p("Select some text, then use the buttons. Type ==highlight== too."))
  });
  const { commands } = demo.editor;
  demo.button("Red", () => commands.setColor("#dc2626"));
  demo.button("Serif", () => commands.setFontFamily("Georgia, serif"));
  demo.button("20px", () => commands.setFontSize("20px"));
  demo.button("Highlight", () => commands.toggleHighlight({ color: "#fef08a" }));
  demo.button("x²", () => commands.toggleSuperscript());
  demo.button("x₂", () => commands.toggleSubscript());
  demo.button("Center", () => commands.setTextAlign("center"));
  demo.button("Clear", () =>
    demo.editor.chain().unsetColor().unsetFontFamily().unsetFontSize().unsetHighlight().run()
  );
  return demo;
};
