import { describe, expect, test } from "vitest";
import { DOMSerializer, Fragment, Schema } from "prosemirror-model";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  Color,
  Highlight,
  Image,
  Mention,
  StarterKit,
  Subscript,
  Superscript,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  TaskList,
  TextAlign,
  TextStyle
} from "@lexion-rte/starter-kit";
import { generateHTML, renderHTML, toHTML } from "@lexion-rte/tools";

const extensions: LexionExtension[] = [
  StarterKit.configure({ image: false }),
  Image.configure({ HTMLAttributes: { class: "pic" } }),
  TextStyle,
  Color,
  Highlight,
  Subscript,
  Superscript,
  TextAlign,
  TaskList,
  TaskItem,
  Table,
  TableRow,
  TableHeader,
  TableCell,
  Mention
];

const rich: JSONDocument = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2, textAlign: "center" },
      content: [{ type: "text", text: "Title & <more>" }]
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "plain " },
        { type: "text", text: "bold", marks: [{ type: "strong" }] },
        {
          type: "text",
          text: " both",
          marks: [{ type: "strong" }, { type: "em" }]
        },
        { type: "text", text: " em", marks: [{ type: "em" }] },
        {
          type: "text",
          text: "link",
          marks: [{ type: "link", attrs: { href: 'https://a.dev/?q="x"&y', title: null } }]
        },
        {
          type: "text",
          text: "red",
          marks: [{ type: "textStyle", attrs: { color: "red" } }]
        },
        { type: "text", text: "2", marks: [{ type: "subscript" }] },
        { type: "hard_break" },
        { type: "image", attrs: { src: "/a.png", alt: 'say "hi"' } },
        { type: "mention", attrs: { id: "1", label: "ada" } },
        {
          type: "text",
          text: "bad",
          marks: [{ type: "link", attrs: { href: "javascript:alert(1)", title: null } }]
        }
      ]
    },
    {
      type: "bullet_list",
      content: [
        {
          type: "list_item",
          content: [{ type: "paragraph", content: [{ type: "text", text: "item" }] }]
        }
      ]
    },
    {
      type: "task_list",
      content: [
        {
          type: "task_item",
          attrs: { checked: true },
          content: [{ type: "paragraph", content: [{ type: "text", text: "done" }] }]
        }
      ]
    },
    {
      type: "code_block",
      attrs: { language: "ts" },
      content: [{ type: "text", text: "if (a < b) {}" }]
    },
    {
      type: "table",
      content: [
        {
          type: "table_row",
          content: [
            {
              type: "table_header",
              attrs: { colspan: 2, colwidth: [100, 50] },
              content: [{ type: "paragraph", content: [{ type: "text", text: "h" }] }]
            }
          ]
        }
      ]
    },
    { type: "horizontal_rule" },
    { type: "blockquote", content: [{ type: "paragraph" }] }
  ]
};

const domHTML = (editor: LexionEditor): string => {
  const container = document.createElement("div");
  container.appendChild(
    DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.doc.content)
  );
  return container.innerHTML;
};

/** jsdom normalizes inline styles (`color: red;`): compare without the trailing `;`. */
const normalizeStyles = (html: string): string =>
  html.replace(
    /style="([^"]*)"/g,
    (_match, value: string) => `style="${value.replace(/;\s*$/, "")}"`
  );

describe("renderHTML (DOM-free)", () => {
  test("matches ProseMirror's DOMSerializer for every starter-kit node and mark", () => {
    const editor = new LexionEditor({ extensions, doc: rich });
    expect(renderHTML(editor.doc)).toBe(normalizeStyles(domHTML(editor)));
  });

  test("toHTML uses the DOM serializer when a document exists, with the same result", () => {
    const editor = new LexionEditor({ extensions, doc: rich });
    expect(normalizeStyles(toHTML(editor))).toBe(renderHTML(editor.doc));
  });

  test("escapes text and attribute values", () => {
    const editor = new LexionEditor({
      extensions: [StarterKit],
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "<script>alert(1)</script>",
                marks: [{ type: "link", attrs: { href: '/x" onclick="y', title: "<t>" } }]
              }
            ]
          }
        ]
      }
    });
    expect(renderHTML(editor.doc)).toBe(
      '<p><a href="/x&quot; onclick=&quot;y" title="&lt;t&gt;">&lt;script&gt;alert(1)&lt;/script&gt;</a></p>'
    );
  });

  test("renders a single node or a fragment", () => {
    const editor = new LexionEditor({ extensions, doc: rich });
    expect(renderHTML(editor.doc.child(6))).toBe("<hr>");
    expect(renderHTML(Fragment.from([editor.doc.child(6), editor.doc.child(6)]))).toBe("<hr><hr>");
  });

  test("generateHTML from extensions or a schema", () => {
    const json: JSONDocument = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }]
    };
    expect(generateHTML(json, [StarterKit])).toBe("<p>hi</p>");
    const editor = new LexionEditor({ extensions: [StarterKit] });
    expect(generateHTML(json, editor.schema)).toBe("<p>hi</p>");
  });

  test("namespaced tags, null attributes, marks without a hole, DOM output", () => {
    const schema = new Schema({
      nodes: {
        doc: { content: "block+" },
        icon: {
          group: "block",
          toDOM: () => [
            "http://www.w3.org/2000/svg svg",
            { "http://www.w3.org/1999/xlink xlink:href": "#i", hidden: null },
            ["http://www.w3.org/2000/svg use"]
          ]
        },
        para: { group: "block", content: "text*", toDOM: () => ["p", 0] },
        raw: {
          group: "block",
          toDOM: () => {
            const element = document.createElement("aside");
            element.textContent = "x";
            return element;
          }
        },
        text: {}
      },
      marks: { flat: { toDOM: () => ["b"] } }
    });
    const doc = schema.node("doc", null, [
      schema.node("icon"),
      schema.node("para", null, [schema.text("t", [schema.mark("flat")])]),
      schema.node("raw")
    ]);
    expect(renderHTML(doc)).toBe(
      '<svg xlink:href="#i"><use></use></svg><p><b>t</b></p><aside>x</aside>'
    );
  });

  test("rejects invalid toDOM output", () => {
    const make = (toDOM: () => unknown) =>
      new Schema({
        nodes: {
          doc: { content: "x" },
          x: { toDOM: toDOM as never, content: "text*" },
          text: {}
        }
      });
    const render = (toDOM: () => unknown) => {
      const schema = make(toDOM);
      return renderHTML(schema.node("doc", null, [schema.node("x")]));
    };
    expect(() => render(() => ["img onerror=x"])).toThrow(/Invalid tag name/);
    expect(() => render(() => ["p", { "on click": "x", "a b c": 1, "bad name": 1 }, 0])).toThrow(
      /Invalid attribute name/
    );
    expect(() => render(() => ["p", 0, ["b"]])).toThrow(/only child/);
    expect(() => render(() => ["div", ["p", 0], ["p", 0]])).toThrow(/Multiple content holes/);
    expect(() => render(() => [42])).toThrow(/tag name/);
    expect(() => render(() => ({}))).toThrow(/Unsupported/);
  });
});
