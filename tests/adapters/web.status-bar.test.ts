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

  test("branding stays on by default", () => {
    const editor = new LexionEditor();
    expect(editor.getStatusBarItems()).toEqual([core.lexionBrandingStatusItem]);
    editor.destroy();
  });
});
