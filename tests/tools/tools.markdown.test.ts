import { describe, expect, test } from "vitest";
import { Schema } from "prosemirror-model";

import { LexionEditor, Node, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  Highlight,
  Mention,
  StarterKit,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  TaskList
} from "@lexion-rte/starter-kit";
import {
  fromMarkdown,
  parseMarkdown,
  serializeMarkdown,
  toMarkdown,
  type MarkdownNodeSpec
} from "@lexion-rte/tools/markdown";

const allExtensions: LexionExtension[] = [
  StarterKit,
  Table,
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem,
  Mention,
  Highlight
];

const editorFor = (markdown: string, extensions: LexionExtension[] = allExtensions) => {
  const editor = new LexionEditor({ extensions });
  fromMarkdown(editor, markdown);
  return editor;
};

/** Parse, then serialize again. */
const roundTrip = (markdown: string, extensions?: LexionExtension[]): string =>
  toMarkdown(editorFor(markdown, extensions));

const types = (editor: LexionEditor): string[] => {
  const names: string[] = [];
  editor.doc.forEach((node) => names.push(node.type.name));
  // Drop the starter kit's empty trailing paragraph.
  const last = editor.doc.lastChild;
  return last?.type.name === "paragraph" && last.content.size === 0 ? names.slice(0, -1) : names;
};

describe("Markdown round trips", () => {
  test.each([
    ["paragraphs", "one\n\ntwo"],
    ["headings", "# Title\n\n## Sub\n\n###### Six"],
    ["marks", '*em* **strong** `code` ~~strike~~ [link](https://a.dev "Title")'],
    ["nested marks", "***both*** and **bold *em***"],
    ["blockquote", "> quoted\n>\n> > nested"],
    ["bullet list", "* one\n* two\n  * nested"],
    ["ordered list", "3. three\n4. four"],
    ["horizontal rule", "a\n\n---\n\nb"],
    ["hard break", "line\\\nbreak"],
    ["image", '![alt text](/img.png "Title")'],
    ["code block with language", "```ts\nconst a = 1;\n```"],
    ["code block without language", "```\nplain\n```"],
    ["escaped characters", "1\\. not a list \\*not em\\*"]
  ])("%s", (_name, markdown) => {
    expect(roundTrip(markdown)).toBe(markdown);
  });

  test("tables (GFM) with header cells and inline formatting", () => {
    const markdown = "| Name | **Role** |\n| --- | --- |\n| Ada | a \\| b |\n| Bob |  |";
    const editor = editorFor(markdown);
    expect(types(editor)).toEqual(["table"]);
    const table = editor.doc.firstChild!;
    expect(table.child(0).child(0).type.name).toBe("table_header");
    expect(table.child(1).child(0).type.name).toBe("table_cell");
    expect(table.child(1).child(1).textContent).toBe("a | b");
    expect(toMarkdown(editor)).toBe(markdown);
  });

  test("task lists (GFM)", () => {
    const markdown = "- [ ] todo\n- [x] done\n  - [ ] nested";
    const editor = editorFor(markdown);
    expect(types(editor)).toEqual(["task_list"]);
    const list = editor.doc.firstChild!;
    expect(list.child(0).attrs["checked"]).toBe(false);
    expect(list.child(1).attrs["checked"]).toBe(true);
    expect(list.child(0).textContent).toBe("todo");
    expect(toMarkdown(editor)).toBe(markdown);
  });

  test("a list mixing tasks and plain items stays a bullet list", () => {
    const editor = editorFor("- [ ] task\n- plain");
    expect(types(editor)).toEqual(["bullet_list"]);
    expect(editor.doc.firstChild?.child(0).textContent).toBe("[ ] task");
  });

  test("fences longer than backtick runs in the code", () => {
    const editor = new LexionEditor({
      extensions: [StarterKit],
      doc: {
        type: "doc",
        content: [
          {
            type: "code_block",
            attrs: { language: "md" },
            content: [{ type: "text", text: "```js\nx\n```" }]
          }
        ]
      }
    });
    const markdown = toMarkdown(editor);
    expect(markdown).toBe("````md\n```js\nx\n```\n````");
    expect(roundTrip(markdown, [StarterKit])).toBe(markdown);
  });
});

describe("Markdown export", () => {
  test("formatting Markdown cannot express keeps its text", () => {
    const doc: JSONDocument = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "under", marks: [{ type: "underline" }] },
            { type: "text", text: " " },
            { type: "text", text: "mark", marks: [{ type: "highlight" }] },
            { type: "text", text: " hi " },
            { type: "mention", attrs: { id: "1", label: "ada" } }
          ]
        }
      ]
    };
    const editor = new LexionEditor({ extensions: allExtensions, doc });
    expect(toMarkdown(editor)).toBe("under mark hi @ada");
  });

  test("loose lists with tightLists: false", () => {
    const editor = editorFor("* a\n* b");
    expect(toMarkdown(editor, { tightLists: false })).toBe("* a\n\n* b");
  });
});

describe("Markdown import", () => {
  test("raw HTML stays text and unsafe links are not created", () => {
    const editor = editorFor('<img src=x onerror="alert(1)">\n\n[x](javascript:alert(1))');
    expect(editor.doc.child(0).textContent).toBe('<img src=x onerror="alert(1)">');
    let links = 0;
    editor.doc.descendants((node) => {
      if (node.marks.some((mark) => mark.type.name === "link")) {
        links += 1;
      }
    });
    expect(links).toBe(0);
  });

  test("Markdown the schema cannot hold degrades instead of failing", () => {
    const schema = new Schema({
      nodes: {
        doc: { content: "block+" },
        paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0] },
        text: {}
      }
    });
    const parsed = parseMarkdown(
      schema,
      "# Title\n\n> * **bold** [link](https://a.dev)\n\n```js\ncode\n```\n\n---\n\n![i](/i.png) after"
    );
    const texts: string[] = [];
    parsed.forEach((node) => texts.push(node.textContent));
    expect(texts).toEqual(["Title", "bold link", "code", " after"]);
  });

  test("parseMarkdown and serializeMarkdown work on a schema without an editor", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    const doc = parseMarkdown(editor.schema, "**x**");
    expect(doc.firstChild?.firstChild?.marks[0]?.type.name).toBe("strong");
    expect(serializeMarkdown(doc)).toBe("**x**");
  });
});

describe("custom nodes", () => {
  const calloutSpec: MarkdownNodeSpec = {
    serialize: (state, node) => {
      state.wrapBlock(":: ", null, node, () => state.renderContent(node));
    },
    parse: { callout: { block: "callout" } },
    setup: (markdownIt) => {
      // Lines starting with ":: " become a callout.
      markdownIt.block.ruler.before("paragraph", "callout", (state, startLine, _end, silent) => {
        const start = state.bMarks[startLine]! + state.tShift[startLine]!;
        const line = state.src.slice(start, state.eMarks[startLine]);
        if (!line.startsWith(":: ")) {
          return false;
        }
        if (silent) {
          return true;
        }
        state.push("callout_open", "div", 1);
        state.push("paragraph_open", "p", 1);
        const inline = state.push("inline", "", 0);
        inline.content = line.slice(3);
        inline.map = [startLine, startLine + 1];
        inline.children = [];
        state.push("paragraph_close", "p", -1);
        state.push("callout_close", "div", -1);
        state.line = startLine + 1;
        return true;
      });
    }
  };

  const Callout = Node.create({
    name: "callout",
    spec: () => ({
      group: "block",
      content: "paragraph+",
      parseDOM: [{ tag: "div.callout" }],
      toDOM: () => ["div", { class: "callout" }, 0],
      markdown: calloutSpec
    })
  });

  test("a node's spec.markdown takes part in both directions", () => {
    const editor = editorFor("before\n\n:: careful *now*\n\nafter", [StarterKit, Callout]);
    expect(types(editor)).toEqual(["paragraph", "callout", "paragraph"]);
    expect(toMarkdown(editor)).toBe("before\n\n:: careful *now*\n\nafter");
  });

  test("options override built-in and spec serializers", () => {
    const editor = editorFor("# Title");
    expect(
      toMarkdown(editor, {
        nodes: {
          heading: {
            serialize: (state, node) => {
              state.write(`${node.textContent}\n${"=".repeat(node.textContent.length)}`);
              state.closeBlock(node);
            }
          }
        }
      })
    ).toBe("Title\n=====");
  });
});

describe("Markdown serialization of large documents", () => {
  const blocks = [
    "# Heading",
    "a paragraph with **bold**",
    "",
    "- one\n- two",
    "- adjacent list",
    "1. ordered",
    "2. ordered again",
    "- [ ] task",
    "- [x] adjacent task",
    "> quote",
    "> adjacent quote",
    "```ts\ncode\n```",
    "---",
    "| a | b |\n| --- | --- |\n| 1 | 2 |",
    "| adjacent | table |\n| --- | --- |\n| 3 | 4 |"
  ];
  const source = Array.from({ length: 60 }, (_, index) => blocks[index % blocks.length])
    .flatMap((block) => blocks.map((other) => `${block}\n\n${other}`))
    .join("\n\n");

  test("chunked output is the same as one serializer pass", () => {
    const editor = editorFor(source);
    editor.setJSON({
      ...editor.getJSON(),
      // Empty paragraphs between blocks, which the Markdown source cannot express.
      content: (editor.getJSON()["content"] as unknown[]).flatMap((block, index) =>
        index % 7 === 0 ? [block, { type: "paragraph" }] : [block]
      )
    } as JSONDocument);
    expect(editor.doc.childCount).toBeGreaterThan(1000);
    const whole = serializeMarkdown(editor.doc, { chunkSize: Infinity });
    expect(serializeMarkdown(editor.doc)).toBe(whole);
    expect(serializeMarkdown(editor.doc, { chunkSize: 1 })).toBe(whole);
    expect(serializeMarkdown(editor.doc, { chunkSize: 7 })).toBe(whole);
  });
});
