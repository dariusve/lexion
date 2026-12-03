import { ensureLexionPickerStyles } from "./style-registry.js";
import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";
import { getImagePlacement, getSelectedImage, type ImagePlacement } from "@lexion-rte/starter-kit";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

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
 * The items of CKEditor 5's image toolbar: in line / wrap left / wrap right / break text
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
  handle: "lexion-image-resize__handle"
} as const;

export interface ImageResizeOptions {
  /** Smallest width in pixels. Default `40`. */
  readonly minWidth: number;
}

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
const corners: readonly Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];

/** The selected image figure and its position, or `null`. */
const selectedFigure = (state: EditorState): { readonly pos: number } | null => {
  const { selection } = state;
  return selection instanceof NodeSelection && selection.node.type.name === "image_figure"
    ? { pos: selection.from }
    : null;
};

/**
 * Corner handles on the selected block image (`image_figure`): dragging one resizes the
 * image and, on release, sets its width as a percentage of the editor width
 * (`setImageFigureAttribute("width", "48.5%")`), as CKEditor 5 writes it. Mouse and touch
 * only; the image toolbar's size presets are the keyboard path.
 */
export const ImageResize = Extension.create<ImageResizeOptions>({
  name: "imageResize",
  addOptions: () => ({ minWidth: 40 }),
  addEditorPlugins: ({ editor, options }) => [
    new Plugin({
      key: new PluginKey("lexion-image-resize"),
      view: (view) => createResizeView(view, editor, options)
    })
  ]
});

const createResizeView = (
  view: EditorView,
  editor: LexionEditorInstance,
  options: ImageResizeOptions
) => {
  const documentNode = view.dom.ownerDocument;
  ensureLexionPickerStyles(documentNode, "image-resize", lexionImageResizeStyles);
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
    readonly figure: HTMLElement;
    width: number;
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
    const rect = target.getBoundingClientRect();
    overlay.hidden = false;
    overlay.style.top = `${Math.round(rect.top)}px`;
    overlay.style.left = `${Math.round(rect.left)}px`;
    overlay.style.width = `${Math.round(rect.width)}px`;
    overlay.style.height = `${Math.round(rect.height)}px`;
  };

  const update = (): void => {
    if (drag) return;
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

  const onPointerMove = (event: PointerEvent): void => {
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const sign = drag.corner.endsWith("left") ? -1 : 1;
    drag.width = Math.max(
      Math.min(options.minWidth, drag.maxWidth),
      Math.min(drag.maxWidth, drag.startWidth + sign * dx)
    );
    // Preview only; the document changes once, on release.
    drag.figure.style.width = percentOf(drag.width, drag.maxWidth);
    place();
  };

  const onPointerUp = (): void => {
    if (!drag) return;
    const { width, maxWidth } = drag;
    drag = null;
    documentNode.removeEventListener("pointermove", onPointerMove);
    documentNode.removeEventListener("pointerup", onPointerUp);
    documentNode.removeEventListener("pointercancel", onPointerUp);
    if (maxWidth > 0 && !editor.isDestroyed) {
      editor.execute("setImageFigureAttribute", "width", percentOf(width, maxWidth));
    }
    update();
  };

  const onPointerDown = (event: PointerEvent): void => {
    const corner = (event.target as HTMLElement | null)?.dataset?.["corner"] as Corner | undefined;
    const figure = figureElement();
    if (!corner || !figure || event.button !== 0) return;
    event.preventDefault();
    const startWidth = figure.getBoundingClientRect().width;
    const maxWidth = (figure.parentElement ?? view.dom).clientWidth;
    drag = { corner, startX: event.clientX, startWidth, maxWidth, figure, width: startWidth };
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
  update();

  return {
    update,
    destroy: () => {
      onPointerUp();
      documentNode.removeEventListener("scroll", onReposition, true);
      documentNode.defaultView?.removeEventListener("resize", onReposition);
      overlay.remove();
    }
  };
};

export const lexionImageResizeStyles = `
.${lexionImageResizeClassNames.overlay} {
  z-index: 30;
  outline: 2px solid #2563eb;
}

.${lexionImageResizeClassNames.handle} {
  position: absolute;
  width: 10px;
  height: 10px;
  background: #ffffff;
  border: 2px solid #2563eb;
  touch-action: none;
}

.${lexionImageResizeClassNames.handle}--top-left { top: -6px; left: -6px; cursor: nwse-resize; }
.${lexionImageResizeClassNames.handle}--top-right { top: -6px; right: -6px; cursor: nesw-resize; }
.${lexionImageResizeClassNames.handle}--bottom-left { bottom: -6px; left: -6px; cursor: nesw-resize; }
.${lexionImageResizeClassNames.handle}--bottom-right { bottom: -6px; right: -6px; cursor: nwse-resize; }
`;
