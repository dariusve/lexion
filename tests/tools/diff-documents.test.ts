import { describe, expect, test } from "vitest";
import type { Node as DocNode } from "prosemirror-model";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { StarterKit } from "@lexion-rte/starter-kit";
import { diffDocuments, type DocumentChange } from "@lexion-rte/tools/diff";

const editor = new LexionEditor({ extensions: [StarterKit.configure({ trailingNode: false })] });
const schema = editor.schema;

const text = (value: string, marks?: unknown[]) => ({
  type: "text",
  text: value,
  ...(marks ? { marks } : {})
});
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const heading = (level: number, value: string) => ({
  type: "heading",
  attrs: { level },
  content: [text(value)]
});
const docOf = (...content: unknown[]): DocNode =>
  schema.nodeFromJSON({ type: "doc", content } as JSONDocument);

const brief = (changes: readonly DocumentChange[]) =>
  changes.map((change) => `${change.type}:${change.textA}→${change.textB}`);

describe("diffDocuments", () => {
  test("equal documents", () => {
    const a = docOf(paragraph(text("same")));
    expect(diffDocuments(a, docOf(paragraph(text("same"))))).toEqual({ equal: true, changes: [] });
  });

  test("a typo fix is a small replace with positions in both documents", () => {
    const a = docOf(paragraph(text("The quick brwn fox")));
    const b = docOf(paragraph(text("The quick brown fox")));
    const { equal, changes } = diffDocuments(a, b);
    expect(equal).toBe(false);
    expect(brief(changes)).toEqual(["replace:brwn→brown"]);
    const [change] = changes;
    expect(a.textBetween(change!.fromA, change!.toA)).toBe("brwn");
    expect(b.textBetween(change!.fromB, change!.toB)).toBe("brown");
  });

  test("inserted and deleted words", () => {
    const a = docOf(paragraph(text("one two three")));
    const b = docOf(paragraph(text("one three four")));
    expect(brief(diffDocuments(a, b).changes)).toEqual(["delete:two →", "insert:→ four"]);
  });

  test("format: the same text with other marks", () => {
    const a = docOf(paragraph(text("make this bold")));
    const b = docOf(paragraph(text("make "), text("this", [{ type: "strong" }]), text(" bold")));
    expect(brief(diffDocuments(a, b).changes)).toEqual(["format:this→this"]);
  });

  test("blocks: inserted, deleted, retyped", () => {
    const a = docOf(heading(1, "Title"), paragraph(text("keep")), paragraph(text("remove me")));
    const b = docOf(heading(2, "Title"), paragraph(text("keep")), paragraph(text("new")), {
      type: "horizontal_rule"
    });
    expect(brief(diffDocuments(a, b).changes)).toEqual([
      "block:Title→Title",
      "replace:remove me→new",
      "insert:→￼"
    ]);

    const removed = diffDocuments(
      docOf(paragraph(text("a")), paragraph(text("b"))),
      docOf(paragraph(text("a")))
    );
    expect(brief(removed.changes)).toEqual(["delete:b→"]);
    expect(removed.changes[0]?.fromB).toBe(removed.changes[0]?.toB);
  });

  test("moving a paragraph into a list is a block change", () => {
    const a = docOf(paragraph(text("item")));
    const b = docOf({
      type: "bullet_list",
      content: [{ type: "list_item", content: [paragraph(text("item"))] }]
    });
    expect(brief(diffDocuments(a, b).changes)).toEqual(["block:item→item"]);
  });

  test("CJK text is compared character by character", () => {
    const a = docOf(paragraph(text("東京へ行きます")));
    const b = docOf(paragraph(text("大阪へ行きます")));
    expect(brief(diffDocuments(a, b).changes)).toEqual(["replace:東京→大阪"]);
  });

  test("random edits: applying the changes to a's text gives b's text", () => {
    let seed = 7;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % limit;
    };
    const words = ["alpha", "beta", "gamma", "delta", "eps", "zeta", "eta", "theta"];
    for (let round = 0; round < 200; round += 1) {
      const source = Array.from({ length: 3 + random(12) }, () => words[random(words.length)]!);
      const target = [...source];
      for (let edit = 0; edit < 1 + random(4); edit += 1) {
        const at = random(target.length + 1);
        const kind = random(3);
        if (kind === 0) {
          target.splice(at, 0, words[random(words.length)]!);
        } else if (kind === 1 && target.length > 1) {
          target.splice(Math.min(at, target.length - 1), 1);
        } else {
          target[Math.min(at, target.length - 1)] = words[random(words.length)]!;
        }
      }
      const a = docOf(paragraph(text(source.join(" "))));
      const b = docOf(paragraph(text(target.join(" "))));
      const { equal, changes } = diffDocuments(a, b);
      expect(equal).toBe(source.join(" ") === target.join(" "));
      // Rebuild b's text from a's, applying changes from the end.
      let rebuilt = a.textContent;
      for (const change of [...changes].reverse()) {
        rebuilt = rebuilt.slice(0, change.fromA - 1) + change.textB + rebuilt.slice(change.toA - 1);
      }
      expect(rebuilt, `${source.join(" ")} → ${target.join(" ")}`).toBe(b.textContent);
    }
  });

  test("random block edits: every changed block is reported once, in order", () => {
    let seed = 11;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % limit;
    };
    for (let round = 0; round < 100; round += 1) {
      const source = Array.from({ length: 2 + random(8) }, (_, index) => `p${index}`);
      const target = [...source];
      const at = random(target.length);
      const kind = random(3);
      if (kind === 0) {
        target.splice(at, 0, "new");
      } else if (kind === 1) {
        target.splice(at, 1);
      } else {
        target[at] = `${target[at]}x`;
      }
      const a = docOf(...source.map((value) => paragraph(text(value))));
      const b = docOf(...target.map((value) => paragraph(text(value))));
      const changes = diffDocuments(a, b).changes;
      expect(changes).toHaveLength(1);
      const [change] = changes;
      expect(change!.fromA).toBeLessThanOrEqual(change!.toA);
      expect(change!.fromB).toBeLessThanOrEqual(change!.toB);
      expect(a.textBetween(change!.fromA, change!.toA, "\n", "\uFFFC")).toBe(change!.textA);
      expect(b.textBetween(change!.fromB, change!.toB, "\n", "\uFFFC")).toBe(change!.textB);
    }
  });

  test("a large document with one edit is fast", () => {
    const blocks = Array.from({ length: 5000 }, (_, index) =>
      paragraph(text(`Paragraph ${index} with some words in it.`))
    );
    const a = docOf(...blocks);
    const edited = [...blocks];
    edited[2500] = paragraph(text("Paragraph 2500 with other words in it."));
    const b = docOf(...edited);
    const started = performance.now();
    const { changes } = diffDocuments(a, b);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(brief(changes)).toEqual(["replace:some→other"]);
  });
});
