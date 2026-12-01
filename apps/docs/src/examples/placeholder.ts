import { Placeholder, StarterKit } from "@lexion-rte/starter-kit";

import { createDemo, doc, p, type Demo } from "./demo.js";

export const mount = (host: HTMLElement): Demo =>
  createDemo(host, {
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === "heading" ? "What's the title?" : "Write something…",
        includeChildren: true
      })
    ],
    doc: doc({ type: "heading", attrs: { level: 1 }, content: [] }, p(""))
  });
