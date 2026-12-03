import { describe, expect, test } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";

import { LexionEditor, type LexionExtension } from "@lexion-rte/core";
import { StarterKit, getImagePlacement, getSelectedImage } from "@lexion-rte/starter-kit";
import { fromHTML } from "@lexion-rte/tools";

const kit = (figure = true): LexionExtension[] => [
  StarterKit.configure({ image: { figure }, trailingNode: false })
];

const setup = (html: string, figure = true): LexionEditor => {
  const editor = new LexionEditor({ extensions: kit(figure) });
  fromHTML(editor, html);
  return editor;
};

const posOf = (editor: LexionEditor, type: string): number => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.type.name === type) found = pos;
  });
  if (found < 0) throw new Error(`No ${type}`);
  return found;
};

const selectNode = (editor: LexionEditor, type: string): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, posOf(editor, type)))
  );
};

const shape = (editor: LexionEditor): string[] => {
  const out: string[] = [];
  editor.state.doc.forEach((node) => {
    const inner: string[] = [];
    node.forEach((child) =>
      inner.push(child.isText ? JSON.stringify(child.text) : child.type.name)
    );
    out.push(`${node.type.name}(${inner.join(",")})`);
  });
  return out;
};

describe("setImageStyle", () => {
  test("turns an inline image into a styled figure, splitting its paragraph", () => {
    const editor = setup('<p>before <img src="/a.png" alt="A"> after</p>');
    selectNode(editor, "image");
    expect(getImagePlacement(editor.state)).toBe("inline");
    expect(editor.execute("setImageStyle", "alignLeft")).toBe(true);
    expect(shape(editor)).toEqual([
      'paragraph("before ")',
      "image_figure(image_figure_image)",
      'paragraph(" after")'
    ]);
    expect(getImagePlacement(editor.state)).toBe("alignLeft");
    expect(getSelectedImage(editor.state)?.attrs).toMatchObject({ src: "/a.png", alt: "A" });
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    editor.destroy();
  });

  test("an image alone in its paragraph replaces the paragraph", () => {
    const editor = setup('<p><img src="/a.png"></p>');
    selectNode(editor, "image");
    expect(editor.execute("setImageStyle", null)).toBe(true);
    expect(shape(editor)).toEqual(["image_figure(image_figure_image)"]);
    expect(getImagePlacement(editor.state)).toBeNull();
    editor.destroy();
  });

  test("changes the style of a figure and turns it back into an inline image", () => {
    const editor = setup(
      '<figure class="image"><img src="/a.png" alt="A"><figcaption>Cap</figcaption></figure>'
    );
    selectNode(editor, "image_figure");
    expect(getSelectedImage(editor.state)?.hasCaption).toBe(true);
    expect(editor.execute("setImageStyle", "alignRight")).toBe(true);
    expect(getImagePlacement(editor.state)).toBe("alignRight");

    expect(editor.execute("setImageStyle", "inline")).toBe(true);
    expect(shape(editor)).toEqual(["paragraph(image)"]);
    expect(getSelectedImage(editor.state)?.attrs).toMatchObject({ src: "/a.png", alt: "A" });
    expect(getImagePlacement(editor.state)).toBe("inline");
    editor.destroy();
  });

  test("works with the cursor in a caption", () => {
    const editor = setup(
      '<figure class="image"><img src="/a.png"><figcaption>Cap</figcaption></figure>'
    );
    editor.dispatchTransaction(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, posOf(editor, "image_caption") + 2)
      )
    );
    expect(editor.execute("setImageStyle", "blockRight")).toBe(true);
    expect(getImagePlacement(editor.state)).toBe("blockRight");
    editor.destroy();
  });

  test("refuses unknown styles, no image, and figures without the figure nodes", () => {
    const editor = setup('<p>x <img src="/a.png"></p>');
    selectNode(editor, "image");
    expect(editor.can("setImageStyle", "sideways" as never)).toBe(false);
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1))
    );
    expect(editor.can("setImageStyle", null)).toBe(false);
    editor.destroy();

    const inlineOnly = setup('<p>x <img src="/a.png"></p>', false);
    selectNode(inlineOnly, "image");
    expect(inlineOnly.can("setImageStyle", "inline")).toBe(true);
    expect(inlineOnly.can("setImageStyle", "alignLeft")).toBe(false);
    inlineOnly.destroy();
  });
});

describe("setImageAttributes", () => {
  test("sets the alt text of an inline image and keeps it selected", () => {
    const editor = setup('<p>x <img src="/a.png"></p>', false);
    selectNode(editor, "image");
    expect(editor.execute("setImageAttributes", { alt: "Chart" })).toBe(true);
    expect(getSelectedImage(editor.state)?.attrs["alt"]).toBe("Chart");
    editor.destroy();
  });

  test("sets the alt text of a figure image; null removes it", () => {
    const editor = setup('<figure class="image"><img src="/a.png" alt="Old"></figure>');
    selectNode(editor, "image_figure");
    expect(editor.execute("setImageAttributes", { alt: "New", title: "T" })).toBe(true);
    expect(getSelectedImage(editor.state)?.attrs).toMatchObject({ alt: "New", title: "T" });
    expect(editor.execute("setImageAttributes", { alt: null })).toBe(true);
    expect(getSelectedImage(editor.state)?.attrs["alt"]).toBeNull();
    editor.destroy();
  });

  test("refuses other attributes and non-string values", () => {
    const editor = setup('<p>x <img src="/a.png"></p>', false);
    selectNode(editor, "image");
    expect(editor.can("setImageAttributes", { src: "javascript:x" } as never)).toBe(false);
    expect(editor.can("setImageAttributes", { alt: 3 } as never)).toBe(false);
    expect(editor.can("setImageAttributes", {})).toBe(false);
    editor.destroy();
  });
});
