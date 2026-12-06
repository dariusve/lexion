import { expect, test, type Locator, type Page } from "@playwright/test";

// The Vue 3 sample (`apps/vue-sample`): `<LexionEditorView>` with the starter kit, and a
// "Save & reload" panel that rebuilds the editor from saved JSON.
const sampleUrl = "http://localhost:4176/";

const openSample = async (page: Page): Promise<Locator> => {
  await page.goto(sampleUrl);
  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  return editor;
};

/** The list structure as an outline: one "depth:tag:text" line per item. */
const listOutline = (editor: Locator): Promise<string[]> =>
  editor.evaluate((root) => {
    const lines: string[] = [];
    const walk = (list: Element, depth: number) => {
      for (const item of Array.from(list.children)) {
        const text = item.querySelector(":scope > p")?.textContent ?? "";
        lines.push(`${depth}:${list.tagName.toLowerCase()}:${text}`);
        for (const child of Array.from(item.children)) {
          if (child.tagName === "UL" || child.tagName === "OL") walk(child, depth + 1);
        }
      }
    };
    for (const list of Array.from(root.querySelectorAll(":scope > ul, :scope > ol"))) {
      walk(list, 0);
    }
    return lines;
  });

const nestedOutline = [
  "0:ul:Parent",
  "1:ul:Child",
  "0:ol:Level 1",
  "1:ul:Level 2",
  "2:ol:Level 3",
  "1:ul:Level 2, second item",
  "0:ol:Level 1, second item"
];

test.describe("Vue 3 save & reload", () => {
  test("nested lists keep their hierarchy through saved JSON", async ({ page }) => {
    const editor = await openSample(page);
    const status = page.locator(".round-trip");

    await page.getByRole("button", { name: "Load nested lists" }).click();
    await expect.poll(() => listOutline(editor)).toEqual(nestedOutline);

    await page.getByRole("button", { name: "Save JSON" }).click();
    await expect(status).toHaveText("Saved. Recreate the editor to compare.");
    const savedJson = JSON.parse(
      (await page.locator(".saved-json").textContent()) ?? ""
    ) as unknown;

    const before = await editor.elementHandle();
    await page.getByRole("button", { name: "Recreate editor from saved JSON" }).click();
    await expect(status).toHaveText("Reloaded document matches the saved JSON and HTML.");
    // A new editor, not the old one.
    expect(await before!.evaluate((element) => element.isConnected)).toBe(false);
    await expect.poll(() => listOutline(editor)).toEqual(nestedOutline);

    // The parent's JSON is the saved JSON.
    const current = page.locator("pre").first();
    expect(JSON.parse((await current.textContent()) ?? "")).toEqual(savedJson);
  });

  test("an indented item survives a save & reload", async ({ page }) => {
    const editor = await openSample(page);
    // Indent the second item of the starter list under the first.
    const item = editor.locator("li p", { hasText: "Place the cursor here" });
    await item.click();
    await page.getByRole("button", { name: "Indent" }).click();
    const indented = [
      "0:ul:Parent list item",
      "1:ul:Place the cursor here to test indent, then outdent."
    ];
    await expect.poll(() => listOutline(editor)).toEqual(indented);

    await page.getByRole("button", { name: "Save JSON" }).click();
    await page.getByRole("button", { name: "Recreate editor from saved JSON" }).click();
    await expect(page.locator(".round-trip")).toHaveText(
      "Reloaded document matches the saved JSON and HTML."
    );
    await expect.poll(() => listOutline(editor)).toEqual(indented);
  });
});
