import type { DOMOutputSpec, Node as DocNode } from "prosemirror-model";
import { NodeSelection, TextSelection, type EditorState } from "prosemirror-state";
import {
  cssValueRules,
  isSafeCssValue,
  Node,
  parseStyle,
  type CommandHandler
} from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { imageDimensionAttributes, isSafeImageSrc, readImageDimensions } from "./image-helpers.js";
import type { ImageAttributes } from "./image.js";

/**
 * Placement of a block image, as CKEditor 5 writes it (`image-style-*` classes): `side`
 * floats it to the side, `alignLeft` / `alignRight` wrap text around it, `alignCenter`
 * centers it, `blockLeft` / `blockRight` place it without wrapping. `null` is a centered
 * block (no class).
 */
export type ImageStyle =
  "side" | "alignLeft" | "alignRight" | "alignCenter" | "blockLeft" | "blockRight";

export interface ImageFigureAttributes {
  /** CSS width of the figure after resizing (`"50%"`, `"320px"`); written with `image_resized`. */
  readonly width: string | null;
  readonly imageStyle: ImageStyle | null;
}

export interface ImageFigureImageOptions extends HTMLAttributesOptions {
  /** Accept `data:image/…;base64` sources (see `isSafeImageSrc`). Default `false`. */
  readonly allowBase64: boolean;
}

const styleClasses: Readonly<Record<ImageStyle, string>> = {
  side: "image-style-side",
  alignLeft: "image-style-align-left",
  alignRight: "image-style-align-right",
  alignCenter: "image-style-align-center",
  blockLeft: "image-style-block-align-left",
  blockRight: "image-style-block-align-right"
};
const imageStyles = Object.keys(styleClasses) as ImageStyle[];

const isImageStyle = (value: unknown): value is ImageStyle =>
  typeof value === "string" && (imageStyles as string[]).includes(value);

const isFigureWidth = (value: unknown): value is string =>
  isSafeCssValue(value) && cssValueRules.length(value.trim()) && !value.trim().startsWith("-");

const classesOf = (dom: HTMLElement): string[] => (dom.getAttribute("class") ?? "").split(/\s+/);

/** The `<img>` of a `<figure class="image">` (directly or inside a link), when its `src` is safe. */
const figureImageOf = (dom: HTMLElement, allowBase64: boolean): HTMLElement | null => {
  const image = dom.querySelector("img");
  return image && isSafeImageSrc(image.getAttribute("src"), { allowBase64 }) ? image : null;
};

const readFigureAttributes = (dom: HTMLElement): ImageFigureAttributes => {
  let width: string | null = null;
  for (const [property, value] of parseStyle(dom.getAttribute("style"))) {
    if (property === "width" && isFigureWidth(value)) {
      width = value.trim();
    }
  }
  const classes = classesOf(dom);
  return {
    width,
    imageStyle: imageStyles.find((name) => classes.includes(styleClasses[name])) ?? null
  };
};

const figureDOM = (node: DocNode): DOMOutputSpec => {
  const { width, imageStyle } = node.attrs as ImageFigureAttributes;
  const resized = isFigureWidth(width);
  const classes = [
    "image",
    ...(resized ? ["image_resized"] : []),
    ...(isImageStyle(imageStyle) ? [styleClasses[imageStyle]] : [])
  ];
  return [
    "figure",
    { class: classes.join(" "), ...(resized ? { style: `width: ${width.trim()}` } : {}) },
    0
  ];
};

interface FigureContext {
  readonly figure: DocNode;
  readonly pos: number;
}

/** The image figure that is selected, holds the selected image, or holds the cursor. */
const findFigure = (state: EditorState): FigureContext | null => {
  const { selection } = state;
  if (selection instanceof NodeSelection) {
    if (selection.node.type.name === "image_figure") {
      return { figure: selection.node, pos: selection.from };
    }
    const $pos = state.doc.resolve(selection.from);
    if ($pos.parent.type.name === "image_figure") {
      return { figure: $pos.parent, pos: $pos.before() };
    }
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name === "image_figure") {
      return { figure: $from.node(depth), pos: $from.before(depth) };
    }
  }
  return null;
};

const stringOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Adds a caption to the selected image figure, or removes it. */
const toggleImageCaption: CommandHandler = (context) => {
  const found = findFigure(context.state);
  const image = found?.figure.firstChild;
  if (!found || !image) {
    return false;
  }
  const { tr } = context.state;
  const captionPos = found.pos + 1 + image.nodeSize;
  const caption = found.figure.childCount === 2 ? found.figure.lastChild : null;
  if (caption) {
    tr.delete(captionPos, captionPos + caption.nodeSize);
    tr.setSelection(NodeSelection.create(tr.doc, found.pos));
  } else {
    tr.insert(captionPos, getNodeType("image_caption", context.schema).create());
    tr.setSelection(TextSelection.create(tr.doc, captionPos + 1));
  }
  context.dispatch?.(tr.scrollIntoView());
  return true;
};

/** Sets `width` or `imageStyle` of the selected image figure (`null` clears it). */
const setImageFigureAttribute: CommandHandler = (context, name, value) => {
  const valid =
    value === null ||
    (name === "width" && isFigureWidth(value)) ||
    (name === "imageStyle" && isImageStyle(value));
  const found =
    valid && (name === "width" || name === "imageStyle") ? findFigure(context.state) : null;
  if (!found || typeof name !== "string") {
    return false;
  }
  const next = typeof value === "string" ? value.trim() : null;
  context.dispatch?.(
    context.state.tr.setNodeMarkup(found.pos, null, { ...found.figure.attrs, [name]: next })
  );
  return true;
};

/**
 * `<figure class="image">`, a block image as CKEditor 5 writes it: holds an
 * `ImageFigureImage` and an optional `ImageCaption`, the figure's resized `width` and its
 * `imageStyle` (see `ImageStyle`; other classes are dropped). Enable all three with
 * `Image.configure({ figure: true })`. Images outside a figure stay inline images.
 */
export const ImageFigure = Node.create<HTMLAttributesOptions & { readonly allowBase64: boolean }>({
  name: "image_figure",
  addOptions: () => ({ allowBase64: false, HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "block",
        content: "image_figure_image image_caption?",
        isolating: true,
        selectable: true,
        draggable: true,
        attrs: {
          width: { default: null },
          imageStyle: { default: null }
        },
        parseDOM: [
          {
            tag: "figure.image",
            priority: 60,
            getAttrs: (dom: HTMLElement) =>
              figureImageOf(dom, options.allowBase64) ? { ...readFigureAttributes(dom) } : false
          }
        ],
        toDOM: figureDOM
      },
      options.HTMLAttributes
    ),
  addCommands: ({ options }) => ({
    toggleImageCaption,
    setImageFigureAttribute,
    insertImageFigure: (context, attributes) => {
      const attrs = (attributes ?? {}) as Partial<ImageAttributes>;
      if (!isSafeImageSrc(attrs.src, options)) {
        return false;
      }
      const image = getNodeType("image_figure_image", context.schema).create({
        src: attrs.src,
        alt: stringOrNull(attrs.alt),
        title: stringOrNull(attrs.title)
      });
      const figure = getNodeType("image_figure", context.schema).create(null, image);
      try {
        context.dispatch?.(context.state.tr.replaceSelectionWith(figure).scrollIntoView());
        return true;
      } catch {
        return false;
      }
    }
  })
});

/**
 * The `<img>` of an `ImageFigure`: `src`, `alt`, `title`, and the `width` / `height`
 * attributes and CSS `aspect-ratio` CKEditor writes (validated when read and written).
 */
export const ImageFigureImage = Node.create<ImageFigureImageOptions>({
  name: "image_figure_image",
  addOptions: () => ({ allowBase64: false, HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        atom: true,
        selectable: true,
        attrs: {
          // A default keeps the figure generatable; commands and parsing always set it.
          src: { default: "", validate: "string" },
          alt: { default: null, validate: "string|null" },
          title: { default: null, validate: "string|null" },
          width: { default: null },
          height: { default: null },
          aspectRatio: { default: null }
        },
        parseDOM: [
          {
            tag: "img[src]",
            context: "image_figure/",
            priority: 60,
            getAttrs: (dom: HTMLElement) => {
              const src = dom.getAttribute("src");
              if (!isSafeImageSrc(src, options)) {
                return false;
              }
              const { width, height, aspectRatio } = readImageDimensions(dom);
              return {
                src,
                alt: dom.getAttribute("alt"),
                title: dom.getAttribute("title"),
                width,
                height,
                aspectRatio
              };
            }
          }
        ],
        toDOM: (node) => {
          const src = node.attrs["src"] as unknown;
          const alt = stringOrNull(node.attrs["alt"]);
          const title = stringOrNull(node.attrs["title"]);
          const { width, height, aspectRatio } = node.attrs as Record<string, unknown>;
          return [
            "img",
            {
              ...(typeof src === "string" && isSafeImageSrc(src, options) ? { src } : {}),
              ...(alt !== null ? { alt } : {}),
              ...(title !== null ? { title } : {}),
              ...imageDimensionAttributes({ width, height, aspectRatio })
            }
          ];
        }
      },
      options.HTMLAttributes
    )
});

/** Editable caption of an `ImageFigure` (`<figcaption>`). */
export const ImageCaption = Node.create<HTMLAttributesOptions>({
  name: "image_caption",
  addOptions: () => ({ HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        content: "inline*",
        isolating: true,
        parseDOM: [{ tag: "figcaption", context: "image_figure/" }],
        toDOM: () => ["figcaption", 0]
      },
      options.HTMLAttributes
    )
});

// Typed `editor.execute()` / `editor.commands` for the image figure commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    insertImageFigure: [attributes: ImageAttributes];
    toggleImageCaption: [];
    setImageFigureAttribute: [name: keyof ImageFigureAttributes, value: string | null];
  }
}
