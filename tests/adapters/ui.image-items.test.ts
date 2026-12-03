import { afterEach, describe, expect, test, vi } from "vitest";
import { NodeSelection } from "prosemirror-state";

import { LexionEditor } from "@lexion-rte/core";
import { StarterKit, getImagePlacement, getSelectedImage } from "@lexion-rte/starter-kit";
import { fromHTML } from "@lexion-rte/tools";
import {
  ImageResize,
  createImageToolbarItems,
  createLexionToolbar,
  imageMenuShouldShow,
  lexionImageResizeClassNames,
  lexionToolbarAppearance,
  type LexionToolbar
} from "@lexion-rte/ui";
import { createLexionWebEditor, type LexionWebEditor } from "@lexion-rte/web";

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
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
    const { editor, web } = setup('<figure class="image"><img src="/a.png"></figure>', true);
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
