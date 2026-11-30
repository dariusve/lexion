import { describe, expect, test } from "vitest";

import * as core from "@lexion-rte/core";
import { LexionEditor } from "@lexion-rte/core";
import * as web from "@lexion-rte/web";

describe("status bar helpers", () => {
  test("live in @lexion-rte/web", () => {
    expect(web.lexionStatusBarAppearance.className).toBe("lexion-editor-status-bar");
    expect(
      web.splitStatusBarItems([
        { key: "a", text: "A" },
        { key: "b", text: "B", align: "end" }
      ])
    ).toEqual({ start: [{ key: "a", text: "A" }], end: [{ key: "b", text: "B", align: "end" }] });
    expect(web.getStatusBarGroupClassName("end")).toBe(
      "lexion-editor-status-bar-group lexion-editor-status-bar-group--end"
    );
    expect(web.getStatusBarItemClassName({ key: "x", text: "x", className: "extra" })).toBe(
      "lexion-editor-status-item extra"
    );
    expect(web.lexionStatusBarStyles).toContain(`.${core.LEXION_BRANDING_CLASS_NAME}`);
    expect(web.lexionWebEditorStyles).toContain(web.lexionStatusBarStyles);
  });

  test("the deprecated core exports still work and match", () => {
    expect(core.lexionStatusBarStyles).toBe(web.lexionStatusBarStyles);
    expect(core.lexionStatusBarAppearance.className).toBe(web.lexionStatusBarAppearance.className);
    expect(core.lexionStatusBarAppearance.style).toBeDefined();
    const items = [
      { key: "a", text: "A" },
      { key: "b", text: "B", align: "end" as const }
    ];
    expect(core.splitStatusBarItems(items)).toEqual(web.splitStatusBarItems(items));
    expect(core.getStatusBarGroupClassName("start")).toBe(web.getStatusBarGroupClassName("start"));
    expect(core.getStatusBarItemClassName(items[0]!)).toBe(
      web.getStatusBarItemClassName(items[0]!)
    );
  });

  test("branding stays on by default", () => {
    const editor = new LexionEditor();
    expect(editor.getStatusBarItems()).toEqual([core.lexionBrandingStatusItem]);
    editor.destroy();
  });
});
