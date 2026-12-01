import { setBlockType } from "prosemirror-commands";
import { textblockTypeInputRule } from "prosemirror-inputrules";
import type { Node as DocNode, NodeSpec, NodeType } from "prosemirror-model";
import { TextSelection, type Command, type EditorState } from "prosemirror-state";
import { Node } from "@lexion-rte/core";

import { starterKitCommandNames } from "../command-names.js";
import {
  getNodeType,
  toggleTextblockType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";

export interface CodeBlockOptions extends HTMLAttributesOptions {
  /** Prefix of the language class on `<code>` (`language-ts`). Default `"language-"`. */
  readonly languageClassPrefix: string;
  /** Language of new code blocks (toggle, shortcut, input rule). Default `null`. */
  readonly defaultLanguage: string | null;
  /** `Tab` / `Shift-Tab` indent and outdent lines inside code blocks. Default `true`. */
  readonly enableTabIndentation: boolean;
  /** Spaces per indentation level. Default `2`. */
  readonly tabSize: number;
  /** Pressing Enter on two trailing empty lines leaves the code block. Default `true`. */
  readonly exitOnTripleEnter: boolean;
  /** ArrowDown at the end of a code block that ends the document adds a paragraph. Default `true`. */
  readonly exitOnArrowDown: boolean;
}

const languagePattern = /^[\w+#.-]{1,40}$/;

/** `language` when it is a plausible language name (letters, digits, `_+#.-`), else `null`. */
export const normalizeCodeLanguage = (language: unknown): string | null =>
  typeof language === "string" && languagePattern.test(language.trim()) ? language.trim() : null;

const languageFromClass = (element: Element | null, prefix: string): string | null => {
  if (!element) {
    return null;
  }
  for (const className of Array.from(element.classList)) {
    if (className.startsWith(prefix)) {
      return normalizeCodeLanguage(className.slice(prefix.length));
    }
  }
  return null;
};

/**
 * The code block spec: `<pre><code class="language-x">`, text only, no marks, with a
 * `language` attribute (`null` by default). The language is read from the `<code>` or
 * `<pre>` class or a `data-language` attribute.
 */
export const createCodeBlockNodeSpec = ({
  languageClassPrefix = "language-"
}: { readonly languageClassPrefix?: string } = {}): NodeSpec => ({
  content: "text*",
  marks: "",
  group: "block",
  code: true,
  defining: true,
  attrs: { language: { default: null, validate: "string|null" } },
  parseDOM: [
    {
      tag: "pre",
      preserveWhitespace: "full",
      getAttrs: (dom) => ({
        language:
          languageFromClass(dom.querySelector("code"), languageClassPrefix) ??
          languageFromClass(dom, languageClassPrefix) ??
          normalizeCodeLanguage(dom.getAttribute("data-language"))
      })
    }
  ],
  toDOM: (node) => {
    const language = normalizeCodeLanguage(node.attrs["language"]);
    return ["pre", ["code", language ? { class: `${languageClassPrefix}${language}` } : {}, 0]];
  }
});

/** The default code block spec, shared so default schemas stay compatible. */
export const codeBlockNodeSpec: NodeSpec = createCodeBlockNodeSpec();

const languageAttrs = (
  input: unknown,
  options: CodeBlockOptions
): { readonly language: string } | undefined => {
  const requested =
    typeof input === "object" && input !== null
      ? (input as { language?: unknown }).language
      : undefined;
  const language =
    normalizeCodeLanguage(requested) ?? normalizeCodeLanguage(options.defaultLanguage);
  return language ? { language } : undefined;
};

/** The code block around the selection, when the whole selection is inside one. */
const codeBlockAt = (
  state: EditorState,
  type: NodeType
): { readonly node: DocNode; readonly start: number } | null => {
  const { $from, $to } = state.selection;
  if ($from.parent.type !== type || !$from.sameParent($to)) {
    return null;
  }
  return { node: $from.parent, start: $from.start() };
};

/** Start offsets (inside the block) of the lines the selection touches. */
const selectedLineStarts = (text: string, from: number, to: number): number[] => {
  const starts: number[] = [];
  let lineStart = text.lastIndexOf("\n", from - 1) + 1;
  starts.push(lineStart);
  for (let index = text.indexOf("\n", lineStart); index !== -1 && index < to;) {
    lineStart = index + 1;
    starts.push(lineStart);
    index = text.indexOf("\n", lineStart);
  }
  return starts;
};

const indentCommand =
  (type: NodeType, tabSize: number): Command =>
  (state, dispatch) => {
    const block = codeBlockAt(state, type);
    if (!block) {
      return false;
    }
    const indent = " ".repeat(tabSize);
    if (dispatch) {
      const { from, to, empty } = state.selection;
      const tr = state.tr;
      if (empty) {
        tr.insertText(indent, from, to);
      } else {
        const text = block.node.textContent;
        const starts = selectedLineStarts(text, from - block.start, to - block.start);
        for (const start of starts.reverse()) {
          tr.insertText(indent, block.start + start);
        }
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

const outdentCommand =
  (type: NodeType, tabSize: number): Command =>
  (state, dispatch) => {
    const block = codeBlockAt(state, type);
    if (!block) {
      return false;
    }
    if (dispatch) {
      const { from, to } = state.selection;
      const text = block.node.textContent;
      const tr = state.tr;
      for (const start of selectedLineStarts(
        text,
        from - block.start,
        to - block.start
      ).reverse()) {
        let spaces = 0;
        while (spaces < tabSize && text[start + spaces] === " ") {
          spaces += 1;
        }
        if (spaces > 0) {
          tr.delete(block.start + start, block.start + start + spaces);
        }
      }
      if (tr.docChanged) {
        dispatch(tr.scrollIntoView());
      }
    }
    return true;
  };

const insertParagraphAfter = (state: EditorState, after: number) => {
  const paragraph = state.schema.nodes["paragraph"];
  if (!paragraph) {
    return null;
  }
  const tr = state.tr.insert(after, paragraph.create());
  return tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
};

/** Enter at the end of a block that already ends with two empty lines leaves the block. */
const exitOnTripleEnter =
  (type: NodeType): Command =>
  (state, dispatch) => {
    const { $from, empty } = state.selection;
    if (!empty || $from.parent.type !== type || $from.parentOffset !== $from.parent.content.size) {
      return false;
    }
    if (!$from.parent.textContent.endsWith("\n\n")) {
      return false;
    }
    if (dispatch) {
      const end = $from.pos;
      const trimmed = state.tr.delete(end - 2, end);
      const after = trimmed.mapping.map($from.after());
      const paragraph = state.schema.nodes["paragraph"];
      if (!paragraph) {
        return false;
      }
      trimmed.insert(after, paragraph.create());
      trimmed.setSelection(TextSelection.create(trimmed.doc, after + 1));
      dispatch(trimmed.scrollIntoView());
    }
    return true;
  };

/** ArrowDown at the end of a code block that is the document's last block adds a paragraph. */
const exitOnArrowDown =
  (type: NodeType): Command =>
  (state, dispatch, view) => {
    const { $from, empty } = state.selection;
    if (!empty || $from.parent.type !== type || $from.depth !== 1) {
      return false;
    }
    if ($from.after() !== state.doc.content.size) {
      return false;
    }
    if ($from.parentOffset !== $from.parent.content.size && !view?.endOfTextblock("down")) {
      return false;
    }
    const tr = insertParagraphAfter(state, $from.after());
    if (!tr) {
      return false;
    }
    dispatch?.(tr);
    return true;
  };

/**
 * Code block (`<pre><code>`) with a `language` attribute, rendered as a
 * `language-<name>` class. `Tab` / `Shift-Tab` indent and outdent the selected lines.
 * Highlighting is separate: see `CodeBlockHighlight`.
 */
export const CodeBlock = Node.create<CodeBlockOptions>({
  name: "code_block",
  addOptions: () => ({
    languageClassPrefix: "language-",
    defaultLanguage: null,
    enableTabIndentation: true,
    tabSize: 2,
    exitOnTripleEnter: true,
    exitOnArrowDown: true,
    HTMLAttributes: {}
  }),
  spec: ({ options }) =>
    withHTMLAttributes(
      options.languageClassPrefix === "language-"
        ? codeBlockNodeSpec
        : createCodeBlockNodeSpec(options),
      options.HTMLAttributes
    ),
  addCommands: ({ name, options }) => ({
    [starterKitCommandNames.toggleCodeBlock]: (context, attributes) =>
      toggleTextblockType(
        context,
        getNodeType(name, context.schema),
        languageAttrs(attributes, options)
      ),
    setCodeBlockLanguage: (context, language) => {
      const type = getNodeType(name, context.schema);
      const value = language === null ? null : normalizeCodeLanguage(language);
      if (value === null && language !== null) {
        return false;
      }
      const { from, to } = context.state.selection;
      const tr = context.state.tr;
      context.state.doc.nodesBetween(from, to, (node, pos) => {
        if (node.type === type) {
          tr.setNodeAttribute(pos, "language", value);
          return false;
        }
        return true;
      });
      if (!tr.docChanged) {
        return false;
      }
      context.dispatch?.(tr);
      return true;
    }
  }),
  addKeyboardShortcuts: ({ name, schema, options }) => {
    const type = getNodeType(name, schema);
    return {
      "Mod-Alt-c": setBlockType(type, languageAttrs(undefined, options)),
      ...(options.enableTabIndentation
        ? {
            Tab: indentCommand(type, options.tabSize),
            "Shift-Tab": outdentCommand(type, options.tabSize)
          }
        : {}),
      ...(options.exitOnTripleEnter ? { Enter: exitOnTripleEnter(type) } : {}),
      ...(options.exitOnArrowDown ? { ArrowDown: exitOnArrowDown(type) } : {})
    };
  },
  addInputRules: ({ name, schema, options }) => [
    textblockTypeInputRule(/^```$/, getNodeType(name, schema), languageAttrs(undefined, options))
  ]
});

// Typed `editor.execute()` / `editor.commands` for the code block commands.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    setCodeBlockLanguage: [language: string | null];
  }
}
