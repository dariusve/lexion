import { ensureLexionPickerStyles } from "./style-registry.js";
import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";
import { getImagePlacement, getSelectedImage, type ImagePlacement } from "@lexion-rte/starter-kit";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

import { lexionToolbarIcons } from "./icons.js";
import {
  createButton,
  createField,
  createForm,
  editorState,
  runAndClose
} from "./popover-items.js";
import type {
  LexionToolbarDropdownOptionInput,
  LexionToolbarItemInput,
  LexionToolbarItemState
} from "./types.js";

type LexionEditorInstance = PluginLifecycleContext["editor"];

export interface ImageToolbarLabels {
  readonly inline: string;
  readonly wrapLeft: string;
  readonly wrapRight: string;
  readonly breakText: string;
  readonly caption: string;
  readonly altText: string;
  readonly altTextField: string;
  readonly altTextHint: string;
  readonly save: string;
  readonly cancel: string;
  readonly size: string;
  readonly original: string;
}

export const defaultImageToolbarLabels: ImageToolbarLabels = {
  inline: "In line",
  wrapLeft: "Wrap text, left",
  wrapRight: "Wrap text, right",
  breakText: "Break text",
  caption: "Toggle caption",
  altText: "Change image alternative text",
  altTextField: "Text alternative",
  altTextHint: "Leave empty for a decorative image.",
  save: "Save",
  cancel: "Cancel",
  size: "Resize image",
  original: "Original"
};

export interface ImageToolbarOptions {
  readonly state?: LexionToolbarItemState;
  readonly withLabels?: boolean;
  /** Width presets for block images. Default `["25%", "50%", "75%"]` plus "Original". */
  readonly sizes?: readonly string[];
  readonly labels?: Partial<ImageToolbarLabels>;
}

const placementOf = (state: EditorState): ImagePlacement | undefined => getImagePlacement(state);

/**
 * Image toolbar items: in line / wrap left / wrap right / break text
 * (converting between inline images and image figures with `setImageStyle`), caption toggle,
 * alternative text (popover) and width presets, the keyboard and screen-reader path for
 * resizing. Show them while an image is selected, e.g. in a `BubbleMenu` with
 * `imageMenuShouldShow`. Needs `Image.configure({ figure: true })`.
 */
export const createImageToolbarItems = (
  options: ImageToolbarOptions = {}
): readonly LexionToolbarItemInput[] => {
  const state = options.state ?? "enabled";
  const withLabels = options.withLabels ?? false;
  const labels = { ...defaultImageToolbarLabels, ...(options.labels ?? {}) };
  const sizes = options.sizes ?? ["25%", "50%", "75%"];
  const placement = (
    id: string,
    iconClass: string,
    label: string,
    value: ImagePlacement
  ): LexionToolbarItemInput => ({
    id,
    iconClass,
    title: label,
    ...(withLabels ? { label } : {}),
    state,
    command: "setImageStyle",
    args: [value],
    isActive: (editorStateValue) => placementOf(editorStateValue) === value
  });
  const widthOf = (editorStateValue: EditorState): unknown =>
    getSelectedImage(editorStateValue)?.figure?.["width"] ?? null;
  const sizeOption = (value: string | null, label: string): LexionToolbarDropdownOptionInput => ({
    id: value === null ? "original" : `size-${value.replace(/[^\w-]/g, "_")}`,
    iconClass: lexionToolbarIcons.imageSize,
    label,
    command: "setImageFigureAttribute",
    args: ["width", value],
    isActive: (editorStateValue) => widthOf(editorStateValue) === value
  });
  return [
    placement("image-inline", lexionToolbarIcons.imageInline, labels.inline, "inline"),
    placement("image-wrap-left", lexionToolbarIcons.imageWrapLeft, labels.wrapLeft, "alignLeft"),
    placement(
      "image-wrap-right",
      lexionToolbarIcons.imageWrapRight,
      labels.wrapRight,
      "alignRight"
    ),
    placement("image-break-text", lexionToolbarIcons.imageBreakText, labels.breakText, null),
    {
      id: "image-caption",
      iconClass: lexionToolbarIcons.caption,
      title: labels.caption,
      ...(withLabels ? { label: labels.caption } : {}),
      state,
      command: "toggleImageCaption",
      isActive: (editorStateValue) => getSelectedImage(editorStateValue)?.hasCaption === true
    },
    {
      id: "image-alt-text",
      iconClass: lexionToolbarIcons.altText,
      title: labels.altText,
      ...(withLabels ? { label: labels.altText } : {}),
      state,
      command: "setImageAttributes",
      args: [{ alt: null }],
      popover: (context) => {
        const documentNode = context.toolbar.element.ownerDocument;
        const current = editorState(context.editor);
        const alt = current ? getSelectedImage(current)?.attrs["alt"] : null;
        const { form, error, actions } = createForm(documentNode);
        const field = createField(
          documentNode,
          labels.altTextField,
          "alt",
          typeof alt === "string" ? alt : ""
        );
        const hint = documentNode.createElement("p");
        hint.id = `${field.input.id}-hint`;
        hint.textContent = labels.altTextHint;
        hint.style.margin = "0";
        hint.style.fontSize = "12px";
        field.input.setAttribute("aria-describedby", hint.id);
        const cancel = createButton(documentNode, labels.cancel, "button");
        cancel.addEventListener("click", () => context.close());
        actions.append(createButton(documentNode, labels.save, "submit", true), cancel);
        form.append(field.wrapper, hint, error, actions);
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          // An empty value writes alt="" (a decorative image), never a missing alt.
          runAndClose(context, "setImageAttributes", { alt: field.input.value.trim() });
        });
        return { element: form, label: labels.altText, initialFocus: field.input };
      }
    },
    {
      id: "image-size",
      iconClass: lexionToolbarIcons.imageSize,
      title: labels.size,
      ...(withLabels ? { label: labels.size } : {}),
      state,
      showActiveLabel: withLabels,
      items: [sizeOption(null, labels.original), ...sizes.map((size) => sizeOption(size, size))]
    }
  ];
};

/** `shouldShow` for a `BubbleMenu` holding the image toolbar: an image is selected. */
export const imageMenuShouldShow = ({
  view,
  state
}: {
  readonly view: { readonly editable: boolean };
  readonly state: EditorState;
}): boolean => view.editable && getSelectedImage(state) !== null;

// ---------------------------------------------------------------------------
// Resize handles
// ---------------------------------------------------------------------------

export const lexionImageResizeClassNames = {
  overlay: "lexion-image-resize",
  handle: "lexion-image-resize__handle",
  /** On the figure while a handle is dragged; sizes it from `--lexion-image-resize-width`. */
  preview: "lexion-image-resize-preview"
} as const;

const previewWidthProperty = "--lexion-image-resize-width";

export interface ImageResizeOptions {
  /** Smallest width in pixels. Default `40`. */
  readonly minWidth: number;
}

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
const corners: readonly Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];

/**
 * The image figure the handles belong to: a selected figure, its selected image, or a cursor
 * inside it outside the caption. `null` otherwise.
 */
const selectedFigure = (state: EditorState): { readonly pos: number } | null => {
  const { selection } = state;
  if (selection instanceof NodeSelection) {
    if (selection.node.type.name === "image_figure") {
      return { pos: selection.from };
    }
    const $pos = selection.$from;
    return selection.node.type.name === "image_figure_image" &&
      $pos.parent.type.name === "image_figure"
      ? { pos: $pos.before() }
      : null;
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (name === "image_caption") return null;
    if (name === "image_figure") return { pos: $from.before(depth) };
  }
  return null;
};

/** The width being previewed while a handle is dragged. */
interface ResizePreview {
  readonly pos: number;
  readonly width: string;
}

const resizeKey = new PluginKey<ResizePreview | null>("lexion-image-resize");

/** Pointer travel, in pixels, below which pressing a handle is a click and changes nothing. */
const dragThreshold = 3;

/**
 * Corner handles on the selected block image (`image_figure`): dragging one resizes the
 * image and, on release, sets its width as a percentage of the width available to it
 * (`setImageFigureAttribute("width", "48.5%")`). The figure stays selected. Mouse and touch
 * only; the image toolbar's size presets are the keyboard path.
 *
 * The preview is a decoration: the `lexion-image-resize-preview` class (and `image_resized`)
 * sets the figure's `width`, so the figure must size by its `width` for the preview to show:
 * a block box, not `display: table`, where `width` is a minimum.
 */
export const ImageResize = Extension.create<ImageResizeOptions>({
  name: "imageResize",
  addOptions: () => ({ minWidth: 40 }),
  addEditorPlugins: ({ editor, options }) => [
    new Plugin<ResizePreview | null>({
      key: resizeKey,
      state: {
        init: () => null,
        apply: (tr, preview) => {
          const meta = tr.getMeta(resizeKey) as ResizePreview | null | undefined;
          if (meta !== undefined) return meta;
          if (!preview || !tr.docChanged) return preview;
          const mapped = tr.mapping.mapResult(preview.pos, 1);
          return mapped.deleted ? null : { ...preview, pos: mapped.pos };
        }
      },
      props: {
        // Drawn by ProseMirror, so the DOM observer does not read the preview back as an
        // edit of the figure (a `style` change on a node with content is re-parsed). Only
        // a custom property and classes the figure lacks: removing the decoration removes
        // what it set, which must not take the figure's own `width` or class with it.
        decorations: (state) => {
          const preview = resizeKey.getState(state);
          const figure = preview ? state.doc.nodeAt(preview.pos) : null;
          if (!preview || figure?.type.name !== "image_figure") return null;
          const resized = typeof figure.attrs["width"] === "string";
          return DecorationSet.create(state.doc, [
            Decoration.node(preview.pos, preview.pos + figure.nodeSize, {
              class: resized
                ? lexionImageResizeClassNames.preview
                : `${lexionImageResizeClassNames.preview} image_resized`,
              style: `${previewWidthProperty}: ${preview.width}`
            })
          ]);
        }
      },
      view: (view) => createResizeView(view, editor, options)
    })
  ]
});

/** The width a percentage `width` on a child of `element` resolves against: its content box. */
const contentWidth = (element: HTMLElement): number => {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  const padding =
    (Number.parseFloat(style?.paddingLeft ?? "") || 0) +
    (Number.parseFloat(style?.paddingRight ?? "") || 0);
  const width = element.clientWidth - padding;
  return width > 0 ? width : element.clientWidth;
};

const createResizeView = (
  view: EditorView,
  editor: LexionEditorInstance,
  options: ImageResizeOptions
) => {
  const documentNode = view.dom.ownerDocument;
  const overlay = documentNode.createElement("div");
  overlay.className = lexionImageResizeClassNames.overlay;
  overlay.setAttribute("aria-hidden", "true");
  overlay.hidden = true;
  overlay.style.position = "fixed";
  overlay.style.pointerEvents = "none";
  const handles = corners.map((corner) => {
    const handle = documentNode.createElement("div");
    handle.className = `${lexionImageResizeClassNames.handle} ${lexionImageResizeClassNames.handle}--${corner}`;
    handle.dataset["corner"] = corner;
    handle.style.pointerEvents = "auto";
    overlay.appendChild(handle);
    return handle;
  });
  documentNode.body.appendChild(overlay);

  let figurePos: number | null = null;
  let drag: {
    readonly corner: Corner;
    readonly startX: number;
    readonly startWidth: number;
    readonly maxWidth: number;
    readonly handle: HTMLElement;
    readonly pointerId: number | undefined;
    width: number;
    moved: boolean;
  } | null = null;

  const figureElement = (): HTMLElement | null => {
    if (figurePos === null) return null;
    const dom = view.nodeDOM(figurePos);
    return dom && (dom as HTMLElement).nodeType === 1 ? (dom as HTMLElement) : null;
  };

  const place = (): void => {
    const figure = figureElement();
    const target = figure?.querySelector("img") ?? figure;
    if (!target) {
      overlay.hidden = true;
      return;
    }
    // Here, not when the view is created: the editor usually mounts before the toolbar
    // calls `injectLexionToolbarStyles()`, and without these styles neither the handles nor
    // the preview width show. A no-op once the styles are in the document.
    ensureLexionPickerStyles(documentNode, "image-resize", lexionImageResizeStyles);
    const rect = target.getBoundingClientRect();
    overlay.hidden = false;
    overlay.style.top = `${Math.round(rect.top)}px`;
    overlay.style.left = `${Math.round(rect.left)}px`;
    overlay.style.width = `${Math.round(rect.width)}px`;
    overlay.style.height = `${Math.round(rect.height)}px`;
  };

  const update = (): void => {
    if (drag) {
      // Previewing: follow the figure as the decoration resizes it.
      figurePos = resizeKey.getState(view.state)?.pos ?? figurePos;
      place();
      return;
    }
    const found = view.editable ? selectedFigure(view.state) : null;
    figurePos = found?.pos ?? null;
    if (figurePos === null) {
      overlay.hidden = true;
      return;
    }
    place();
  };

  const percentOf = (width: number, maxWidth: number): string =>
    `${Math.round((width / maxWidth) * 10000) / 100}%`;

  const setPreview = (preview: ResizePreview | null): void => {
    if (destroyed || view.isDestroyed) return;
    view.dispatch(view.state.tr.setMeta(resizeKey, preview).setMeta("addToHistory", false));
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!drag || figurePos === null) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) < dragThreshold) return;
    drag.moved = true;
    const sign = drag.corner.endsWith("left") ? -1 : 1;
    drag.width = Math.max(
      Math.min(options.minWidth, drag.maxWidth),
      Math.min(drag.maxWidth, drag.startWidth + sign * dx)
    );
    // Preview only; the document changes once, on release.
    setPreview({ pos: figurePos, width: percentOf(drag.width, drag.maxWidth) });
  };

  /** Swallows the click that ends a handle gesture, so it does not select text under it. */
  const swallowNextClick = (): void => {
    const win = documentNode.defaultView;
    const swallow = (event: Event): void => {
      event.preventDefault();
      event.stopPropagation();
      stop();
    };
    const stop = (): void => {
      win?.removeEventListener("click", swallow, true);
    };
    win?.addEventListener("click", swallow, true);
    win?.setTimeout(stop, 0);
  };

  let destroyed = false;

  const onPointerUp = (event?: Event): void => {
    if (!drag) return;
    const { width, maxWidth, moved, handle, pointerId } = drag;
    const pos = resizeKey.getState(view.state)?.pos ?? figurePos;
    drag = null;
    documentNode.removeEventListener("pointermove", onPointerMove);
    documentNode.removeEventListener("pointerup", onPointerUp);
    documentNode.removeEventListener("pointercancel", onPointerUp);
    if (pointerId !== undefined && handle.hasPointerCapture?.(pointerId)) {
      handle.releasePointerCapture(pointerId);
    }
    if (event?.type === "pointerup") swallowNextClick();
    if (destroyed || view.isDestroyed || editor.isDestroyed) return;
    const figure = pos === null ? null : view.state.doc.nodeAt(pos);
    const tr = view.state.tr.setMeta(resizeKey, null).setMeta("addToHistory", false);
    if (pos !== null && figure?.type.name === "image_figure") {
      // Commands act on the selected figure; keep it selected (not its image) afterwards.
      tr.setSelection(NodeSelection.create(tr.doc, pos));
    }
    view.dispatch(tr);
    if (moved && event?.type === "pointerup" && maxWidth > 0 && figure) {
      editor.execute("setImageFigureAttribute", "width", percentOf(width, maxWidth));
    }
    update();
  };

  const onPointerDown = (event: PointerEvent): void => {
    const handle = event.currentTarget as HTMLElement;
    const corner = handle.dataset["corner"] as Corner | undefined;
    const figure = figureElement();
    if (!corner || !figure || event.button !== 0 || drag) return;
    event.preventDefault();
    event.stopPropagation();
    // The image, not the figure: an image narrower than the figure would otherwise not
    // change until the drag got below its width.
    const startWidth = (figure.querySelector("img") ?? figure).getBoundingClientRect().width;
    const maxWidth = contentWidth(figure.parentElement ?? view.dom);
    const pointerId = typeof event.pointerId === "number" ? event.pointerId : undefined;
    if (pointerId !== undefined) {
      try {
        handle.setPointerCapture?.(pointerId);
      } catch {
        // Not an active pointer (synthetic events): the document listeners still track it.
      }
    }
    drag = {
      corner,
      startX: event.clientX,
      startWidth,
      maxWidth,
      handle,
      pointerId,
      width: startWidth,
      moved: false
    };
    documentNode.addEventListener("pointermove", onPointerMove);
    documentNode.addEventListener("pointerup", onPointerUp);
    documentNode.addEventListener("pointercancel", onPointerUp);
  };

  handles.forEach((handle) => handle.addEventListener("pointerdown", onPointerDown));
  const onReposition = (): void => {
    if (figurePos !== null) place();
  };
  documentNode.addEventListener("scroll", onReposition, true);
  documentNode.defaultView?.addEventListener("resize", onReposition);
  // An image selected before it loads has no height yet: place the handles again once it does.
  view.dom.addEventListener("load", onReposition, true);
  update();

  return {
    update,
    destroy: () => {
      destroyed = true;
      onPointerUp();
      documentNode.removeEventListener("scroll", onReposition, true);
      documentNode.defaultView?.removeEventListener("resize", onReposition);
      view.dom.removeEventListener("load", onReposition, true);
      overlay.remove();
    }
  };
};

export const lexionImageResizeStyles = `.${lexionImageResizeClassNames.preview}{width:var(${previewWidthProperty})!important}.ProseMirror figure.image_resized img{width:100%}.${lexionImageResizeClassNames.overlay}{z-index:30;outline:2px solid #2563eb}.${lexionImageResizeClassNames.handle}{position:absolute;width:10px;height:10px;background:#ffffff;border:2px solid #2563eb;touch-action:none}.${lexionImageResizeClassNames.handle}--top-left{top:-6px;left:-6px;cursor:nwse-resize}.${lexionImageResizeClassNames.handle}--top-right{top:-6px;right:-6px;cursor:nesw-resize}.${lexionImageResizeClassNames.handle}--bottom-left{bottom:-6px;left:-6px;cursor:nesw-resize}.${lexionImageResizeClassNames.handle}--bottom-right{bottom:-6px;right:-6px;cursor:nwse-resize}`;
