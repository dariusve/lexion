import { describe, expect, test } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";

import { LexionEditor, composeSchema, type LexionExtension } from "@lexion-rte/core";
import {
  StarterKit,
  imageDimensionsOf,
  imageNodeSpec,
  type ImageOptions
} from "@lexion-rte/starter-kit";
import { fromHTML, generateHTML } from "@lexion-rte/tools";
import { compareHTML, formatHTMLDifferences } from "@lexion-rte/tools/compare";
import { generateJSON } from "@lexion-rte/tools/server";

const png = "data:image/png;base64,iVBORw0KGgo=";

const kit = (image: Partial<ImageOptions> = {}): LexionExtension[] => [
  StarterKit.configure({
    image: { allowBase64: true, dimensions: true, figure: true, ...image },
    trailingNode: false
  })
];

const roundTrip = (html: string, extensions = kit()): string =>
  generateHTML(generateJSON(html, extensions), extensions);

const expectEquivalent = (actual: string, expected: string): void => {
  const result = compareHTML(expected, actual);
  expect(result.equal, `${formatHTMLDifferences(result)}\n${actual}`).toBe(true);
};

interface Tree {
  readonly type: string;
  readonly attrs?: Record<string, unknown>;
  readonly content?: readonly Tree[];
}
const parse = (html: string, extensions = kit()): Tree =>
  generateJSON(html, extensions) as unknown as Tree;

describe("image dimensions (inline)", () => {
  test("off by default: the default schema keeps the shared image spec", () => {
    expect(composeSchema([StarterKit]).nodes["image"]?.spec).toBe(imageNodeSpec);
    expect(roundTrip(`<p><img src="a.png" width="16" height="16"></p>`, [StarterKit])).toBe(
      `<p><img src="a.png"></p>`
    );
  });

  test("round-trip width, height, aspect-ratio and resized size", () => {
    for (const html of [
      `<p>Inline <img src="${png}" alt="icon" width="16" height="16"> text.</p>`,
      `<p><img class="image_resized" style="aspect-ratio:200/100;width:50px;" src="a.png" width="200" height="100"></p>`,
      `<p><img class="image_resized" style="height:20%;" src="a.png"></p>`
    ]) {
      expectEquivalent(roundTrip(html), html);
    }
  });

  test("drops invalid sizes", () => {
    expect(
      parse(
        `<p><img src="a.png" width="10%" height="-1" style="aspect-ratio:url(x);width:expression(1);height:-5px"></p>`
      ).content?.[0]?.content?.[0]?.attrs
    ).toMatchObject({
      width: null,
      height: null,
      aspectRatio: null,
      resizedWidth: null,
      resizedHeight: null
    });
    expect(
      imageDimensionsOf({ width: " 12 ", aspectRatio: "4 / 3", resizedWidth: "calc(1px)" })
    ).toEqual({
      width: "12",
      height: null,
      aspectRatio: "4 / 3",
      resizedWidth: null,
      resizedHeight: null
    });
  });

  test("invalid stored values are not written", () => {
    const extensions = kit();
    const html = generateHTML(
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "image",
                attrs: { src: "a.png", width: "1;x", resizedWidth: "1px;color:red" }
              }
            ]
          }
        ]
      },
      extensions
    );
    expect(html).toBe(`<p><img src="a.png"></p>`);
  });
});

describe("image figures", () => {
  test("round-trip caption, width and every image style", () => {
    for (const name of [
      "image-style-side",
      "image-style-align-left",
      "image-style-align-right",
      "image-style-align-center",
      "image-style-block-align-left",
      "image-style-block-align-right"
    ]) {
      const html = `<figure class="image image_resized ${name}" style="width:30%;"><img style="aspect-ratio:200/100;" src="${png}" alt="A" width="200" height="100"><figcaption>Figure <strong>1</strong>.</figcaption></figure>`;
      expectEquivalent(roundTrip(html), html);
    }
    const plain = `<figure class="image"><img src="a.png" alt="Plain"></figure>`;
    expect(roundTrip(plain)).toBe(plain);
  });

  test("the JSON holds the figure, its image and caption", () => {
    const json = parse(
      `<figure class="image image-style-side unknown" style="width:40%"><img src="a.png" alt="x" title="t"><figcaption>Cap</figcaption></figure>`
    );
    expect(json.content?.[0]).toMatchObject({
      type: "image_figure",
      attrs: { width: "40%", imageStyle: "side" },
      content: [
        {
          type: "image_figure_image",
          attrs: { src: "a.png", alt: "x", title: "t", width: null, height: null }
        },
        { type: "image_caption", content: [{ type: "text", text: "Cap" }] }
      ]
    });
  });

  test("unknown classes and invalid widths are dropped", () => {
    expect(
      roundTrip(
        `<figure class="image evil image-style-nope" style="width:url(x);float:left"><img src="a.png"></figure>`
      )
    ).toBe(`<figure class="image"><img src="a.png"></figure>`);
  });

  test("unsafe sources do not make a figure", () => {
    expect(
      parse(
        `<figure class="image"><img src="javascript:alert(1)"><figcaption>x</figcaption></figure>`
      ).content?.map((node) => node.type)
    ).toEqual(["paragraph"]);
    expect(
      parse(
        `<figure class="image"><img src="${png}"></figure>`,
        kit({ allowBase64: false })
      ).content?.map((node) => node.type)
    ).not.toContain("image_figure");
  });

  test("off by default: figures are not in the schema", () => {
    const schema = composeSchema([StarterKit]);
    expect(schema.nodes["image_figure"]).toBeUndefined();
    expect(schema.nodes["image_caption"]).toBeUndefined();
    expect(
      parse(`<figure class="image"><img src="a.png"><figcaption>Cap</figcaption></figure>`, [
        StarterKit
      ]).content?.[0]?.type
    ).toBe("paragraph");
  });

  test("figcaption outside an image figure is not a caption", () => {
    expect(parse(`<figure><figcaption>Loose</figcaption></figure>`).content?.[0]?.type).toBe(
      "paragraph"
    );
  });

  test("a linked image keeps its figure", () => {
    expect(
      parse(`<figure class="image"><a href="https://x.test"><img src="a.png"></a></figure>`)
        .content?.[0]?.type
    ).toBe("image_figure");
  });
});

describe("image figure commands", () => {
  const editorWith = (html: string): LexionEditor => {
    const editor = new LexionEditor({ extensions: kit() });
    fromHTML(editor, html);
    return editor;
  };
  const html = (editor: LexionEditor): string => generateHTML(editor.getJSON(), kit());
  const selectFigure = (editor: LexionEditor, pos = 0): void => {
    editor.dispatchTransaction(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos))
    );
  };

  test("insertImageFigure inserts a block figure with a safe src only", () => {
    const editor = editorWith("<p>x</p>");
    expect(editor.execute("insertImageFigure", { src: "javascript:x" })).toBe(false);
    expect(editor.execute("insertImageFigure", { src: "b.png", alt: "B" })).toBe(true);
    expect(html(editor)).toContain(`<figure class="image"><img src="b.png" alt="B"></figure>`);
  });

  test("toggleImageCaption adds an empty caption with the cursor in it, then removes it", () => {
    const editor = editorWith(`<figure class="image"><img src="a.png"></figure>`);
    selectFigure(editor);
    expect(editor.execute("toggleImageCaption")).toBe(true);
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.selection.$from.parent.type.name).toBe("image_caption");
    editor.dispatchTransaction(editor.state.tr.insertText("New"));
    expect(html(editor)).toBe(
      `<figure class="image"><img src="a.png"><figcaption>New</figcaption></figure>`
    );
    expect(editor.execute("toggleImageCaption")).toBe(true);
    expect(html(editor)).toBe(`<figure class="image"><img src="a.png"></figure>`);
  });

  test("toggleImageCaption needs an image figure", () => {
    const editor = editorWith("<p>x</p>");
    expect(editor.execute("toggleImageCaption")).toBe(false);
  });

  test("setImageFigureAttribute sets and clears width and style", () => {
    const editor = editorWith(`<figure class="image"><img src="a.png"></figure>`);
    // The image inside the figure is selected.
    selectFigure(editor, 1);
    expect(editor.execute("setImageFigureAttribute", "width", "25%")).toBe(true);
    expect(editor.execute("setImageFigureAttribute", "imageStyle", "alignRight")).toBe(true);
    expect(html(editor)).toBe(
      `<figure class="image image_resized image-style-align-right" style="width: 25%"><img src="a.png"></figure>`
    );
    expect(editor.execute("setImageFigureAttribute", "width", "1px;color:red")).toBe(false);
    expect(editor.execute("setImageFigureAttribute", "imageStyle", "float")).toBe(false);
    expect(editor.execute("setImageFigureAttribute", "width", null)).toBe(true);
    expect(editor.execute("setImageFigureAttribute", "imageStyle", null)).toBe(true);
    expect(html(editor)).toBe(`<figure class="image"><img src="a.png"></figure>`);
  });

  test("setImageFigureAttribute and setImageStyle keep the node selection", () => {
    const editor = editorWith(`<p>x</p><figure class="image"><img src="a.png"></figure>`);
    for (const pos of [3, 4]) {
      selectFigure(editor, pos);
      expect(editor.execute("setImageFigureAttribute", "width", "40%")).toBe(true);
      expect(editor.execute("setImageStyle", "alignLeft")).toBe(true);
      expect(editor.execute("setImageAttributes", { alt: "A" })).toBe(true);
      const { selection } = editor.state;
      expect(selection).toBeInstanceOf(NodeSelection);
      expect(selection.from).toBe(pos);
    }
  });
});
