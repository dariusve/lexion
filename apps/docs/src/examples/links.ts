import { StarterKit } from "@lexion-rte/starter-kit";

import { createDemo, doc, p, type Demo } from "./demo.js";

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [
      StarterKit.configure({ link: { autolink: true, linkOnPaste: true, openOnClick: false } })
    ],
    doc: doc(
      p(
        "Type a URL followed by a space, e.g. https://lexion.app — or paste one over selected text."
      )
    )
  });
  demo.button("Link selection", () => {
    demo.editor.commands.setLink({ href: "https://prosemirror.net" });
  });
  demo.button("Unlink", () => demo.editor.commands.unsetLink());
  demo.button("Try javascript: (refused)", () => {
    const accepted = demo.editor.commands.setLink({ href: "javascript:alert(1)" });
    window.alert(accepted ? "accepted" : "refused: unsafe href");
  });
  return demo;
};
