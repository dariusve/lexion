import { type JSONDocument, type LexionEditor } from "@lexion-rte/core";
import MarkdownIt from "markdown-it";
import type Token from "markdown-it/lib/token.mjs";
import {
  MarkdownParser,
  MarkdownSerializer,
  defaultMarkdownSerializer,
  type MarkdownSerializerState,
  type ParseSpec
} from "prosemirror-markdown";
import { Fragment, type Node as DocNode, type Schema } from "prosemirror-model";

export type { MarkdownSerializerState, ParseSpec } from "prosemirror-markdown";

type NodeSerializer = (
  state: MarkdownSerializerState,
  node: DocNode,
  parent: DocNode,
  index: number
) => void;

type MarkSerializer = ConstructorParameters<typeof MarkdownSerializer>[1][string];

interface MarkdownSpecBase {
  /** markdown-it tokens this node or mark is parsed from (`prosemirror-markdown` `ParseSpec`s). */
  readonly parse?: Readonly<Record<string, ParseSpec>>;
  /** Configures the markdown-it instance, e.g. to add a plugin that produces the tokens. */
  readonly setup?: (markdownIt: MarkdownIt) => void;
}

/** How a node is written to and read from Markdown. */
export interface MarkdownNodeSpec extends MarkdownSpecBase {
  readonly serialize?: NodeSerializer;
}

/** How a mark is written to and read from Markdown. */
export interface MarkdownMarkSpec extends MarkdownSpecBase {
  readonly serialize?: MarkSerializer;
}

/**
 * Markdown specs by node and mark name. They override the specs a node or mark declares in
 * its schema spec (`markdown` field), which override the built-in defaults.
 */
export interface MarkdownOptions {
  readonly nodes?: Readonly<Record<string, MarkdownNodeSpec>>;
  readonly marks?: Readonly<Record<string, MarkdownMarkSpec>>;
  /** Write lists without blank lines between items. Default `true`. */
  readonly tightLists?: boolean;
  /**
   * Large documents are serialized this many top-level blocks at a time, which keeps the time
   * linear in the document size; the output is the same. Default `200`; `Infinity` disables it.
   */
  readonly chunkSize?: number;
}

declare module "prosemirror-model" {
  interface NodeSpec {
    /** Markdown support for `@lexion-rte/tools/markdown`. */
    markdown?: MarkdownNodeSpec;
  }
  interface MarkSpec {
    /** Markdown support for `@lexion-rte/tools/markdown`. */
    markdown?: MarkdownMarkSpec;
  }
}

const defaultNode = (name: string): NodeSerializer => {
  const serialize = defaultMarkdownSerializer.nodes[name];
  if (!serialize) {
    throw new Error(`Missing default Markdown serializer: ${name}`);
  }
  return serialize;
};

const defaultMark = (name: string): MarkSerializer => {
  const serialize = defaultMarkdownSerializer.marks[name];
  if (!serialize) {
    throw new Error(`Missing default Markdown mark serializer: ${name}`);
  }
  return serialize;
};

/** The inline Markdown of a table cell: its blocks on one line, pipes escaped. */
const cellMarkdown = (cell: DocNode, serializer: () => MarkdownSerializer): string =>
  serializer()
    .serialize(cell, { tightLists: true })
    .replace(/\n+/g, " ")
    .replace(/\|/g, "\\|")
    .trim();

/** Built-in specs for the starter kit, tables, task lists and mentions. */
const builtInNodes = (serializer: () => MarkdownSerializer): Record<string, MarkdownNodeSpec> => ({
  paragraph: { serialize: defaultNode("paragraph"), parse: { paragraph: { block: "paragraph" } } },
  heading: {
    serialize: defaultNode("heading"),
    parse: {
      heading: { block: "heading", getAttrs: (tok) => ({ level: Number(tok.tag.slice(1)) }) }
    }
  },
  blockquote: {
    serialize: defaultNode("blockquote"),
    parse: { blockquote: { block: "blockquote" } }
  },
  code_block: {
    serialize: (state, node) => {
      const language = typeof node.attrs["language"] === "string" ? node.attrs["language"] : "";
      // A fence longer than any backtick run in the code.
      const runs = node.textContent.match(/`{3,}/g) ?? [];
      const fence = "`".repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
      state.write(`${fence}${language}\n`);
      state.text(node.textContent, false);
      state.write("\n");
      state.write(fence);
      state.closeBlock(node);
    },
    parse: {
      code_block: { block: "code_block", noCloseToken: true },
      fence: {
        block: "code_block",
        noCloseToken: true,
        getAttrs: (tok) => ({ language: tok.info.trim().split(/\s+/)[0] || null })
      }
    }
  },
  horizontal_rule: {
    serialize: defaultNode("horizontal_rule"),
    parse: { hr: { node: "horizontal_rule" } }
  },
  bullet_list: {
    serialize: defaultNode("bullet_list"),
    parse: { bullet_list: { block: "bullet_list" } }
  },
  ordered_list: {
    serialize: defaultNode("ordered_list"),
    parse: {
      ordered_list: {
        block: "ordered_list",
        getAttrs: (tok) => ({ order: Number(tok.attrGet("start") ?? 1) })
      }
    }
  },
  list_item: { serialize: defaultNode("list_item"), parse: { list_item: { block: "list_item" } } },
  hard_break: {
    serialize: defaultNode("hard_break"),
    parse: { hardbreak: { node: "hard_break" } }
  },
  image: {
    serialize: defaultNode("image"),
    parse: {
      image: {
        node: "image",
        getAttrs: (tok) => ({
          src: tok.attrGet("src"),
          title: tok.attrGet("title") || null,
          alt: tok.children?.[0]?.content || null
        })
      }
    }
  },
  text: { serialize: defaultNode("text") },
  task_list: {
    serialize: (state, node) => {
      state.renderList(node, "  ", () => "- ");
    },
    parse: { task_list: { block: "task_list" } }
  },
  task_item: {
    serialize: (state, node) => {
      state.write(node.attrs["checked"] ? "[x] " : "[ ] ");
      state.renderContent(node);
    },
    parse: {
      task_item: {
        block: "task_item",
        getAttrs: (tok) => ({ checked: tok.attrGet("checked") === "true" })
      }
    }
  },
  table: {
    serialize: (state, node) => {
      const rows: string[][] = [];
      node.forEach((row) => {
        const cells: string[] = [];
        row.forEach((cell) => {
          cells.push(cellMarkdown(cell, serializer));
        });
        rows.push(cells);
      });
      const columns = Math.max(1, ...rows.map((row) => row.length));
      const line = (cells: readonly string[]): string =>
        `| ${Array.from({ length: columns }, (_, index) => cells[index] ?? "").join(" | ")} |`;
      // GFM tables always have a header row: the first row is used.
      const [header = [], ...body] = rows;
      const lines = [
        line(header),
        line(Array.from({ length: columns }, () => "---")),
        ...body.map(line)
      ];
      state.write(lines.join("\n"));
      state.closeBlock(node);
    },
    parse: {
      table: { block: "table" },
      thead: { ignore: true },
      tbody: { ignore: true },
      tr: { block: "table_row" },
      th: { block: "table_header" },
      td: { block: "table_cell" }
    }
  },
  table_row: {},
  table_header: {},
  table_cell: {},
  mention: {
    serialize: (state, node) => {
      const label = node.attrs["label"] ?? node.attrs["id"];
      state.write(`@${typeof label === "string" ? label : ""}`);
    }
  }
});

const builtInMarks: Record<string, MarkdownMarkSpec> = {
  em: {
    serialize: defaultMark("em"),
    parse: { em: { mark: "em" } }
  },
  strong: {
    serialize: defaultMark("strong"),
    parse: { strong: { mark: "strong" } }
  },
  link: {
    serialize: defaultMark("link"),
    parse: {
      link: {
        mark: "link",
        getAttrs: (tok) => ({ href: tok.attrGet("href"), title: tok.attrGet("title") || null })
      }
    }
  },
  code: {
    serialize: defaultMark("code"),
    parse: { code_inline: { mark: "code", noCloseToken: true } }
  },
  strike: {
    serialize: { open: "~~", close: "~~", mixable: true, expelEnclosingWhitespace: true },
    parse: { s: { mark: "strike" } }
  }
};

type SpecSource<Spec> = (name: string) => Spec | undefined;

const resolveSpecs = <Spec>(
  names: readonly string[],
  sources: ReadonlyArray<SpecSource<Spec>>
): Map<string, Spec> => {
  const resolved = new Map<string, Spec>();
  for (const name of names) {
    for (const source of sources) {
      const spec = source(name);
      if (spec) {
        resolved.set(name, spec);
        break;
      }
    }
  }
  return resolved;
};

interface ResolvedSpecs {
  readonly nodes: Map<string, MarkdownNodeSpec>;
  readonly marks: Map<string, MarkdownMarkSpec>;
}

const resolve = (
  schema: Schema,
  options: MarkdownOptions,
  serializer: () => MarkdownSerializer
): ResolvedSpecs => {
  const defaults = builtInNodes(serializer);
  return {
    nodes: resolveSpecs<MarkdownNodeSpec>(Object.keys(schema.nodes), [
      (name) => options.nodes?.[name],
      (name) => schema.nodes[name]?.spec.markdown,
      (name) => defaults[name]
    ]),
    marks: resolveSpecs<MarkdownMarkSpec>(Object.keys(schema.marks), [
      (name) => options.marks?.[name],
      (name) => schema.marks[name]?.spec.markdown,
      (name) => builtInMarks[name]
    ])
  };
};

const serializers = new WeakMap<Schema, WeakMap<MarkdownOptions, MarkdownSerializer>>();
const noOptions: MarkdownOptions = {};

const createSerializer = (schema: Schema, options: MarkdownOptions): MarkdownSerializer => {
  const cached = serializers.get(schema)?.get(options);
  if (cached) {
    return cached;
  }
  let serializer: MarkdownSerializer | null = null;
  const self = (): MarkdownSerializer => serializer!;
  const specs = resolve(schema, options, self);
  const nodes: Record<string, NodeSerializer> = {};
  for (const [name, spec] of specs.nodes) {
    if (spec.serialize) {
      nodes[name] = spec.serialize;
    }
  }
  const marks: Record<string, MarkSerializer> = {};
  for (const [name, spec] of specs.marks) {
    if (spec.serialize) {
      marks[name] = spec.serialize;
    }
  }
  // Unknown nodes keep their content, unknown marks (underline, highlight…) their text.
  serializer = new MarkdownSerializer(nodes, marks, { strict: false });
  const perSchema = serializers.get(schema) ?? new WeakMap();
  perSchema.set(options, serializer);
  serializers.set(schema, perSchema);
  return serializer;
};

/** Turns GFM task list items (`- [ ] x`) into `task_list` / `task_item` tokens. */
const taskListRule = (state: { tokens: Token[] }): void => {
  const tokens = state.tokens;
  const taskPrefix = /^\[([ xX])\][ \t]+/;
  for (let index = 0; index < tokens.length; index += 1) {
    const open = tokens[index];
    if (open?.type !== "bullet_list_open") {
      continue;
    }
    // Items directly in this list, and the matching close token.
    const items: number[] = [];
    let depth = 0;
    let close = -1;
    for (let cursor = index; cursor < tokens.length; cursor += 1) {
      const token = tokens[cursor]!;
      depth += token.nesting;
      if (token.type === "list_item_open" && depth === 2) {
        items.push(cursor);
      }
      if (depth === 0) {
        close = cursor;
        break;
      }
    }
    const isTask = (itemIndex: number): boolean => {
      const inline = tokens[itemIndex + 2];
      return (
        tokens[itemIndex + 1]?.type === "paragraph_open" &&
        inline?.type === "inline" &&
        taskPrefix.test(inline.content)
      );
    };
    if (close < 0 || items.length === 0 || !items.every(isTask)) {
      continue;
    }
    open.type = "task_list_open";
    tokens[close]!.type = "task_list_close";
    for (const itemIndex of items) {
      const item = tokens[itemIndex]!;
      const inline = tokens[itemIndex + 2]!;
      const prefix = taskPrefix.exec(inline.content)!;
      item.type = "task_item_open";
      item.attrSet("checked", String(prefix[1]!.toLowerCase() === "x"));
      inline.content = inline.content.slice(prefix[0].length);
      const first = inline.children?.[0];
      if (first?.type === "text") {
        first.content = first.content.replace(taskPrefix, "");
      }
      // The matching close: the next list_item_close at the same level.
      let level = 0;
      for (let cursor = itemIndex; cursor < tokens.length; cursor += 1) {
        const token = tokens[cursor]!;
        level += token.nesting;
        if (level === 0 && token.type === "list_item_close") {
          token.type = "task_item_close";
          break;
        }
      }
    }
  }
};

/** Table cells hold blocks: wrap each cell's inline content in a paragraph. */
const tableCellParagraphRule = (state: { tokens: Token[]; Token: typeof Token }): void => {
  const tokens: Token[] = [];
  for (const token of state.tokens) {
    tokens.push(token);
    if (token.type === "th_open" || token.type === "td_open") {
      tokens.push(new state.Token("paragraph_open", "p", 1));
    } else if (token.type === "th_close" || token.type === "td_close") {
      tokens.splice(tokens.length - 1, 0, new state.Token("paragraph_close", "p", -1));
    }
  }
  state.tokens = tokens;
};

const parsers = new WeakMap<Schema, WeakMap<MarkdownOptions, MarkdownParser>>();

const createParser = (schema: Schema, options: MarkdownOptions): MarkdownParser => {
  const cached = parsers.get(schema)?.get(options);
  if (cached) {
    return cached;
  }
  // `html: false`: raw HTML in Markdown is kept as text, never parsed into the document.
  const markdownIt = new MarkdownIt("commonmark", { html: false });
  const specs = resolve(schema, options, () => createSerializer(schema, options));
  const tokens: Record<string, ParseSpec> = {};
  for (const spec of [...specs.nodes.values(), ...specs.marks.values()]) {
    Object.assign(tokens, spec.parse ?? {});
    spec.setup?.(markdownIt);
  }
  if (specs.marks.has("strike")) {
    markdownIt.enable("strikethrough");
  }
  if (["table", "table_row", "table_header", "table_cell"].every((name) => specs.nodes.has(name))) {
    markdownIt.enable("table");
    markdownIt.core.ruler.push("lexion_table_cells", tableCellParagraphRule);
  }
  if (specs.nodes.has("task_list") && specs.nodes.has("task_item")) {
    markdownIt.core.ruler.push("lexion_task_lists", taskListRule);
  }
  // Markdown the schema has no node or mark for degrades instead of failing: headings and
  // code become paragraphs, wrappers and formatting are dropped (their content is kept).
  const hasParagraph = specs.nodes.has("paragraph");
  if (hasParagraph) {
    tokens["heading"] ??= { block: "paragraph" };
    tokens["code_block"] ??= { block: "paragraph", noCloseToken: true };
    tokens["fence"] ??= { block: "paragraph", noCloseToken: true };
  }
  for (const name of [
    "blockquote",
    "bullet_list",
    "ordered_list",
    "list_item",
    "em",
    "strong",
    "link",
    "s"
  ]) {
    tokens[name] ??= { ignore: true };
  }
  for (const name of ["hr", "image", "hardbreak"]) {
    tokens[name] ??= { ignore: true, noCloseToken: true };
  }
  const parser = new MarkdownParser(schema, markdownIt, tokens);
  const perSchema = parsers.get(schema) ?? new WeakMap();
  perSchema.set(options, parser);
  parsers.set(schema, perSchema);
  return parser;
};

/** Default `MarkdownOptions.chunkSize`. */
const MARKDOWN_CHUNK_SIZE = 200;

/**
 * Whether the serializer output may be cut between `before` and `after`: where it writes
 * exactly one blank line. Not between adjacent blocks of one type that are not textblocks
 * (lists get an extra separator so that they do not merge), and not next to an empty textblock
 * (it writes nothing but a line break).
 */
const isEmptyTextblock = (node: DocNode): boolean => node.isTextblock && node.childCount === 0;
const isChunkBoundary = (before: DocNode, after: DocNode): boolean =>
  (before.type !== after.type || after.isTextblock) &&
  !isEmptyTextblock(before) &&
  !isEmptyTextblock(after);

/** Serializes a document (or any node) of `schema` to Markdown. */
export const serializeMarkdown = (node: DocNode, options: MarkdownOptions = noOptions): string => {
  const serializer = createSerializer(node.type.schema, options);
  const serializerOptions = { tightLists: options.tightLists ?? true };
  const chunkSize = Math.max(1, options.chunkSize ?? MARKDOWN_CHUNK_SIZE);
  if (node.childCount <= chunkSize || node.isTextblock) {
    return serializer.serialize(node, serializerOptions);
  }
  // prosemirror-markdown appends to one string and reads its last characters after every
  // block, which makes V8 flatten the whole string each time: quadratic in the output size
  // (~0.5 s for 9,000 blocks). Serializing chunks of top-level blocks keeps it linear.
  const chunks: string[] = [];
  let blocks: DocNode[] = [];
  const flush = () => {
    chunks.push(serializer.serialize(node.copy(Fragment.fromArray(blocks)), serializerOptions));
    blocks = [];
  };
  node.forEach((child) => {
    const previous = blocks[blocks.length - 1];
    if (previous && blocks.length >= chunkSize && isChunkBoundary(previous, child)) {
      flush();
    }
    blocks.push(child);
  });
  flush();
  return chunks.join("\n\n");
};

/** Parses Markdown into a document of `schema`. Raw HTML is kept as text. */
export const parseMarkdown = (
  schema: Schema,
  markdown: string,
  options: MarkdownOptions = noOptions
): DocNode => createParser(schema, options).parse(markdown);

/**
 * The editor's document as Markdown (CommonMark plus GFM tables, task lists and `~~strike~~`).
 * Formatting Markdown cannot express (underline, colors, highlight…) is dropped, the text kept.
 */
export const toMarkdown = (editor: LexionEditor, options: MarkdownOptions = noOptions): string =>
  serializeMarkdown(editor.doc, options);

/** Replaces the editor's document with parsed Markdown. */
export const fromMarkdown = (
  editor: LexionEditor,
  markdown: string,
  options: MarkdownOptions = noOptions
): void => {
  editor.setJSON(parseMarkdown(editor.schema, markdown, options).toJSON() as JSONDocument);
};
