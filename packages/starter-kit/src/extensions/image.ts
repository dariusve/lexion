import type { Node as DocNode, NodeSpec, Schema } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { Node } from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import {
  ImageCaption,
  ImageFigure,
  ImageFigureImage,
  setImageAttributes,
  setImageStyle
} from "./image-figure.js";
import { imageDimensionAttributes, isSafeImageSrc, readImageDimensions } from "./image-helpers.js";
import { hasLocalImages, replaceWordImages } from "./word-images.js";

export {
  imageDimensionAttributes,
  imageDimensionsOf,
  isSafeImageSrc,
  readImageDimensions,
  type ImageDimensions
} from "./image-helpers.js";

/** Attributes of the image node. */
export interface ImageAttributes {
  readonly src: string;
  readonly alt?: string | null;
  readonly title?: string | null;
}

export interface ImageOptions extends HTMLAttributesOptions {
  /** Inline image (inside paragraphs) or a block of its own. Default `true` (inline). */
  readonly inline: boolean;
  /** Accept `data:image/…;base64` sources. Default `false`. */
  readonly allowBase64: boolean;
  /**
   * Keep the image's size: `width` / `height` attributes, CSS `aspect-ratio`, and a resized
   * CSS `width` / `height` (written with the `image_resized` class). See
   * `ImageDimensions`. Every value is validated when read and when written. Default `false`.
   */
  readonly dimensions: boolean;
  /**
   * Also add block images: `<figure class="image">` with an editable caption, a resized
   * width and an `image-style-*` placement (`ImageFigure`, `ImageFigureImage`,
   * `ImageCaption`), the common HTML form of block images. Default `false`.
   */
  readonly figure: boolean;
  /**
   * Uploads a pasted, dropped or `uploadImage`-inserted file and resolves to its URL. A
   * placeholder is shown at the insert position meanwhile. With `figure: true` the file
   * becomes a block image figure (captioned and resized like `insertImageFigure`), otherwise
   * an image. Default `null`: files are not handled.
   */
  readonly upload: ((file: File) => Promise<string>) | null;
  /** MIME types `upload` accepts; `type/*` wildcards work. Default `["image/*"]`. */
  readonly allowedMimeTypes: readonly string[];
  /** Called when `upload` rejects or resolves to an unsafe URL. The placeholder is removed. */
  readonly onUploadError: ((error: unknown, file: File) => void) | null;
  /**
   * Word desktop images: when pasted HTML has `<img src="file:///…">` and the clipboard has
   * `text/rtf`, the pictures are taken from the RTF and uploaded with `upload`, or embedded
   * as `data:` URLs with `allowBase64`. Without either they are dropped. Default `true`.
   */
  readonly wordImages: boolean;
  /** Largest Word image kept, in bytes. Default 5 MB. */
  readonly maxWordImageBytes: number;
}

const stringOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

const dimensionAttributeSpecs = {
  width: { default: null },
  height: { default: null },
  aspectRatio: { default: null },
  resizedWidth: { default: null },
  resizedHeight: { default: null }
} as const;

/**
 * The image node spec: `img[src]` with `src`, `alt`, `title`. Images with an unsafe `src`
 * are dropped when parsed, and an unsafe `src` is never written to the DOM.
 */
export const createImageNodeSpec = ({
  inline = true,
  allowBase64 = false,
  dimensions = false
}: {
  readonly inline?: boolean;
  readonly allowBase64?: boolean;
  readonly dimensions?: boolean;
} = {}): NodeSpec => ({
  inline,
  group: inline ? "inline" : "block",
  draggable: true,
  attrs: {
    src: { validate: "string" },
    alt: { default: null, validate: "string|null" },
    title: { default: null, validate: "string|null" },
    ...(dimensions ? dimensionAttributeSpecs : {})
  },
  parseDOM: [
    {
      tag: "img[src]",
      getAttrs: (dom) => {
        const src = dom.getAttribute("src");
        if (!isSafeImageSrc(src, { allowBase64 })) {
          return false;
        }
        return {
          src,
          alt: dom.getAttribute("alt"),
          title: dom.getAttribute("title"),
          ...(dimensions ? readImageDimensions(dom) : {})
        };
      }
    }
  ],
  toDOM: (node) => {
    const attributes: Record<string, string> = {};
    const src = node.attrs["src"] as unknown;
    if (typeof src === "string" && isSafeImageSrc(src, { allowBase64 })) {
      attributes["src"] = src;
    }
    const alt = stringOrNull(node.attrs["alt"]);
    const title = stringOrNull(node.attrs["title"]);
    if (alt !== null) {
      attributes["alt"] = alt;
    }
    if (title !== null) {
      attributes["title"] = title;
    }
    return [
      "img",
      dimensions ? { ...attributes, ...imageDimensionAttributes(node.attrs) } : attributes
    ];
  }
});

/** The default (inline, no base64) image spec, shared so default schemas stay compatible. */
export const imageNodeSpec: NodeSpec = createImageNodeSpec();

const isAllowedFile = (file: File, allowedMimeTypes: readonly string[]): boolean =>
  allowedMimeTypes.some((allowed) => {
    const pattern = allowed.toLowerCase();
    const type = file.type.toLowerCase();
    return pattern.endsWith("/*") ? type.startsWith(pattern.slice(0, -1)) : type === pattern;
  });

const filesOf = (list: FileList | null | undefined, options: ImageOptions): File[] =>
  Array.from(list ?? []).filter((file) => isAllowedFile(file, options.allowedMimeTypes));

interface Upload {
  readonly id: object;
  readonly file: File;
  /** Files uploaded together share a batch; `index` keeps their order. */
  readonly batch: object;
  readonly index: number;
}

interface UploadMeta {
  readonly add?: { readonly upload: Upload; readonly pos: number };
  /** Removes a placeholder; `inserted` is the range its image went to, if any. */
  readonly remove?: {
    readonly upload: Upload;
    readonly inserted?: { readonly from: number; readonly to: number };
  };
}

const uploadKey = new PluginKey<DecorationSet>("lexion-image-upload");

const placeholder = (pos: number, upload: Upload): Decoration =>
  Decoration.widget(
    pos,
    (view) => {
      const element = view.dom.ownerDocument.createElement("span");
      element.className = "lexion-image-uploading";
      element.setAttribute("data-uploading", upload.file.name);
      element.setAttribute("role", "status");
      element.setAttribute("aria-label", `Uploading ${upload.file.name}`);
      return element;
    },
    // Text typed at the placeholder goes after it.
    { upload, side: -1 }
  );

const uploadOf = (decoration: Decoration): Upload => (decoration.spec as { upload: Upload }).upload;

const findPlaceholder = (state: EditorState, id: object): number | null => {
  const found = uploadKey
    .getState(state)
    ?.find(undefined, undefined, (spec) => (spec as { upload?: Upload }).upload?.id === id);
  return found?.[0]?.from ?? null;
};

const applyUploadMeta = (set: DecorationSet, meta: UploadMeta, doc: DocNode): DecorationSet => {
  if (meta.add) {
    return set.add(doc, [placeholder(meta.add.pos, meta.add.upload)]);
  }
  if (!meta.remove) {
    return set;
  }
  const { upload, inserted } = meta.remove;
  let next = set.remove(set.find(undefined, undefined, (spec) => spec["upload"] === upload));
  if (inserted) {
    // Later files of the same batch waiting at the same spot stay after this image.
    const later = next.find(inserted.from, inserted.from, (spec) => {
      const other = spec["upload"] as Upload | undefined;
      return other?.batch === upload.batch && other.index > upload.index;
    });
    // Built before `remove()`, which clears the array it is given.
    const moved = later.map((decoration) => placeholder(inserted.to, uploadOf(decoration)));
    next = next.remove(later).add(doc, moved);
  }
  return next;
};

const createUploadPlugin = (
  handlers: Pick<NonNullable<Plugin["props"]>, "handlePaste" | "handleDrop">
): Plugin<DecorationSet> =>
  new Plugin<DecorationSet>({
    key: uploadKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, set) => {
        const next = set.map(tr.mapping, tr.doc);
        const meta = tr.getMeta(uploadKey) as UploadMeta | undefined;
        return meta ? applyUploadMeta(next, meta, tr.doc) : next;
      }
    },
    props: {
      ...handlers,
      decorations: (state) => uploadKey.getState(state)
    }
  });

/**
 * The node an uploaded file becomes: an image figure with `figure: true` (so it can be
 * captioned and resized like `insertImageFigure`), otherwise an image.
 */
const uploadedImage = (schema: Schema, name: string, options: ImageOptions) => {
  const figureType = options.figure ? schema.nodes["image_figure"] : undefined;
  const figureImageType = options.figure ? schema.nodes["image_figure_image"] : undefined;
  if (figureType && figureImageType) {
    return (src: string): DocNode => figureType.create(null, figureImageType.create({ src }));
  }
  const imageType = getNodeType(name, schema);
  return (src: string): DocNode => imageType.create({ src });
};

/** Uploads `files` with a placeholder at `pos` each, inserting the images as they resolve. */
const uploadFiles = (
  view: EditorView,
  files: readonly File[],
  pos: number,
  createImage: (src: string) => DocNode,
  options: ImageOptions
): void => {
  const uploadFile = options.upload;
  if (!uploadFile) {
    return;
  }
  const batch = {};
  files.forEach((file, index) => {
    const upload: Upload = { id: {}, file, batch, index };
    view.dispatch(
      view.state.tr.setMeta(uploadKey, { add: { upload, pos } }).setMeta("addToHistory", false)
    );
    const finish = (src: string | null, error?: unknown): void => {
      if (view.isDestroyed) {
        return;
      }
      const at = findPlaceholder(view.state, upload.id);
      if (at === null) {
        // The placeholder's content was deleted: drop the image.
        return;
      }
      const tr = view.state.tr;
      if (src !== null && isSafeImageSrc(src, options)) {
        tr.replaceRangeWith(at, at, createImage(src));
        const inserted = { from: tr.mapping.map(at, -1), to: tr.mapping.map(at, 1) };
        view.dispatch(tr.setMeta(uploadKey, { remove: { upload, inserted } }));
        return;
      }
      view.dispatch(tr.setMeta(uploadKey, { remove: { upload } }).setMeta("addToHistory", false));
      options.onUploadError?.(error ?? new Error(`Unsafe image URL: ${String(src)}`), file);
    };
    uploadFile(file).then(
      (src) => {
        finish(typeof src === "string" ? src : null);
      },
      (error: unknown) => {
        finish(null, error ?? new Error("Image upload failed"));
      }
    );
  });
};

const toFileArray = (input: unknown): File[] =>
  (Array.isArray(input) ? input : [input]).filter(
    (item): item is File => typeof File !== "undefined" && item instanceof File
  );

/**
 * Image node (`src`, `alt`, `title`), inline by default. `setImage({ src, alt, title })`
 * inserts one when `src` is safe (see `isSafeImageSrc`). With an `upload` option, pasted
 * and dropped image files (and `uploadImage(file)`) are uploaded and inserted:
 *
 * ```ts
 * Image.configure({ upload: async (file) => (await api.upload(file)).url })
 * ```
 */
export const Image = Node.create<ImageOptions>({
  name: "image",
  addOptions: () => ({
    inline: true,
    allowBase64: false,
    dimensions: false,
    figure: false,
    upload: null,
    allowedMimeTypes: ["image/*"],
    onUploadError: null,
    wordImages: true,
    maxWordImageBytes: 5 * 1024 * 1024,
    HTMLAttributes: {}
  }),
  spec: ({ options }) =>
    withHTMLAttributes(
      options.inline && !options.allowBase64 && !options.dimensions
        ? imageNodeSpec
        : createImageNodeSpec(options),
      options.HTMLAttributes
    ),
  addExtensions: ({ options }) =>
    options.figure
      ? [
          ImageFigure.configure({ allowBase64: options.allowBase64 }),
          ImageFigureImage.configure({ allowBase64: options.allowBase64 }),
          ImageCaption
        ]
      : [],
  addCommands: ({ name, options }) => ({
    setImageAttributes,
    setImageStyle,
    setImage: (context, attributes) => {
      const attrs = (attributes ?? {}) as Partial<ImageAttributes>;
      if (!isSafeImageSrc(attrs.src, options)) {
        return false;
      }
      const image = getNodeType(name, context.schema).create({
        src: attrs.src,
        alt: stringOrNull(attrs.alt),
        title: stringOrNull(attrs.title)
      });
      try {
        const tr = context.state.tr.replaceSelectionWith(image).scrollIntoView();
        context.dispatch?.(tr);
        return true;
      } catch {
        return false;
      }
    },
    uploadImage: (context, input) => {
      const view = context.editor.view;
      const files = toFileArray(input).filter((file) =>
        isAllowedFile(file, options.allowedMimeTypes)
      );
      if (!options.upload || !view || files.length === 0) {
        return false;
      }
      if (context.dispatch) {
        let tr = context.state.tr;
        if (!tr.selection.empty) {
          tr = tr.deleteSelection();
          context.dispatch(tr);
        }
        uploadFiles(
          view,
          files,
          tr.selection.from,
          uploadedImage(context.schema, name, options),
          options
        );
      }
      return true;
    }
  }),
  // Synchronous unless there are Word images to fetch, so other pastes are not delayed.
  beforePaste: ({ options, clipboard, html }) => {
    const rtf = clipboard.data["text/rtf"];
    if (!options.wordImages || html === null || !rtf || !hasLocalImages(html)) {
      return undefined;
    }
    return replaceWordImages(html, rtf, {
      upload: options.upload,
      allowBase64: options.allowBase64,
      maxBytes: options.maxWordImageBytes,
      onUploadError: options.onUploadError
    }).then((replaced) => ({ html: replaced }));
  },
  addEditorPlugins: ({ name, schema, options }) => {
    if (!options.upload) {
      return [];
    }
    const createImage = uploadedImage(schema, name, options);
    return [
      createUploadPlugin({
        handlePaste: (view, event) => {
          // With HTML (Word, Excel, web pages), files are a picture of the copied content:
          // paste the HTML instead.
          const data = event.clipboardData;
          if (typeof data?.getData === "function" && data.getData("text/html")) {
            return false;
          }
          const files = filesOf(event.clipboardData?.files, options);
          if (files.length === 0) {
            return false;
          }
          event.preventDefault();
          if (!view.state.selection.empty) {
            view.dispatch(view.state.tr.deleteSelection());
          }
          uploadFiles(view, files, view.state.selection.from, createImage, options);
          return true;
        },
        handleDrop: (view, event, _slice, moved) => {
          const files = moved ? [] : filesOf(event.dataTransfer?.files, options);
          if (files.length === 0) {
            return false;
          }
          event.preventDefault();
          const pos =
            view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ??
            view.state.selection.from;
          uploadFiles(view, files, pos, createImage, options);
          return true;
        }
      })
    ];
  }
});

// Typed `editor.execute()` / `editor.commands` for the image commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    setImage: [attributes: ImageAttributes];
    uploadImage: [files: File | readonly File[]];
  }
}
