import { afterEach, describe, expect, test, vi } from "vitest";
import { common, createLowlight } from "lowlight";
import { DOMParser as SchemaDOMParser, DOMSerializer } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { LexionEditor, type JSONDocument, type LexionExtension } from "@lexion-rte/core";
import {
  CodeBlock,
  CodeBlockHighlight,
  StarterKit,
  createLowlightHighlighter,
  normalizeCodeLanguage,
  type CodeBlockOptions,
  type CodeHighlighter
} from "@lexion-rte/starter-kit";
import { LexionViewController } from "@lexion-rte/web";

const lowlight = createLowlight(common);

const codeDoc = (text: string, language: string | null = null): JSONDocument => ({
  type: "doc",
  content: [
    {
      type: "code_block",
      attrs: { language },
      ...(text ? { content: [{ type: "text", text }] } : {})
    }
  ]
});

const kit = (codeBlock: Partial<CodeBlockOptions> = {}): LexionExtension[] => [
  StarterKit.configure({ codeBlock })
];

const controllers: LexionViewController[] = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.destroy();
  }
  document.body.innerHTML = "";
});

const mount = (doc: JSONDocument, extensions: LexionExtension[] = kit()) => {
  const editor = new LexionEditor({ doc, extensions });
  const element = document.createElement("div");
  document.body.appendChild(element);
  const controller = new LexionViewController({ element, editor });
  controllers.push(controller);
  return { editor, view: controller.view };
};

const select = (editor: LexionEditor, from: number, to = from): void => {
  editor.dispatchTransaction(
    editor.state.tr.setSelection(TextSelection.create(editor.doc, from, to))
  );
};

const press = (view: EditorView, key: string, init: KeyboardEventInit = {}): void => {
  view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })
  );
};

const codeText = (editor: LexionEditor): string => editor.doc.firstChild?.textContent ?? "";

describe("CodeBlock language", () => {
  test("normalizeCodeLanguage accepts language names only", () => {
    expect(normalizeCodeLanguage(" ts ")).toBe("ts");
    expect(normalizeCodeLanguage("c++")).toBe("c++");
    expect(normalizeCodeLanguage("objective-c")).toBe("objective-c");
    for (const bad of ["", "a b", '"><script>', "x".repeat(41), null, 3]) {
      expect(normalizeCodeLanguage(bad)).toBeNull();
    }
  });

  test("JSON keeps the language; old JSON without attrs still loads", () => {
    const editor = new LexionEditor({ doc: codeDoc("x", "ts"), extensions: kit() });
    const first = (json: JSONDocument) => (json.content as unknown[] | undefined)?.[0];
    expect(first(editor.getJSON())).toEqual(first(codeDoc("x", "ts")));
    const old = new LexionEditor({
      doc: {
        type: "doc",
        content: [{ type: "code_block", content: [{ type: "text", text: "y" }] }]
      },
      extensions: kit()
    });
    expect(old.doc.firstChild?.attrs["language"]).toBeNull();
  });

  test("parses the language from code/pre classes or data-language", () => {
    const editor = new LexionEditor({ extensions: kit() });
    const parse = (html: string) => {
      const element = document.createElement("div");
      element.innerHTML = html;
      return SchemaDOMParser.fromSchema(editor.schema).parse(element).firstChild?.attrs["language"];
    };
    expect(parse('<pre><code class="hljs language-python">x</code></pre>')).toBe("python");
    expect(parse('<pre class="language-rust"><code>x</code></pre>')).toBe("rust");
    expect(parse('<pre data-language="go">x</pre>')).toBe("go");
    expect(parse("<pre><code>x</code></pre>")).toBeNull();
    expect(parse('<pre data-language="a b">x</pre>')).toBeNull();
  });

  test("renders a language class only for a valid language, with a custom prefix", () => {
    const render = (language: unknown, options: Partial<CodeBlockOptions> = {}) => {
      const editor = new LexionEditor({ extensions: kit(options) });
      const node = editor.schema.nodes["code_block"]!.create({ language: null });
      const dom = DOMSerializer.fromSchema(editor.schema).serializeNode(
        node.type.create({ language: language as string })
      ) as HTMLElement;
      return dom.outerHTML;
    };
    expect(render("ts")).toBe('<pre><code class="language-ts"></code></pre>');
    expect(render('x" onclick="y')).toBe("<pre><code></code></pre>");
    expect(render("ts", { languageClassPrefix: "lang-" })).toBe(
      '<pre><code class="lang-ts"></code></pre>'
    );
  });

  test("toggleCodeBlock takes a language; defaultLanguage applies otherwise", () => {
    const paragraph: JSONDocument = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }]
    };
    const editor = new LexionEditor({ doc: paragraph, extensions: kit() });
    expect(editor.commands.toggleCodeBlock({ language: "js" })).toBe(true);
    expect(editor.doc.firstChild?.attrs["language"]).toBe("js");

    const withDefault = new LexionEditor({
      doc: paragraph,
      extensions: kit({ defaultLanguage: "plaintext" })
    });
    withDefault.commands.toggleCodeBlock();
    expect(withDefault.doc.firstChild?.attrs["language"]).toBe("plaintext");
    withDefault.commands.toggleCodeBlock();
    expect(withDefault.doc.firstChild?.type.name).toBe("paragraph");
  });

  test("setCodeBlockLanguage sets, clears and validates", () => {
    const editor = new LexionEditor({ doc: codeDoc("x"), extensions: kit() });
    select(editor, 1);
    expect(editor.commands.setCodeBlockLanguage("ts")).toBe(true);
    expect(editor.doc.firstChild?.attrs["language"]).toBe("ts");
    expect(editor.commands.setCodeBlockLanguage("not valid")).toBe(false);
    expect(editor.commands.setCodeBlockLanguage(null)).toBe(true);
    expect(editor.doc.firstChild?.attrs["language"]).toBeNull();

    const outside = new LexionEditor({ extensions: kit() });
    expect(outside.can().setCodeBlockLanguage("ts")).toBe(false);
  });
});

describe("CodeBlock keyboard", () => {
  test("Tab inserts spaces at the cursor and indents selected lines", () => {
    const { editor, view } = mount(codeDoc("a\nb\nc"));
    select(editor, 1);
    press(view, "Tab");
    expect(codeText(editor)).toBe("  a\nb\nc");

    // Select from inside "a" to inside "b": both lines are indented.
    select(editor, 3, 6);
    press(view, "Tab");
    expect(codeText(editor)).toBe("    a\n  b\nc");

    press(view, "Tab", { shiftKey: true });
    expect(codeText(editor)).toBe("  a\nb\nc");
    press(view, "Tab", { shiftKey: true });
    press(view, "Tab", { shiftKey: true });
    expect(codeText(editor)).toBe("a\nb\nc");
  });

  test("tabSize and disabling Tab indentation", () => {
    const four = mount(codeDoc("a"), kit({ tabSize: 4 }));
    select(four.editor, 1);
    press(four.view, "Tab");
    expect(codeText(four.editor)).toBe("    a");

    const off = mount(codeDoc("a"), kit({ enableTabIndentation: false }));
    select(off.editor, 1);
    press(off.view, "Tab");
    expect(codeText(off.editor)).toBe("a");
  });

  test("Enter on two trailing empty lines leaves the block", () => {
    const { editor, view } = mount(codeDoc("x\n\n"));
    select(editor, 4);
    press(view, "Enter");
    expect(codeText(editor)).toBe("x");
    expect(editor.doc.child(1).type.name).toBe("paragraph");
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
  });

  test("ArrowDown adds nothing when a block already follows", () => {
    const { editor, view } = mount(codeDoc("x"));
    expect(editor.doc.childCount).toBe(2); // the starter kit's trailing paragraph
    select(editor, 2);
    press(view, "ArrowDown");
    expect(editor.doc.childCount).toBe(2);
  });

  test("the ArrowDown exit works without the trailing paragraph", () => {
    const { editor, view } = mount(codeDoc("x"), [StarterKit.configure({ trailingNode: false })]);
    expect(editor.doc.childCount).toBe(1);
    select(editor, 2);
    press(view, "ArrowDown");
    expect(editor.doc.childCount).toBe(2);
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
  });
});

describe("CodeBlockHighlight", () => {
  const highlighted = (view: EditorView): Array<[string, string]> =>
    [...view.dom.querySelectorAll("pre span[class]")].map((span) => [
      span.className,
      span.textContent ?? ""
    ]);

  test("highlights with lowlight by language", () => {
    const { view } = mount(codeDoc("const a = 1", "js"), [
      ...kit(),
      CodeBlockHighlight.configure({ highlighter: createLowlightHighlighter(lowlight) })
    ]);
    expect(highlighted(view)).toEqual([
      ["hljs-keyword", "const"],
      ["hljs-number", "1"]
    ]);
    expect(view.dom.querySelector("pre code")?.className).toBe("language-js");
  });

  test("unknown or missing languages stay plain unless autoDetect is on", () => {
    const plain = mount(codeDoc("const a = 1", "nope"), [
      ...kit(),
      CodeBlockHighlight.configure({ highlighter: createLowlightHighlighter(lowlight) })
    ]);
    expect(highlighted(plain.view)).toEqual([]);

    const auto = mount(codeDoc("function f() { return 1; }"), [
      ...kit(),
      CodeBlockHighlight.configure({
        highlighter: createLowlightHighlighter(lowlight, { autoDetect: true })
      })
    ]);
    expect(highlighted(auto.view).length).toBeGreaterThan(0);
  });

  test("only re-highlights blocks that changed, and follows language changes", () => {
    const highlighter = vi.fn<CodeHighlighter>((code, language) =>
      language ? [{ from: 0, to: Math.min(1, code.length), className: `tok-${language}` }] : null
    );
    const { editor, view } = mount(
      {
        type: "doc",
        content: [
          {
            type: "code_block",
            attrs: { language: "a" },
            content: [{ type: "text", text: "one" }]
          },
          { type: "code_block", attrs: { language: "b" }, content: [{ type: "text", text: "two" }] }
        ]
      },
      [...kit(), CodeBlockHighlight.configure({ highlighter })]
    );
    expect(highlighter).toHaveBeenCalledTimes(2);
    expect(highlighted(view)).toEqual([
      ["tok-a", "o"],
      ["tok-b", "t"]
    ]);

    view.dispatch(view.state.tr.insertText("X", 1));
    expect(highlighter).toHaveBeenCalledTimes(3);
    expect(highlighter).toHaveBeenLastCalledWith("Xone", "a");
    expect(highlighted(view)[0]).toEqual(["tok-a", "X"]);

    select(editor, 8);
    editor.commands.setCodeBlockLanguage("c");
    expect(highlighter).toHaveBeenLastCalledWith("two", "c");
    expect(highlighted(view)[1]).toEqual(["tok-c", "t"]);

    // Selection changes do not re-highlight.
    const calls = highlighter.mock.calls.length;
    select(editor, 2);
    expect(highlighter).toHaveBeenCalledTimes(calls);
  });

  test("tokens are clipped, styles applied, and highlighter errors ignored", () => {
    let fail = false;
    const highlighter: CodeHighlighter = (code) => {
      if (fail) {
        throw new Error("boom");
      }
      return [
        { from: -5, to: 2, style: "color: red" },
        { from: 1, to: 99, className: "rest" },
        { from: 2, to: 2, className: "empty" },
        { from: 0, to: 1 }
      ].filter(() => code.length > 0);
    };
    const { editor, view } = mount(codeDoc("abc", "x"), [
      ...kit(),
      CodeBlockHighlight.configure({ highlighter })
    ]);
    // Overlapping tokens split into nested spans; the styled range covers "ab".
    const styled = [...view.dom.querySelectorAll<HTMLElement>("pre span[style]")];
    expect(styled.every((span) => span.style.color === "red")).toBe(true);
    expect(styled.map((span) => span.textContent).join("")).toBe("ab");
    expect([...view.dom.querySelectorAll(".rest")].map((span) => span.textContent).join("")).toBe(
      "bc"
    );
    expect(view.dom.querySelector(".empty")).toBeNull();

    fail = true;
    editor.commands.refreshCodeHighlighting();
    expect(view.dom.querySelectorAll("pre span")).toHaveLength(0);
  });

  test("refreshCodeHighlighting picks up a highlighter that became ready", () => {
    let ready = false;
    const highlighter: CodeHighlighter = () =>
      ready ? [{ from: 0, to: 1, className: "ready" }] : null;
    const { editor, view } = mount(codeDoc("abc", "x"), [
      ...kit(),
      CodeBlockHighlight.configure({ highlighter })
    ]);
    expect(view.dom.querySelector(".ready")).toBeNull();
    ready = true;
    expect(editor.commands.refreshCodeHighlighting()).toBe(true);
    expect(view.dom.querySelector(".ready")).not.toBeNull();
  });

  test("does nothing without a highlighter; works with a standalone CodeBlock", () => {
    const none = mount(codeDoc("const a", "js"), [...kit(), CodeBlockHighlight]);
    expect(none.view.dom.querySelectorAll("pre span")).toHaveLength(0);

    const standalone = mount(codeDoc("const a", "js"), [
      StarterKit.configure({ codeBlock: false }),
      CodeBlock.configure({ tabSize: 4 }),
      CodeBlockHighlight.configure({ highlighter: createLowlightHighlighter(lowlight) })
    ]);
    expect(standalone.view.dom.querySelector(".hljs-keyword")?.textContent).toBe("const");
  });
});
