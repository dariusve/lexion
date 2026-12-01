import { StarterKit } from "@lexion-rte/starter-kit";
import {
  BubbleMenu,
  FloatingMenu,
  createLexionToolbar,
  createStarterKitToolbarItems
} from "@lexion-rte/ui";

import { createDemo, doc, p, type Demo } from "./demo.js";

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [StarterKit],
    doc: doc(
      p("Select text to see the bubble menu."),
      p(""),
      p("Empty lines show the floating menu.")
    )
  });
  const bubble = document.createElement("div");
  const bubbleToolbar = createLexionToolbar({
    element: bubble,
    editor: demo.editor,
    items: createStarterKitToolbarItems({ withLabels: false }).filter((item) =>
      ["bold", "italic", "strike", "code", "set-link"].includes(item.id)
    )
  });
  const floating = document.createElement("div");
  const floatingToolbar = createLexionToolbar({
    element: floating,
    editor: demo.editor,
    items: createStarterKitToolbarItems().filter((item) =>
      ["heading-1", "heading-2", "bullet-list", "code-block"].includes(item.id)
    )
  });
  demo.editor.use(BubbleMenu.configure({ element: bubble }));
  demo.editor.use(FloatingMenu.configure({ element: floating }));
  demo.onDestroy(() => {
    demo.editor.removeExtension("bubbleMenu");
    demo.editor.removeExtension("floatingMenu");
    bubbleToolbar.destroy();
    floatingToolbar.destroy();
  });
  return demo;
};
