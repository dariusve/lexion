// @vitest-environment node
import { describe, expect, test } from "vitest";

import { LexionEditor, Node, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  Color,
  Highlight,
  Mention,
  StarterKit,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  TaskList,
  TextAlign,
  TextStyle
} from "@lexion-rte/starter-kit";
import {
  fromCamelCaseJSON,
  getCamelCaseJSON,
  setCamelCaseJSON,
  toCamelCaseJSON,
  renderHTML,
  camelCaseNodeNames,
  fromTiptapJSON,
  getTiptapJSON,
  setTiptapJSON,
  tiptapNodeNames,
  toTiptapJSON
} from "@lexion-rte/tools";
import { generateJSON } from "@lexion-rte/tools/server";

const extensions: LexionExtension[] = [
  StarterKit,
  Table,
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem,
  Mention,
  Highlight,
  TextStyle,
  Color,
  TextAlign
];

const text = (value: string, marks?: unknown[]) => ({
  type: "text",
  text: value,
  ...(marks ? { marks } : {})
});

/** camelCase JSON as other ProseMirror-based editors store it, with common extensions. */
const camelCaseDoc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2, textAlign: "center" },
      content: [text("Title")]
    },
    {
      type: "paragraph",
      attrs: { textAlign: null },
      content: [
        text("bold", [{ type: "bold" }]),
        { type: "hardBreak" },
        text("italic", [{ type: "italic" }, { type: "strike" }]),
        text(" "),
        text("link", [
          {
            type: "link",
            attrs: { href: "https://lexion.dev", target: "_blank", rel: "noopener", class: null }
          }
        ]),
        text(" "),
        text("red", [{ type: "textStyle", attrs: { color: "red" } }]),
        text(" "),
        { type: "mention", attrs: { id: "u1", label: "Ada" } }
      ]
    },
    {
      type: "bulletList",
      content: [{ type: "listItem", content: [{ type: "paragraph", content: [text("one")] }] }]
    },
    {
      type: "orderedList",
      attrs: { start: 3, type: null },
      content: [{ type: "listItem", content: [{ type: "paragraph", content: [text("three")] }] }]
    },
    {
      type: "taskList",
      content: [
        {
          type: "taskItem",
          attrs: { checked: true },
          content: [{ type: "paragraph", content: [text("done")] }]
        }
      ]
    },
    {
      type: "codeBlock",
      attrs: { language: "ts" },
      content: [text("const a = 1;")]
    },
    { type: "horizontalRule" },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [
            {
              type: "tableHeader",
              attrs: { colspan: 1, rowspan: 1, colwidth: null },
              content: [{ type: "paragraph", content: [text("H")] }]
            }
          ]
        },
        {
          type: "tableRow",
          content: [
            {
              type: "tableCell",
              attrs: { colspan: 1, rowspan: 1, colwidth: [120] },
              content: [{ type: "paragraph", content: [text("C")] }]
            }
          ]
        }
      ]
    },
    {
      type: "paragraph",
      content: [
        {
          type: "image",
          attrs: { src: "https://lexion.dev/a.png", alt: "A", title: null, width: 200 }
        }
      ]
    }
  ]
};

const names = (json: unknown, found = new Set<string>()): Set<string> => {
  if (Array.isArray(json)) {
    json.forEach((item) => names(item, found));
  } else if (typeof json === "object" && json !== null) {
    const record = json as Record<string, unknown>;
    if (typeof record["type"] === "string") {
      found.add(record["type"]);
    }
    names(record["content"], found);
    names(record["marks"], found);
  }
  return found;
};

describe("fromCamelCaseJSON", () => {
  test("renames camelCase nodes, marks and attributes to Lexion names", () => {
    const json = fromCamelCaseJSON(camelCaseDoc);
    const found = names(json);
    for (const name of [
      "bullet_list",
      "ordered_list",
      "list_item",
      "hard_break",
      "code_block",
      "horizontal_rule",
      "task_list",
      "task_item",
      "table_row",
      "table_header",
      "table_cell",
      "strong",
      "em",
      "strike",
      "link",
      "textStyle",
      "mention"
    ]) {
      expect(found).toContain(name);
    }
    for (const name of ["bulletList", "codeBlock", "hardBreak", "bold", "italic", "tableRow"]) {
      expect(found).not.toContain(name);
    }
    const content = json["content"] as Record<string, unknown>[];
    expect(content[3]).toMatchObject({ type: "ordered_list", attrs: { order: 3, type: null } });
  });

  test("does not modify its input", () => {
    const copy = structuredClone(camelCaseDoc);
    fromCamelCaseJSON(camelCaseDoc);
    expect(camelCaseDoc).toEqual(copy);
  });

  test("with a schema, drops attributes Lexion does not declare and loads into an editor", () => {
    const editor = new LexionEditor({ extensions });
    const json = fromCamelCaseJSON(camelCaseDoc, { schema: editor.schema });
    const content = json["content"] as Record<string, unknown>[];
    expect(content[3]).toEqual(expect.objectContaining({ attrs: { order: 3 } }));
    expect(JSON.stringify(json)).not.toContain('"width"');
    expect(JSON.stringify(json)).not.toContain('"target"');

    editor.setJSON(json);
    expect(editor.doc.child(1).textContent).toBe("bolditalic link red @Ada");
    expect(editor.doc.child(0).attrs["textAlign"]).toBe("center");
    expect(editor.doc.child(3).attrs["order"]).toBe(3);
    expect(editor.doc.child(5).attrs["language"]).toBe("ts");
    expect(editor.doc.child(4).firstChild?.attrs["checked"]).toBe(true);
    const html = renderHTML(editor.doc);
    expect(html).toContain('<ol start="3">');
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain('<a href="https://lexion.dev"');
  });

  test("setCamelCaseJSON loads into the editor; getCamelCaseJSON round-trips", () => {
    const editor = new LexionEditor({ extensions });
    setCamelCaseJSON(editor, camelCaseDoc);
    const back = getCamelCaseJSON(editor);
    const found = names(back);
    expect(found).toContain("bulletList");
    expect(found).toContain("bold");
    expect(found).toContain("tableCell");
    expect(found).not.toContain("bullet_list");
    expect(found).not.toContain("strong");
    const content = back["content"] as Record<string, unknown>[];
    expect(content[3]).toEqual(expect.objectContaining({ attrs: { start: 3 } }));

    // Lexion → camelCase → Lexion keeps the document.
    const again = new LexionEditor({ extensions });
    setCamelCaseJSON(again, back);
    expect(again.getJSON()).toEqual(editor.getJSON());
  });

  test("keeps names the schema uses as they are", () => {
    const CustomCodeBlock = Node.create({
      name: "codeBlock",
      spec: () => ({ group: "block", content: "text*", code: true, toDOM: () => ["pre", 0] })
    });
    const editor = new LexionEditor({ extensions: [StarterKit, CustomCodeBlock] });
    const json = fromCamelCaseJSON(
      { type: "doc", content: [{ type: "codeBlock", content: [text("x")] }] },
      { schema: editor.schema }
    );
    expect((json["content"] as Record<string, unknown>[])[0]?.["type"]).toBe("codeBlock");
  });

  test("custom name and attribute mappings", () => {
    const stored = {
      type: "doc",
      content: [{ type: "callOut", attrs: { tone: "warn" }, content: [] }]
    };
    const options = {
      nodes: { callOut: "callout" },
      attributes: { callout: { tone: "variant" } }
    };
    const json = fromCamelCaseJSON(stored, options);
    expect(json).toEqual({
      type: "doc",
      content: [{ type: "callout", attrs: { variant: "warn" }, content: [] }]
    });
    expect(toCamelCaseJSON(json as JSONDocument, options)).toEqual(stored);
  });

  test("leaves non-node values alone", () => {
    expect(fromCamelCaseJSON(null)).toBeNull();
    expect(fromCamelCaseJSON({ type: "doc", content: [42, { text: "x" }] })).toEqual({
      type: "doc",
      content: [42, { text: "x" }]
    });
  });
});

describe("stored HTML", () => {
  test("parses HTML with task list data attributes", () => {
    const html =
      '<h2 style="text-align: center">T</h2><ol start="3"><li><p>a</p></li></ol>' +
      '<ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>done</p></div></li></ul>' +
      '<pre><code class="language-ts">x</code></pre><p><strong>b</strong><br><em>i</em></p>';
    const json = generateJSON(html, extensions);
    const content = json["content"] as Record<string, unknown>[];
    expect(content.map((node) => node["type"])).toEqual([
      "heading",
      "ordered_list",
      "task_list",
      "code_block",
      "paragraph"
    ]);
    expect(content[0]?.["attrs"]).toMatchObject({ textAlign: "center" });
    expect(content[1]?.["attrs"]).toMatchObject({ order: 3 });
    expect(JSON.stringify(content[2])).toContain('"checked":true');
    expect(content[3]?.["attrs"]).toMatchObject({ language: "ts" });
  });
});

describe("names from before 0.3", () => {
  test("are aliases of the camelCase functions", () => {
    expect(fromTiptapJSON).toBe(fromCamelCaseJSON);
    expect(toTiptapJSON).toBe(toCamelCaseJSON);
    expect(setTiptapJSON).toBe(setCamelCaseJSON);
    expect(getTiptapJSON).toBe(getCamelCaseJSON);
    expect(tiptapNodeNames).toBe(camelCaseNodeNames);
  });
});
