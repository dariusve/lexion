import { afterEach, describe, expect, test, vi } from "vitest";
import { NodeSelection, TextSelection } from "prosemirror-state";

import { LexionEditor } from "@lexion-rte/core";
import { StarterKit, getImagePlacement, getSelectedImage } from "@lexion-rte/starter-kit";
import { fromHTML } from "@lexion-rte/tools";
import {
  ImageResize,
  createImageToolbarItems,
  createLexionToolbar,
  imageMenuShouldShow,
  injectLexionToolbarStyles,
  lexionImageResizeClassNames,
  lexionImageResizeStyles,
  lexionToolbarAppearance,
  type LexionToolbar
} from "@lexion-rte/ui";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  vi.restoreAllMocks();
});

const setup = (
  html: string,
  withResize = false
): { editor: LexionEditor; web: LexionWebEditor; host: HTMLElement; toolbar: LexionToolbar } => {
  const editor = new LexionEditor({
    extensions: [
      StarterKit.configure({ image: { figure: true }, trailingNode: false }),
      ...(withResize ? [ImageResize] : [])
    ]
  });
  fromHTML(editor, html);
  const element = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(host, element);
  const web = createLexionWebEditor({ element, editor });
  const toolbar = createLexionToolbar({ element: host, editor, items: createImageToolbarItems() });
  cleanups.push(() => {
    toolbar.destroy();
    web.destroy();
    editor.destroy();
  });
  return { editor, web, host, toolbar };
};

const posOf = (editor: LexionEditor, type: string): number => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.type.name === type) found = pos;
  });
  return found;
};
const selectNode = (editor: LexionEditor, type: string): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, posOf(editor, type)))
  );
};
const button = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.itemIdAttribute}="${id}"]`
  );
  if (!element) throw new Error(`Missing toolbar button: ${id}`);
  return element;
};
const option = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}="${id}"]`
  );
  if (!element) throw new Error(`Missing option: ${id}`);
  return element;
};
const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');

describe("image toolbar", () => {
  test("placement buttons show and change the placement, converting node types", () => {
    const { editor, host } = setup('<p>text <img src="/a.png"></p>');
    selectNode(editor, "image");
    expect(button(host, "image-inline").getAttribute("aria-pressed")).toBe("true");
    expect(button(host, "image-wrap-left").getAttribute("aria-pressed")).toBe("false");
    // Caption and size need a block image.
    expect(button(host, "image-caption").disabled).toBe(true);
    expect(option(host, "size-50_").disabled).toBe(true);

    button(host, "image-wrap-left").click();
    expect(getImagePlacement(editor.state)).toBe("alignLeft");
    expect(button(host, "image-wrap-left").getAttribute("aria-pressed")).toBe("true");
    expect(button(host, "image-inline").getAttribute("aria-pressed")).toBe("false");

    button(host, "image-break-text").click();
    expect(getImagePlacement(editor.state)).toBeNull();
    button(host, "image-inline").click();
    expect(getImagePlacement(editor.state)).toBe("inline");
  });

  test("caption toggle is pressed when the figure has a caption", () => {
    const { editor, host } = setup('<figure class="image"><img src="/a.png"></figure>');
    selectNode(editor, "image_figure");
    expect(button(host, "image-caption").getAttribute("aria-pressed")).toBe("false");
    button(host, "image-caption").click();
    expect(getSelectedImage(editor.state)?.hasCaption).toBe(true);
  });

  test("size presets set the figure width and show the current one", () => {
    const { editor, host } = setup('<figure class="image"><img src="/a.png"></figure>');
    selectNode(editor, "image_figure");
    expect(option(host, "original").getAttribute("aria-checked")).toBe("true");
    button(host, "image-size").click();
    option(host, "size-50_").click();
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("50%");
    expect(option(host, "size-50_").getAttribute("aria-checked")).toBe("true");
    button(host, "image-size").click();
    option(host, "original").click();
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBeNull();
  });

  test("alt text popover edits the alternative text; empty means decorative", () => {
    const { editor, host, toolbar } = setup(
      '<figure class="image"><img src="/a.png" alt="Old"></figure>'
    );
    selectNode(editor, "image_figure");
    button(host, "image-alt-text").click();
    const input = dialog()?.querySelector<HTMLInputElement>('input[name="alt"]');
    expect(input?.value).toBe("Old");
    expect(document.activeElement).toBe(input);
    expect(input?.getAttribute("aria-describedby")).toBeTruthy();
    if (!input) throw new Error("Missing alt field");
    input.value = "  Chart of results ";
    dialog()
      ?.querySelector("form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(toolbar.openPopoverId).toBeNull();
    expect(getSelectedImage(editor.state)?.attrs["alt"]).toBe("Chart of results");

    button(host, "image-alt-text").click();
    const again = dialog()?.querySelector<HTMLInputElement>('input[name="alt"]');
    if (!again) throw new Error("Missing alt field");
    again.value = "";
    dialog()
      ?.querySelector("form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(getSelectedImage(editor.state)?.attrs["alt"]).toBe("");
  });

  test("everything is disabled without a selected image", () => {
    const { host } = setup("<p>text</p>");
    for (const id of ["image-inline", "image-wrap-left", "image-caption", "image-alt-text"]) {
      expect(button(host, id).disabled, id).toBe(true);
    }
  });

  test("imageMenuShouldShow follows the selection", () => {
    const { editor } = setup('<p>text <img src="/a.png"></p>');
    expect(imageMenuShouldShow({ view: { editable: true }, state: editor.state })).toBe(false);
    selectNode(editor, "image");
    expect(imageMenuShouldShow({ view: { editable: true }, state: editor.state })).toBe(true);
    expect(imageMenuShouldShow({ view: { editable: false }, state: editor.state })).toBe(false);
  });
});

describe("ImageResize", () => {
  const overlay = (): HTMLElement | null =>
    document.querySelector<HTMLElement>(`.${lexionImageResizeClassNames.overlay}`);

  test("shows handles on a selected figure and sets a percentage width on release", () => {
    const { editor, web } = setup(
      '<p>x</p><figure class="image"><img src="/a.png"></figure>',
      true
    );
    // jsdom has no layout: give the figure 200px in a 400px editor.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      const width = this.tagName === "FIGURE" ? 200 : this.tagName === "IMG" ? 200 : 400;
      return {
        top: 10,
        left: 20,
        width,
        height: 100,
        right: 20 + width,
        bottom: 110,
        x: 20,
        y: 10,
        toJSON: () => ({})
      };
    });
    vi.spyOn(web.editor.view?.dom as HTMLElement, "clientWidth", "get").mockReturnValue(400);

    expect(overlay()?.hidden).toBe(true);
    selectNode(editor, "image_figure");
    expect(overlay()?.hidden).toBe(false);
    expect(overlay()?.getAttribute("aria-hidden")).toBe("true");
    expect(overlay()?.style.width).toBe("200px");

    const handle = overlay()?.querySelector<HTMLElement>('[data-corner="bottom-right"]');
    if (!handle) throw new Error("Missing handle");
    handle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 220, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 320 }));
    // Preview only until release.
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBeNull();
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 320 }));
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("75%");
  });

  test("adds its styles when the toolbar styles are injected after the editor mounts", () => {
    const { editor } = setup('<figure class="image"><img src="/a.png"></figure>', true);
    injectLexionToolbarStyles();
    const resizeStyles = (): HTMLElement | null =>
      document.getElementById("lexion-toolbar-ui-styles-image-resize");
    expect(resizeStyles()).toBeNull();
    selectNode(editor, "image_figure");
    expect(resizeStyles()?.textContent).toBe(lexionImageResizeStyles);
  });

  test("a drag starts from the image width when the image is narrower than its figure", () => {
    const { editor, web } = setup('<figure class="image"><img src="/a.png"></figure>', true);
    // A 100px image in a 400px figure and editor.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      const width = this.tagName === "IMG" ? 100 : 400;
      return {
        top: 0,
        left: 0,
        width,
        height: 100,
        right: width,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({})
      };
    });
    vi.spyOn(web.editor.view?.dom as HTMLElement, "clientWidth", "get").mockReturnValue(400);
    selectNode(editor, "image_figure");
    const handle = overlay()?.querySelector<HTMLElement>('[data-corner="bottom-right"]');
    if (!handle) throw new Error("Missing handle");
    handle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 100, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 200 }));
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 200 }));
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("50%");
  });

  test("a left handle shrinks when dragged right, never past the editor width", () => {
    const { editor, web } = setup('<figure class="image"><img src="/a.png"></figure>', true);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 0,
      left: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    vi.spyOn(web.editor.view?.dom as HTMLElement, "clientWidth", "get").mockReturnValue(400);
    selectNode(editor, "image_figure");
    const left = overlay()?.querySelector<HTMLElement>('[data-corner="top-left"]');
    if (!left) throw new Error("Missing handle");
    left.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 0, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 100 }));
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 100 }));
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("25%");

    selectNode(editor, "image_figure");
    const right = overlay()?.querySelector<HTMLElement>('[data-corner="top-right"]');
    right?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 0, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 5000 }));
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 5000 }));
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("100%");
  });

  /** A 200px figure in a 400px-wide editor content box (jsdom has no layout). */
  const sized = (web: LexionWebEditor, padding = 0): HTMLElement => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 0,
      left: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    const dom = web.editor.view?.dom as HTMLElement;
    dom.style.paddingLeft = `${padding}px`;
    dom.style.paddingRight = `${padding}px`;
    vi.spyOn(dom, "clientWidth", "get").mockReturnValue(400 + 2 * padding);
    return dom;
  };
  const handle = (corner = "bottom-right"): HTMLElement => {
    const found = overlay()?.querySelector<HTMLElement>(`[data-corner="${corner}"]`);
    if (!found) throw new Error("Missing handle");
    return found;
  };
  const figureSelected = (editor: LexionEditor): boolean =>
    editor.state.selection instanceof NodeSelection &&
    editor.state.selection.node.type.name === "image_figure";

  test("the drag previews with a decoration, keeping the figure selected and the document unchanged", () => {
    const { editor, web } = setup(
      '<p>x</p><figure class="image"><img src="/a.png"></figure>',
      true
    );
    sized(web);
    selectNode(editor, "image_figure");
    const before = editor.state.doc;
    handle().dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, clientX: 200, button: 0 })
    );
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 260 }));

    const figure = web.editor.view?.dom.querySelector("figure");
    expect(figure?.classList.contains(lexionImageResizeClassNames.preview)).toBe(true);
    expect(figure?.classList.contains("image_resized")).toBe(true);
    expect(figure?.getAttribute("style")).toContain("--lexion-image-resize-width: 65%");
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(figureSelected(editor)).toBe(true);
    expect(overlay()?.hidden).toBe(false);

    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 260 }));
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("65%");
    expect(figureSelected(editor)).toBe(true);
    const after = web.editor.view?.dom.querySelector("figure");
    expect(after?.classList.contains(lexionImageResizeClassNames.preview)).toBe(false);
    expect(after?.style.width).toBe("65%");
    expect(after?.getAttribute("style")).not.toContain("--lexion-image-resize-width");
    expect(overlay()?.hidden).toBe(false);
    // The preview is not in the history: one undo step restores the size.
    editor.commands.undo();
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBeNull();
  });

  test("removing the preview keeps the figure's own width and class", () => {
    const { editor, web } = setup(
      '<p>x</p><figure class="image image_resized" style="width: 50%"><img src="/a.png"></figure>',
      true
    );
    sized(web);
    selectNode(editor, "image_figure");
    handle().dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, clientX: 200, button: 0 })
    );
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 300 }));
    document.dispatchEvent(new MouseEvent("pointercancel", { clientX: 300 }));

    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("50%");
    const figure = web.editor.view?.dom.querySelector("figure");
    expect(figure?.classList.contains("image_resized")).toBe(true);
    expect(figure?.classList.contains(lexionImageResizeClassNames.preview)).toBe(false);
    expect(figure?.style.width).toBe("50%");
    expect(figureSelected(editor)).toBe(true);
  });

  test("a click on a handle changes nothing and keeps the figure selected", () => {
    const { editor, web } = setup(
      '<p>x</p><figure class="image"><img src="/a.png"></figure>',
      true
    );
    sized(web);
    selectNode(editor, "image_figure");
    const before = editor.state.doc;
    handle().dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, clientX: 200, button: 0 })
    );
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 201 }));
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 201 }));
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(figureSelected(editor)).toBe(true);
    expect(overlay()?.hidden).toBe(false);
  });

  test("the width is a percentage of the content box, without the editor's padding", () => {
    const { editor, web } = setup(
      '<p>x</p><figure class="image"><img src="/a.png"></figure>',
      true
    );
    sized(web, 12);
    selectNode(editor, "image_figure");
    handle().dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, clientX: 200, button: 0 })
    );
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 300 }));
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 300 }));
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("75%");
  });

  test("the click that ends a handle gesture is swallowed", () => {
    const { editor, web } = setup(
      '<p>x</p><figure class="image"><img src="/a.png"></figure>',
      true
    );
    sized(web);
    selectNode(editor, "image_figure");
    const onClick = vi.fn();
    document.addEventListener("click", onClick);
    cleanups.push(() => document.removeEventListener("click", onClick));
    handle().dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, clientX: 200, button: 0 })
    );
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 260 }));
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 260 }));
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    web.editor.view?.dom.dispatchEvent(click);
    expect(onClick).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(true);
    // Only that one click.
    web.editor.view?.dom.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("shows handles when the figure's image or a cursor in it is selected, not in the caption", () => {
    const { editor } = setup(
      '<p>x</p><figure class="image"><img src="/a.png"><figcaption>cap</figcaption></figure>',
      true
    );
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1))
    );
    expect(overlay()?.hidden).toBe(true);
    selectNode(editor, "image_figure_image");
    expect(overlay()?.hidden).toBe(false);
    const caption = posOf(editor, "image_caption");
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, caption + 2))
    );
    expect(overlay()?.hidden).toBe(true);
  });

  test("dragging from the selected image resizes its figure and selects the figure", () => {
    const { editor, web } = setup(
      '<p>x</p><figure class="image"><img src="/a.png"></figure>',
      true
    );
    sized(web);
    selectNode(editor, "image_figure_image");
    handle().dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, clientX: 200, button: 0 })
    );
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: 220 }));
    document.dispatchEvent(new MouseEvent("pointerup", { clientX: 220 }));
    expect(getSelectedImage(editor.state)?.figure?.["width"]).toBe("55%");
    expect(figureSelected(editor)).toBe(true);
  });

  test("hides for inline images, read-only views, and is removed on destroy", () => {
    const { editor, web } = setup(
      '<p>x <img src="/a.png"></p><figure class="image"><img src="/b.png"></figure>',
      true
    );
    selectNode(editor, "image");
    expect(overlay()?.hidden).toBe(true);
    web.setReadOnly(true);
    selectNode(editor, "image_figure");
    expect(overlay()?.hidden).toBe(true);
    web.setReadOnly(false);
    selectNode(editor, "image_figure");
    expect(overlay()?.hidden).toBe(false);
    cleanups.splice(0).forEach((cleanup) => cleanup());
    expect(overlay()).toBeNull();
  });
});
