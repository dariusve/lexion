import { CharacterCount, Focus, StarterKit, Typography } from "@lexion-rte/starter-kit";
import { DragHandle, injectLexionDragHandleStyles } from "@lexion-rte/ui";

import { createDemo, doc, p, type Demo } from "./demo.js";

export const mount = (host: HTMLElement): Demo => {
  injectLexionDragHandleStyles();
  const demo = createDemo(host, {
    extensions: [
      StarterKit,
      CharacterCount.configure({ limit: 400 }),
      Typography,
      Focus.configure({ mode: "shallowest" }),
      DragHandle
    ],
    doc: doc(
      p("Typography: type -- or ... or (c) or 1/2 and a space."),
      p("Focus: the block with the cursor gets .has-focus (dimmed others below)."),
      p("Drag handle: hover a block and drag the handle on its left."),
      p("Character count: see the status bar; the limit is 400.")
    )
  });
  demo.controller.view.dom.classList.add("focus-mode");
  return demo;
};
