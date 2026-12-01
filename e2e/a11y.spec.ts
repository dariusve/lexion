import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { openExample } from "./helpers.js";

// axe-core (WCAG 2.1 A/AA) on every live example: the editor, toolbars, menus and status bar.
// The rest of the docs site is not under test. One engine is enough for markup checks.
test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "Chromium only");

const examples = [
  "starter-kit",
  "placeholder",
  "text-formatting",
  "links",
  "task-list",
  "images",
  "tables",
  "code-blocks",
  "mentions",
  "menus",
  "utilities",
  "markdown"
];

for (const name of examples) {
  test(`example "${name}" has no WCAG A/AA violations`, async ({ page }) => {
    const editor = await openExample(page, name);
    await editor.focus();
    const results = await new AxeBuilder({ page })
      .include("#demo-host")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const summary = results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(" "))
    }));
    expect(summary).toEqual([]);
  });
}

test("the editable area is a labelled, multiline textbox", async ({ page }) => {
  const editor = await openExample(page, "starter-kit");
  await expect(editor).toHaveAttribute("role", "textbox");
  await expect(editor).toHaveAttribute("aria-multiline", "true");
  await expect(editor).toHaveAccessibleName(/.+/);
});

test("the toolbar is reachable and operable with the keyboard", async ({ page }) => {
  await openExample(page, "starter-kit");
  const toolbar = page.getByRole("toolbar");
  await expect(toolbar).toHaveAccessibleName(/.+/);
  const bold = toolbar.getByRole("button", { name: "Bold" });
  await bold.focus();
  await page.keyboard.press("Enter");
  await expect(bold).toHaveAttribute("aria-pressed", "true");
});
