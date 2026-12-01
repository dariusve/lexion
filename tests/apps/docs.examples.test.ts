import { afterEach, describe, expect, test } from "vitest";

import { examples } from "../../apps/docs/src/examples/index.js";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("docs live examples", () => {
  test("every example has a unique id, a title and its source", () => {
    const ids = examples.map((example) => example.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const example of examples) {
      expect(example.id).toMatch(/^example-[a-z-]+$/);
      expect(example.source).toContain("export const mount");
    }
  });

  test.each(examples.map((example) => [example.title, example] as const))(
    "%s mounts an editor with live output and cleans up",
    async (_title, example) => {
      const host = document.createElement("section");
      document.body.appendChild(host);
      const { mount } = await example.load();
      const demo = mount(host);

      expect(host.querySelector(".ProseMirror")).not.toBeNull();
      expect(host.querySelector(".demo-output-body")?.textContent?.length).toBeGreaterThan(0);
      expect(demo.editor.isDestroyed).toBe(false);

      demo.destroy();
      expect(demo.editor.isDestroyed).toBe(true);
      expect(host.childElementCount).toBe(0);
    }
  );
});
