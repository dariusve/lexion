// Large-document benchmark: `pnpm bench`. Not part of `pnpm test`; numbers are reported, not
// asserted, because CI machines vary too much for fixed time limits.
import "../setup.js";

import { Selection } from "prosemirror-state";
import { bench, describe } from "vitest";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  CharacterCount,
  Focus,
  Placeholder,
  StarterKit,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  TaskList,
  Typography
} from "@lexion-rte/starter-kit";
import { renderHTML, toHTML } from "@lexion-rte/tools";
import { fromMarkdown, toMarkdown } from "@lexion-rte/tools/markdown";
import { LexionViewController } from "@lexion-rte/web";

/** Sections in the large document; each has 9 top-level blocks (~9,000 blocks, ~1 MB of JSON). */
const SECTIONS = Number(process.env["LEXION_BENCH_SECTIONS"] ?? 1000);

const text = (value: string, marks?: unknown[]) => ({
  type: "text",
  text: value,
  ...(marks ? { marks } : {})
});
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const item = (type: string, value: string, attrs?: Record<string, unknown>) => ({
  type,
  ...(attrs ? { attrs } : {}),
  content: [paragraph(text(value))]
});

const section = (index: number): unknown[] => [
  { type: "heading", attrs: { level: 2 }, content: [text(`Section ${index}`)] },
  paragraph(
    text("Some "),
    text("bold", [{ type: "strong" }]),
    text(", "),
    text("italic", [{ type: "em" }]),
    text(" and "),
    text("linked", [{ type: "link", attrs: { href: "https://lexion.dev" } }]),
    text(" text, long enough to wrap over more than one line in a typical editor column.")
  ),
  {
    type: "bullet_list",
    content: [item("list_item", "first"), item("list_item", "second"), item("list_item", "third")]
  },
  {
    type: "task_list",
    content: [item("task_item", "done", { checked: true }), item("task_item", "todo")]
  },
  { type: "blockquote", content: [paragraph(text("A quoted paragraph."))] },
  { type: "code_block", attrs: { language: "ts" }, content: [text(`const x${index} = ${index};`)] },
  {
    type: "table",
    content: [0, 1].map((row) => ({
      type: "table_row",
      content: [0, 1, 2].map((column) =>
        item(row === 0 ? "table_header" : "table_cell", `r${row}c${column}`)
      )
    }))
  },
  paragraph(text(`Closing paragraph of section ${index}.`)),
  { type: "horizontal_rule" }
];

const largeDocument = {
  type: "doc",
  content: Array.from({ length: SECTIONS }, (_, index) => section(index)).flat()
} as JSONDocument;

const extensions: LexionExtension[] = [
  StarterKit,
  TaskList,
  TaskItem,
  Table,
  TableRow,
  TableHeader,
  TableCell,
  CharacterCount,
  Placeholder,
  Focus,
  Typography
];

const createEditor = () => new LexionEditor({ extensions, doc: largeDocument, branding: false });

const editor = createEditor();
const markdown = toMarkdown(editor);
const markdownEditor = new LexionEditor({ extensions, branding: false });

/** Types one character at `position` ("start", "middle" or "end" of the document). */
const typeAt = (target: LexionEditor, position: "start" | "middle" | "end") => {
  const { doc } = target.state;
  const pos =
    position === "start" ? 2 : position === "end" ? doc.content.size - 2 : doc.content.size >> 1;
  const at = Selection.near(doc.resolve(pos)).from;
  target.dispatchTransaction(target.state.tr.insertText("a", at));
};

const options = { time: 500, warmupTime: 100 };
const slow = { time: 2000, warmupTime: 200, iterations: 5 };

describe(`large document (${SECTIONS * 9} blocks)`, () => {
  bench("create editor", () => void createEditor().destroy(), slow);
  bench("getJSON", () => void editor.getJSON(), options);
  bench("setJSON", () => editor.setJSON(largeDocument), slow);
  bench("type a character at the start", () => typeAt(editor, "start"), options);
  bench("type a character in the middle", () => typeAt(editor, "middle"), options);
  bench("type a character at the end", () => typeAt(editor, "end"), options);
  bench("toHTML (DOM serializer)", () => void toHTML(editor), slow);
  bench("renderHTML (string renderer)", () => void renderHTML(editor.doc), slow);
  bench("toMarkdown", () => void toMarkdown(editor), slow);
  bench("fromMarkdown", () => fromMarkdown(markdownEditor, markdown), slow);
});

describe("large document with a mounted view (jsdom)", () => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const viewEditor = createEditor();
  new LexionViewController({ element, editor: viewEditor });

  bench("type a character (view update)", () => typeAt(viewEditor, "middle"), options);
  bench(
    "create an editor and mount a view",
    () => {
      const host = document.createElement("div");
      document.body.appendChild(host);
      const mounted = createEditor();
      new LexionViewController({ element: host, editor: mounted }).destroy();
      mounted.destroy();
      host.remove();
    },
    slow
  );
});
