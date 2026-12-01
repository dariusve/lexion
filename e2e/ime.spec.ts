import { expect, test, type CDPSession, type Page } from "@playwright/test";

import { editorJSON, openExample, placeCursorAtEnd } from "./helpers.js";

// IME composition through the Chrome DevTools Protocol, the same input path an operating-system
// input method (Japanese, Chinese, Korean…) takes: `compositionstart/update/end` events with the
// DOM changed by the browser, not by key presses. Other engines have no such API.
test.skip(({ browserName }) => browserName !== "chromium", "IME emulation needs CDP (Chromium)");

/** Composes `steps` (what the IME shows while typing), then commits `text`. */
const compose = async (cdp: CDPSession, steps: readonly string[], text: string) => {
  for (const step of steps) {
    await cdp.send("Input.imeSetComposition", {
      text: step,
      selectionStart: step.length,
      selectionEnd: step.length
    });
  }
  await cdp.send("Input.insertText", { text });
};

const session = (page: Page) => page.context().newCDPSession(page);

const textOf = async (page: Page, block: number): Promise<string> => {
  const json = await editorJSON(page);
  const node = (json["content"] as Array<{ content?: Array<{ text?: string }> }>)[block];
  return (node?.content ?? []).map((child) => child.text ?? "").join("");
};

test("commits Japanese composition once, at the cursor", async ({ page }) => {
  const editor = await openExample(page, "starter-kit");
  await placeCursorAtEnd(editor, 2);
  await page.keyboard.press("Enter");
  const cdp = await session(page);

  await compose(cdp, ["n", "に", "にほ", "にほん", "日本"], "日本");
  await page.keyboard.type("語");
  await expect(editor.locator("p").last()).toHaveText("日本語");
  expect(await textOf(page, 3)).toBe("日本語");
});

test("composes inside a bold word without losing the mark", async ({ page }) => {
  const editor = await openExample(page, "starter-kit");
  await placeCursorAtEnd(editor, 2);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("ab");
  await page.keyboard.press("ArrowLeft");
  const cdp = await session(page);

  await compose(cdp, ["ㅎ", "하", "한"], "한");
  await expect(editor.locator("strong")).toHaveText("a한b");
  const json = await editorJSON(page);
  const paragraph = (json["content"] as Array<{ content?: unknown[] }>)[3];
  expect(paragraph?.content).toEqual([{ type: "text", text: "a한b", marks: [{ type: "strong" }] }]);
});

test("composition in an empty node with a placeholder", async ({ page }) => {
  const editor = await openExample(page, "placeholder");
  await placeCursorAtEnd(editor, 1);
  const cdp = await session(page);

  await compose(cdp, ["z", "zh", "中", "中文"], "中文");
  const paragraph = editor.locator("p").first();
  await expect(paragraph).toHaveText("中文");
  await expect(paragraph).not.toHaveAttribute("data-placeholder", /.+/);
  expect(await textOf(page, 1)).toBe("中文");
});

test("composition is undone in one step", async ({ page }) => {
  const editor = await openExample(page, "starter-kit");
  await placeCursorAtEnd(editor, 2);
  await page.keyboard.type(" end");
  // Start a new history event, so undo only covers the composition.
  await page.waitForTimeout(600);
  const cdp = await session(page);
  await compose(cdp, ["k", "か", "かな"], "かな");
  const paragraph = editor.locator("p").nth(1);
  await expect(paragraph).toHaveText("Shortcuts: Mod-b bold, Mod-i italic, Mod-z undo. endかな");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(paragraph).toHaveText("Shortcuts: Mod-b bold, Mod-i italic, Mod-z undo. end");
});

test("cancelled composition leaves the document unchanged", async ({ page }) => {
  const editor = await openExample(page, "starter-kit");
  await placeCursorAtEnd(editor, 2);
  const before = await editorJSON(page);
  const cdp = await session(page);

  await cdp.send("Input.imeSetComposition", { text: "あ", selectionStart: 1, selectionEnd: 1 });
  await cdp.send("Input.imeSetComposition", { text: "", selectionStart: 0, selectionEnd: 0 });
  await page.keyboard.press("Escape");
  await expect(editor).not.toContainText("あ");
  expect(await editorJSON(page)).toEqual(before);
});
