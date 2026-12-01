import { StarterKit } from "@lexion-rte/starter-kit";
import { createStarterKitToolbarItems } from "@lexion-rte/ui";

import { createDemo, doc, p, type Demo } from "./demo.js";

export const mount = (host: HTMLElement): Demo =>
  createDemo(host, {
    extensions: [StarterKit],
    toolbar: createStarterKitToolbarItems({ withLabels: false }),
    outputs: ["json", "html", "markdown"],
    doc: doc(
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Starter kit" }] },
      p("Type Markdown shortcuts: # heading, > quote, - list, 1. list, ``` code, --- rule."),
      p("Shortcuts: Mod-b bold, Mod-i italic, Mod-z undo.")
    )
  });
