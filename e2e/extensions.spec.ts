import { expect, test, type Locator, type Page } from "@playwright/test";

import { editorJSON, openExample } from "./helpers";

/** Puts the cursor in `element`'s text at `offset` (default: the end). */
const placeCursorIn = async (element: Locator, offset?: number): Promise<void> => {
  await element.evaluate((target, at) => {
    const walker = target.ownerDocument.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    let text: Node | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) text = node;
    if (!text) throw new Error("No text");
    (target.closest(".ProseMirror") as HTMLElement).focus();
    const range = target.ownerDocument.createRange();
    range.setStart(text, at ?? text.textContent!.length);
    range.collapse(true);
    const selection = target.ownerDocument.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  }, offset);
};

/** Selects the text `value` inside `element`. */
const selectText = async (element: Locator, value: string): Promise<void> => {
  await element.evaluate((target, wanted) => {
    const walker = target.ownerDocument.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(wanted);
      if (at < 0) continue;
      (target.closest(".ProseMirror") as HTMLElement).focus();
      const range = target.ownerDocument.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + wanted.length);
      const selection = target.ownerDocument.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    throw new Error(`No text ${wanted}`);
  }, value);
};

const toggleOf = (editor: Locator) => editor.locator(".lexion-details__toggle");

const blockOf = (page: Page) => async (index: number) =>
  ((await editorJSON(page))["content"] as Array<Record<string, unknown>>)[index];

test.describe("Sections & Outline", () => {
  test("details: the toggle hides and shows the content", async ({ page }) => {
    const editor = await openExample(page, "outline");
    const details = editor.locator(".lexion-details");
    const toggle = details.locator(".lexion-details__toggle");
    const body = details.locator("[data-type='detailsContent']");

    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(body).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(body).toBeHidden();
    expect(((await blockOf(page)(3)) as { attrs: { open: boolean } }).attrs.open).toBe(false);

    await toggle.click();
    await expect(body).toBeVisible();
  });

  test("details: Enter in the summary moves to the start of the content", async ({ page }) => {
    const editor = await openExample(page, "outline");
    await placeCursorIn(editor.locator(".lexion-details summary"));
    await toggleOf(editor).click();
    await expect(toggleOf(editor)).toHaveAttribute("aria-expanded", "false");
    await placeCursorIn(editor.locator(".lexion-details summary"));
    await page.keyboard.press("Enter");
    await expect(toggleOf(editor)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.type("Now: ");
    await expect(editor.locator("[data-type='detailsContent'] p").first()).toHaveText(
      "Now: This text hides when the section is closed."
    );
    await expect(editor.locator(".lexion-details summary")).toHaveText("Click the arrow");
  });

  test("table of contents: follows the headings and jumps on click", async ({ page }) => {
    const editor = await openExample(page, "outline");
    const links = page.locator(".demo-outline .lexion-toc__link");
    await expect(links).toHaveText([
      "Project notes",
      "Collapsible section",
      "Comments",
      "Invisible characters"
    ]);

    await placeCursorIn(editor.locator("h1"));
    await page.keyboard.type(" 2026");
    await expect(links.first()).toHaveText("Project notes 2026");

    await links.nth(2).click();
    await expect(page.locator(".demo-outline .lexion-toc__item--active")).toHaveText("Comments");
    await page.keyboard.type("My ");
    await expect(editor.locator("h2").nth(1)).toHaveText("My Comments");
  });

  test("invisible characters: the toolbar toggle shows markers", async ({ page }) => {
    const editor = await openExample(page, "outline");
    const paragraph = editor.locator(".lexion-invisible-paragraph").first();
    await expect(paragraph).toHaveCount(0);

    await page.getByRole("button", { name: "Show invisible characters" }).click();
    await expect(editor.locator(".lexion-invisible-paragraph").first()).toBeAttached();
    const marker = await editor
      .locator(".lexion-invisible-space")
      .first()
      .evaluate((element) => getComputedStyle(element, "::before").content);
    expect(marker).toBe('"·"');

    await page.getByRole("button", { name: "Show invisible characters" }).click();
    await expect(editor.locator(".lexion-invisible-space")).toHaveCount(0);
  });

  test("comments: Add comment anchors a styled id to the selection", async ({ page }) => {
    const editor = await openExample(page, "outline");
    await selectText(editor.locator("p", { hasText: "press Add comment" }), "Add comment");
    await page.getByRole("button", { name: "Add comment" }).click();

    const comment = editor.locator("[data-comment-id='comment-1']");
    await expect(comment).toHaveText("Add comment");
    const background = await comment.evaluate(
      (element) => getComputedStyle(element).backgroundColor
    );
    expect(background).not.toBe("rgba(0, 0, 0, 0)");
  });
});

test.describe("Math, Media, Ruby, Emoji", () => {
  test.beforeEach(async ({ page }) => {
    // Keep the test offline: the embedded player is not needed.
    await page.route(/youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com/, (route) =>
      route.abort()
    );
  });

  test("math: double-click edits a formula, Enter saves it", async ({ page }) => {
    const editor = await openExample(page, "rich-content");
    const formula = editor.locator(".lexion-math--inline").first();
    await expect(formula).toHaveText("E = mc^2");

    await formula.dblclick();
    const source = formula.locator(".lexion-math__source");
    await expect(source).toBeFocused();
    await source.fill("a^2 + b^2");
    await source.press("Enter");

    await expect(formula.locator(".lexion-math__source")).toHaveCount(0);
    await expect(formula).toHaveText("a^2 + b^2");
    const first = (await blockOf(page)(0)) as { content: Array<{ attrs?: { latex?: string } }> };
    expect(first.content[1]?.attrs?.latex).toBe("a^2 + b^2");
  });

  test("math: Escape cancels an edit", async ({ page }) => {
    const editor = await openExample(page, "rich-content");
    const formula = editor.locator(".lexion-math--block").first();
    await formula.dblclick();
    const source = formula.locator(".lexion-math__source");
    await expect(source).toBeFocused();
    await source.fill("changed");
    await source.press("Escape");
    await expect(formula).toHaveText("\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}");
  });

  test("math: typing $x^2$ inserts an inline formula", async ({ page }) => {
    const editor = await openExample(page, "rich-content");
    await placeCursorIn(editor.locator("p").last());
    await page.keyboard.type(" $x^2$");
    await expect(editor.locator(".lexion-math--inline")).toHaveCount(2);
    await expect(editor.locator(".lexion-math--inline").last()).toHaveText("x^2");
  });

  test("ruby: annotations render over their base text", async ({ page }) => {
    const editor = await openExample(page, "rich-content");
    const ruby = editor.locator("ruby").first();
    await expect(ruby.locator("rt")).toHaveText(["かん", "じ"]);
    const display = await ruby.evaluate((element) => getComputedStyle(element).display);
    expect(display).toBe("ruby");
  });

  test("video: the player gets clicks only once the video is selected", async ({ page }) => {
    const editor = await openExample(page, "rich-content");
    const video = editor.locator(".lexion-video");
    const iframe = video.locator("iframe");
    await expect(iframe).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ"
    );
    const pointerEvents = () =>
      iframe.evaluate((element) => getComputedStyle(element).pointerEvents);
    expect(await pointerEvents()).toBe("none");

    await video.click();
    await expect(video).toHaveClass(/ProseMirror-selectednode/);
    expect(await pointerEvents()).not.toBe("none");
  });

  test("emoji: :tada then Enter inserts the emoji", async ({ page }) => {
    const editor = await openExample(page, "rich-content");
    await placeCursorIn(editor.locator("p").last());
    await page.keyboard.type(" :tada");
    const menu = page.locator(".lexion-suggestion-menu");
    await expect(menu).toBeVisible();
    await expect(menu.locator("[aria-selected='true']")).toContainText("🎉");
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(editor.locator("p").last()).toContainText("🎉");
    await expect(editor.locator("p").last()).not.toContainText(":tada");
  });
});
