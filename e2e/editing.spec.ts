import { expect, test } from "@playwright/test";

import { blockTypes, editorJSON, openExample, placeCursorAtEnd } from "./helpers.js";

test.describe("editing (starter kit)", () => {
  test("typing, Markdown shortcuts, marks and undo", async ({ page }) => {
    const editor = await openExample(page, "starter-kit");
    await placeCursorAtEnd(editor, 2);

    await page.keyboard.press("Enter");
    await page.keyboard.type("## Title");
    await expect(editor.locator("h2", { hasText: "Title" })).toBeVisible();

    await page.keyboard.press("Enter");
    await page.keyboard.type("- first");
    await page.keyboard.press("Enter");
    await page.keyboard.type("second");
    await expect(editor.locator("ul > li")).toHaveCount(2);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");

    await page.keyboard.press("ControlOrMeta+b");
    await page.keyboard.type("bold");
    await page.keyboard.press("ControlOrMeta+b");
    await page.keyboard.type(" plain");
    await expect(editor.locator("strong")).toHaveText("bold");

    // The starter kit keeps an empty trailing paragraph after the last block.
    expect((await blockTypes(page)).slice(0, 6)).toEqual([
      "heading",
      "paragraph",
      "paragraph",
      "heading",
      "bullet_list",
      "paragraph"
    ]);

    await placeCursorAtEnd(editor, 5);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor.locator("strong")).toHaveCount(0);
  });

  test("toolbar buttons toggle marks and show their state", async ({ page }) => {
    const editor = await openExample(page, "starter-kit");
    await placeCursorAtEnd(editor, 2);
    await page.keyboard.press("Enter");

    const bold = page.getByRole("button", { name: "Bold" });
    await bold.click();
    await expect(bold).toHaveAttribute("aria-pressed", "true");
    await editor.focus();
    await page.keyboard.type("via toolbar");
    await expect(editor.locator("strong")).toHaveText("via toolbar");
  });

  test("Enter and Backspace keep the document consistent", async ({ page }) => {
    const editor = await openExample(page, "starter-kit");
    await placeCursorAtEnd(editor, 0);
    await page.keyboard.press("Enter");
    await page.keyboard.type("x");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    expect(await blockTypes(page)).toEqual(["heading", "paragraph", "paragraph"]);
    const json = await editorJSON(page);
    expect(JSON.stringify(json)).toContain("Starter kit");
  });
});

test.describe("placeholder", () => {
  test("shows per empty node and disappears while typing", async ({ page }) => {
    const editor = await openExample(page, "placeholder");
    const heading = editor.locator("h1");
    await expect(heading).toHaveAttribute("data-placeholder", "What's the title?");
    await placeCursorAtEnd(editor, 0);
    await page.keyboard.type("Hello");
    await expect(heading).toHaveText("Hello");
    await expect(heading).not.toHaveAttribute("data-placeholder", /.+/);
  });
});

test.describe("task list", () => {
  test("clicking a checkbox toggles the item", async ({ page }) => {
    await openExample(page, "task-list");
    const checkbox = page.locator("#demo-host .ProseMirror input[type='checkbox']").first();
    const before = await checkbox.isChecked();
    await checkbox.click();
    await expect(checkbox).toBeChecked({ checked: !before });
  });
});
