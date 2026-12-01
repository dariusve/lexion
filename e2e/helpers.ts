import { expect, type Locator, type Page } from "@playwright/test";

/** Opens a docs example (`apps/docs/src/examples/<name>.ts`) and waits for its editor. */
export const openExample = async (page: Page, name: string): Promise<Locator> => {
  await page.goto(`/#example-${name}`);
  const editor = page.locator("#demo-host .ProseMirror");
  await expect(editor).toBeVisible();
  return editor;
};

/** The demo's live JSON output (the editor's `getJSON()`). */
export const editorJSON = async (page: Page): Promise<Record<string, unknown>> => {
  await page.locator(".demo-output-tab[data-output='json']").click();
  return JSON.parse(await page.locator(".demo-output-body").innerText()) as Record<string, unknown>;
};

/** Top-level block types of the editor document. */
export const blockTypes = async (page: Page): Promise<string[]> => {
  const json = await editorJSON(page);
  return (json["content"] as Array<{ type: string }>).map((block) => block.type);
};

/** Puts the cursor at the end of the given block (0-based) of the editor. */
export const placeCursorAtEnd = async (editor: Locator, block = 0): Promise<void> => {
  await editor.evaluate((element, index) => {
    const target = element.children[index];
    if (!target) throw new Error(`No block ${index}`);
    (element as HTMLElement).focus();
    const selection = element.ownerDocument.getSelection();
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }, block);
};
