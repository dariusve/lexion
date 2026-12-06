// @vitest-environment node
import { afterEach, describe, expect, test } from "vitest";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import {
  Color,
  StarterKit,
  Table,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  TaskList,
  TextStyle
} from "@lexion-rte/starter-kit";
import { fromHTML, toHTML } from "@lexion-rte/tools";
import {
  createServerDocument,
  generateHTML,
  generateJSON,
  parseHTML,
  serverHTMLConverter,
  setHTML
} from "@lexion-rte/tools/server";

import { buildApiServer } from "../../apps/api/src/server.js";

const extensions = [
  StarterKit,
  TextStyle,
  Color,
  TaskList,
  TaskItem,
  Table,
  TableRow,
  TableHeader,
  TableCell
];

const html =
  '<h2>Hi <strong>there</strong></h2><p><span style="color: red">red</span> <a href="javascript:alert(1)">bad</a> <img src="x" onerror="alert(1)"><script>alert(1)</script></p>' +
  '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked></label><div><p>task</p></div></li></ul>' +
  '<pre><code class="language-ts">a  b</code></pre><table><tr><th>h</th></tr><tr><td>c</td></tr></table>';

describe("server-side HTML (no browser DOM)", () => {
  test("runs without a global document", () => {
    expect(typeof document).toBe("undefined");
  });

  test("generateJSON parses HTML with the schema's rules", () => {
    const json = generateJSON(html, extensions);
    const types = (json.content as Array<{ type: string }>).map((node) => node.type);
    expect(types).toEqual(["heading", "paragraph", "task_list", "code_block", "table"]);

    const paragraph = JSON.stringify((json.content as unknown[])[1]);
    expect(paragraph).toContain('"color":"red"');
    // Unsafe link dropped (text kept), script dropped, image kept without handlers.
    expect(paragraph).not.toContain("javascript");
    expect(paragraph).not.toContain("alert");
    expect(paragraph).toContain('"src":"x"');
    expect(JSON.stringify(json)).toContain('"language":"ts"');
    expect(JSON.stringify(json)).toContain('"checked":true');
  });

  test("HTML → JSON → HTML is stable", () => {
    const json = generateJSON(html, extensions);
    const rendered = generateHTML(json, extensions);
    expect(generateHTML(generateJSON(rendered, extensions), extensions)).toBe(rendered);
    expect(rendered).not.toContain("<script");
    expect(rendered).not.toContain("onerror");
  });

  test("toHTML works without a document, fromHTML with a server document", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    expect(() => fromHTML(editor, "<p>x</p>")).toThrow(/Document is required/);
    fromHTML(editor, "<p><em>x</em></p>", { document: createServerDocument() });
    expect(toHTML(editor)).toBe("<p><em>x</em></p>");
    expect(toHTML(editor, { document: createServerDocument() })).toBe("<p><em>x</em></p>");
  });

  test("setHTML and parseHTML", () => {
    const editor = new LexionEditor({ extensions: [StarterKit] });
    setHTML(editor, "<h1>T</h1>");
    expect(editor.doc.firstChild?.type.name).toBe("heading");
    expect(
      parseHTML(editor.schema, "<blockquote><p>q</p></blockquote>").firstChild?.type.name
    ).toBe("blockquote");
  });
});

describe("@lexion-rte/api HTML endpoints", () => {
  let app: ReturnType<typeof buildApiServer> | null = null;
  afterEach(async () => {
    await app?.close();
    app = null;
  });

  test("POST /documents/from-html and /documents/to-html", async () => {
    app = buildApiServer();
    const from = await app.inject({
      method: "POST",
      url: "/documents/from-html",
      payload: { html: "<p><strong>Hi</strong><script>x</script></p>" }
    });
    expect(from.statusCode).toBe(200);
    const { document: doc } = from.json<{ document: JSONDocument }>();
    expect((doc.content as unknown[] | undefined)?.[0]).toEqual({
      type: "paragraph",
      content: [{ type: "text", text: "Hi", marks: [{ type: "strong" }] }]
    });

    const to = await app.inject({
      method: "POST",
      url: "/documents/to-html",
      payload: { document: doc }
    });
    expect(to.statusCode).toBe(200);
    expect(to.json()).toEqual({ html: "<p><strong>Hi</strong></p>" });
  });

  test("rejects invalid bodies", async () => {
    app = buildApiServer();
    for (const [url, payload] of [
      ["/documents/from-html", { html: 1 }],
      ["/documents/to-html", { document: "x" }],
      ["/documents/to-html", { document: { type: "doc", content: "bad" } }]
    ] as const) {
      const response = await app.inject({ method: "POST", url, payload });
      expect(response.statusCode).toBe(400);
    }
  });
});

describe("serverHTMLConverter", () => {
  test("editor.getHTML / setContent(html) work without a browser", () => {
    const editor = new LexionEditor({ extensions, html: serverHTMLConverter });
    const lost: unknown[] = [];
    editor.setContent("<h2>Title</h2><p>Body <em>text</em></p><video></video>", {
      onContentLoss: (report) => lost.push(report)
    });
    expect(editor.doc.child(0).type.name).toBe("heading");
    expect(editor.getHTML()).toBe(toHTML(editor));
    expect(editor.getHTML()).toContain("<h2>Title</h2><p>Body <em>text</em></p>");
    expect(lost).toHaveLength(1);
    editor.destroy();
  });
});
