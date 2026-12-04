import { lift, setBlockType, wrapIn } from "prosemirror-commands";
import { InputRule, textblockTypeInputRule, wrappingInputRule } from "prosemirror-inputrules";
import type { NodeSpec } from "prosemirror-model";
import { schema as basicSchema } from "prosemirror-schema-basic";
import {
  addListNodes,
  liftListItem as pmLiftListItem,
  sinkListItem as pmSinkListItem,
  wrapInList
} from "prosemirror-schema-list";
import type { Command } from "prosemirror-state";
import { Node, type CommandHandler } from "@lexion-rte/core";

import { starterKitCommandNames } from "../command-names.js";
import {
  asEditorCommand,
  getNodeType,
  insertNode,
  toggleTextblockType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { isBlockActive } from "../helpers.js";
import { codeBlockNodeSpec } from "./code-block.js";
import { imageNodeSpec } from "./image.js";
import type { HeadingAttributes } from "../types.js";

const basicNodes = basicSchema.spec.nodes;
const listNodes = addListNodes(basicNodes, "paragraph block*", "block");

const specOf = (map: typeof basicNodes, name: string): NodeSpec => {
  const spec = map.get(name);
  if (!spec) {
    throw new Error(`Missing base node spec: ${name}`);
  }
  return spec;
};

/**
 * The base ordered list spec reads `start` with `+value`, so `<ol start="abc">` became
 * `order: NaN` and was written back as `start="NaN"`. Keep only integers; anything else is 1.
 */
const orderedListSpec = (spec: NodeSpec): NodeSpec => ({
  ...spec,
  parseDOM: [
    {
      tag: "ol",
      getAttrs: (dom) => {
        const value = (dom as HTMLElement).getAttribute("start")?.trim() ?? "";
        const order = /^-?\d+$/.test(value) ? Number(value) : 1;
        return { order };
      }
    }
  ]
});

/** Default node specs used by the starter-kit node extensions. */
export const starterKitNodeSpecs = {
  blockquote: specOf(basicNodes, "blockquote"),
  horizontal_rule: specOf(basicNodes, "horizontal_rule"),
  heading: specOf(basicNodes, "heading"),
  code_block: codeBlockNodeSpec,
  image: imageNodeSpec,
  ordered_list: orderedListSpec(specOf(listNodes, "ordered_list")),
  bullet_list: specOf(listNodes, "bullet_list"),
  list_item: specOf(listNodes, "list_item")
} as const;

const defaultHTMLAttributes = (): HTMLAttributesOptions => ({ HTMLAttributes: {} });

export const Blockquote = Node.create<HTMLAttributesOptions>({
  name: "blockquote",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) => withHTMLAttributes(starterKitNodeSpecs.blockquote, options.HTMLAttributes),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.toggleBlockquote]: (context) => {
      const blockquote = getNodeType(name, context.schema);
      const lifted = isBlockActive(context.state, blockquote) && asEditorCommand(lift)(context);
      return lifted || wrapIn(blockquote)(context.state, context.dispatch);
    }
  }),
  addKeyboardShortcuts: ({ name, schema }) => ({
    "Shift-Mod-b": wrapIn(getNodeType(name, schema))
  }),
  addInputRules: ({ name, schema }) => [wrappingInputRule(/^\s*>\s$/, getNodeType(name, schema))]
});

export const HorizontalRule = Node.create<HTMLAttributesOptions>({
  name: "horizontal_rule",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) =>
    withHTMLAttributes(starterKitNodeSpecs.horizontal_rule, options.HTMLAttributes),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.insertHorizontalRule]: (context) =>
      insertNode(getNodeType(name, context.schema))(context)
  }),
  addInputRules: ({ name, schema }) => {
    const horizontalRule = getNodeType(name, schema);
    return [
      new InputRule(/^(?:---|___|\*\*\*)$/, (state, _match, start, end) => {
        const $start = state.doc.resolve(start);
        if (!$start.parent.isTextblock || $start.parent.content.size !== end - start) {
          // Only convert when the marker is the whole line.
          return null;
        }
        return state.tr
          .replaceRangeWith($start.before(), $start.after(), horizontalRule.create())
          .scrollIntoView();
      })
    ];
  }
});

export type HeadingLevel = HeadingAttributes["level"];

export interface HeadingOptions extends HTMLAttributesOptions {
  /** Heading levels the commands, shortcuts and input rules allow. Default `1..6`. */
  readonly levels: readonly HeadingLevel[];
}

export const Heading = Node.create<HeadingOptions>({
  name: "heading",
  addOptions: () => ({ levels: [1, 2, 3, 4, 5, 6], HTMLAttributes: {} }),
  spec: ({ options }) => withHTMLAttributes(starterKitNodeSpecs.heading, options.HTMLAttributes),
  addCommands: ({ name, options }) => ({
    [starterKitCommandNames.toggleHeading]: (context, levelValue) => {
      if (!options.levels.includes(levelValue as HeadingLevel)) {
        return false;
      }
      return toggleTextblockType(context, getNodeType(name, context.schema), {
        level: levelValue as HeadingLevel
      });
    }
  }),
  addKeyboardShortcuts: ({ name, schema, options }) => {
    const heading = getNodeType(name, schema);
    const bindings: Record<string, Command> = {};
    for (const level of options.levels) {
      bindings[`Mod-Alt-${level}`] = setBlockType(heading, { level });
    }
    return bindings;
  },
  addInputRules: ({ name, schema, options }) => {
    const heading = getNodeType(name, schema);
    return options.levels.map((level) =>
      textblockTypeInputRule(new RegExp(`^#{${level}}\\s$`), heading, { level })
    );
  }
});

const wrapListCommand =
  (name: string): CommandHandler =>
  (context) =>
    wrapInList(getNodeType(name, context.schema))(context.state, context.dispatch);

export const OrderedList = Node.create<HTMLAttributesOptions>({
  name: "ordered_list",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) =>
    withHTMLAttributes(starterKitNodeSpecs.ordered_list, options.HTMLAttributes),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.wrapOrderedList]: wrapListCommand(name)
  }),
  addKeyboardShortcuts: ({ name, schema }) => ({
    "Shift-Mod-7": wrapInList(getNodeType(name, schema))
  }),
  addInputRules: ({ name, schema }) => [
    wrappingInputRule(
      /^(\d+)\.\s$/,
      getNodeType(name, schema),
      (match) => ({ order: Number(match[1]) }),
      (match, node) => node.childCount + Number(node.attrs["order"]) === Number(match[1])
    )
  ]
});

export const BulletList = Node.create<HTMLAttributesOptions>({
  name: "bullet_list",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) =>
    withHTMLAttributes(starterKitNodeSpecs.bullet_list, options.HTMLAttributes),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.wrapBulletList]: wrapListCommand(name)
  }),
  addKeyboardShortcuts: ({ name, schema }) => ({
    "Shift-Mod-8": wrapInList(getNodeType(name, schema))
  }),
  addInputRules: ({ name, schema }) => [
    wrappingInputRule(/^\s*([-+*])\s$/, getNodeType(name, schema))
  ]
});

export interface ListItemOptions extends HTMLAttributesOptions {
  /**
   * Write an item that holds one plain paragraph (optionally followed by nested lists) without
   * the `<p>`: `<li>text</li>`, `<li>text<ul>…</ul></li>`, a common way to write lists. HTML
   * output only (the `lexionHTML` hint of `@lexion-rte/tools`); the document and the editor's
   * DOM keep the paragraph. Default `false`.
   */
  readonly bareParagraphs: boolean;
}

/** Node types that may follow an item's unwrapped paragraph (see `bareParagraphs`). */
const nestedListTypes = ["bullet_list", "ordered_list", "task_list"];

/** List item node with the `liftListItem` / `sinkListItem` commands. Keys live in `ListKeymap`. */
export const ListItem = Node.create<ListItemOptions>({
  name: "list_item",
  addOptions: () => ({ bareParagraphs: false, HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      options.bareParagraphs
        ? {
            ...starterKitNodeSpecs.list_item,
            lexionHTML: { unwrapSingleParagraph: true, paragraphFollowers: nestedListTypes }
          }
        : starterKitNodeSpecs.list_item,
      options.HTMLAttributes
    ),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.liftListItem]: (context) =>
      pmLiftListItem(getNodeType(name, context.schema))(context.state, context.dispatch),
    [starterKitCommandNames.sinkListItem]: (context) =>
      pmSinkListItem(getNodeType(name, context.schema))(context.state, context.dispatch)
  })
});
