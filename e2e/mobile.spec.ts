import { expect, test } from "@playwright/test";

import { blockTypes, openExample, placeCursorAtEnd } from "./helpers.js";

// Touch devices (Pixel 7, iPhone 14 emulation): tapping, typing and the toolbar.
test.skip(({ isMobile }) => !isMobile, "mobile projects only");

test("tap to focus, type and format with the toolbar", async ({ page }) => {
  const editor = await openExample(page, "starter-kit");
  await editor.locator("p").last().tap();
  await expect(editor).toBeFocused();
  await placeCursorAtEnd(editor, 2);

  await page.keyboard.press("Enter");
  await page.keyboard.type("from a phone");
  await expect(editor.locator("p").last()).toHaveText("from a phone");

  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Bold" }).tap();
  await editor.focus();
  await page.keyboard.type("bold");
  await expect(editor.locator("strong")).toHaveText("bold");
  expect(await blockTypes(page)).toEqual([
    "heading",
    "paragraph",
    "paragraph",
    "paragraph",
    "paragraph"
  ]);
});

test("the editor and toolbar fit the screen width", async ({ page }) => {
  await openExample(page, "starter-kit");
  const viewport = page.viewportSize();
  for (const selector of ["#demo-host .ProseMirror", "#demo-host [role='toolbar']"]) {
    const box = await page.locator(selector).boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box!.x, selector).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, selector).toBeLessThanOrEqual(viewport!.width + 1);
  }
});

test("tapping a task checkbox toggles it", async ({ page }) => {
  await openExample(page, "task-list");
  const checkbox = page.locator("#demo-host .ProseMirror input[type='checkbox']").nth(1);
  await expect(checkbox).not.toBeChecked();
  await checkbox.tap();
  await expect(checkbox).toBeChecked();
});
