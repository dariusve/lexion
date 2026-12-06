import { expect, test, type Locator, type Page } from "@playwright/test";

import { placeCursorAtEnd } from "./helpers.js";

// The Vue 2 sample (`apps/vue2-sample`): `<lexion-editor v-model>` with HtmlKit, a toolbar and
// the `@lexion-rte/ui` drag handle. Its HTML value is shown live in `pre.state`.
const sampleUrl = "http://localhost:4175/";

const openSample = async (page: Page): Promise<Locator> => {
  await page.goto(sampleUrl);
  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  return editor;
};

const topLevelText = (editor: Locator): Promise<string[]> =>
  editor.evaluate((element) =>
    Array.from(element.children).map((child) => (child.textContent ?? "").trim())
  );

test.describe("Vue 2 component", () => {
  test("v-model: typing updates the parent's HTML", async ({ page }) => {
    const editor = await openSample(page);
    await placeCursorAtEnd(editor, 0);
    await page.keyboard.type(" Q4");
    await expect(page.locator("pre.state")).toContainText("<h2>Quarterly report Q4</h2>");
  });

  test("the parent's value replaces the document", async ({ page }) => {
    const editor = await openSample(page);
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(editor.locator("h2")).toHaveCount(0);
    await page.getByRole("button", { name: "Reset from parent" }).click();
    await expect(editor.locator("h2")).toHaveText("Quarterly report");
  });
});

test.describe("Vue 2 drag handle", () => {
  test.skip(({ isMobile }) => isMobile, "The drag handle follows the mouse pointer.");

  test("dragging a block by its handle moves it, and v-model follows", async ({ page }) => {
    const editor = await openSample(page);
    const last = editor.locator(":scope > p", { hasText: "Drag a block" });
    const handle = page.locator(".lexion-drag-handle");

    await last.hover();
    await expect(handle).toBeVisible();
    // Like a user: press on the handle, start dragging on it, then move to the target.
    const from = (await handle.boundingBox())!;
    const to = (await editor.locator("h2").boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    // Past the browser's drag threshold, so the drag starts on the handle.
    await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2 + 8, { steps: 4 });
    await page.mouse.move(to.x + 20, to.y + 2, { steps: 10 });
    await page.mouse.up();

    await expect.poll(async () => (await topLevelText(editor))[0]).toContain("Drag a block");
    await expect(page.locator("pre.state")).toContainText(
      "<p>Drag a block by the handle on its left to move it.</p><h2>Quarterly report</h2>"
    );

    // One undo puts it back.
    await editor.click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(async () => (await topLevelText(editor))[0]).toBe("Quarterly report");
  });

  test("no handle while read-only", async ({ page }) => {
    const editor = await openSample(page);
    await page.getByRole("button", { name: "Set Read Only" }).click();
    await editor.locator("h2").hover();
    await expect(page.locator(".lexion-drag-handle")).toBeHidden();
  });
});
