import {
  CommentMark,
  Details,
  InvisibleCharacters,
  StarterKit,
  TableOfContents,
  UniqueId
} from "@lexion-rte/starter-kit";
import {
  createInvisibleCharactersToolbarItem,
  createStarterKitToolbarItems,
  createTableOfContents
} from "@lexion-rte/ui";

import { createDemo, doc, p, type Demo } from "./demo.js";

const heading = (level: number, text: string) => ({
  type: "heading",
  attrs: { level },
  content: [{ type: "text", text }]
});

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [
      StarterKit,
      UniqueId.configure({ types: ["heading"] }),
      TableOfContents,
      Details,
      InvisibleCharacters.configure({ visible: false }),
      CommentMark
    ],
    toolbar: [...createStarterKitToolbarItems(), createInvisibleCharactersToolbarItem()],
    doc: doc(
      heading(1, "Project notes"),
      p("The outline on the side follows the headings. Click one to jump there."),
      heading(2, "Collapsible section"),
      {
        type: "details",
        attrs: { open: true },
        content: [
          { type: "details_summary", content: [{ type: "text", text: "Click the arrow" }] },
          {
            type: "details_content",
            content: [p("This text hides when the section is closed.")]
          }
        ]
      },
      heading(2, "Comments"),
      p("Select some text and press Add comment. The comment is only an id on the text."),
      heading(3, "Invisible characters"),
      p("The pilcrow button shows spaces, line breaks and paragraph ends.")
    )
  });

  const outline = document.createElement("aside");
  outline.className = "demo-outline";
  host.insertBefore(outline, host.firstChild);
  const toc = createTableOfContents({ element: outline, editor: demo.editor });
  demo.onDestroy(() => toc.destroy());

  let next = 1;
  demo.button("Add comment", () => {
    demo.editor.commands.setComment(`comment-${next++}`);
  });
  demo.button("Add section", () => {
    demo.editor.commands.setDetails();
  });
  return demo;
};
