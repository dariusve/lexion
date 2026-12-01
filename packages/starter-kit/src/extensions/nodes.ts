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
  shortcutPlugins,
  toggleTextblockType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { isBlockActive } from "../helpers.js";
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

/** Default node specs used by the starter-kit node extensions. */
export const starterKitNodeSpecs = {
  blockquote: specOf(basicNodes, "blockquote"),
  horizontal_rule: specOf(basicNodes, "horizontal_rule"),
  heading: specOf(basicNodes, "heading"),
  code_block: specOf(basicNodes, "code_block"),
  image: specOf(basicNodes, "image"),
  ordered_list: specOf(listNodes, "ordered_list"),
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
  addEditorPlugins: ({ name, schema }) => {
    const blockquote = getNodeType(name, schema);
    return shortcutPlugins({ "Shift-Mod-b": wrapIn(blockquote) }, [
      wrappingInputRule(/^\s*>\s$/, blockquote)
    ]);
  }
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
  addEditorPlugins: ({ name, schema }) => {
    const horizontalRule = getNodeType(name, schema);
    return shortcutPlugins({}, [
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
    ]);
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
  addEditorPlugins: ({ name, schema, options }) => {
    const heading = getNodeType(name, schema);
    const bindings: Record<string, Command> = {};
    const rules: InputRule[] = [];
    for (const level of options.levels) {
      bindings[`Mod-Alt-${level}`] = setBlockType(heading, { level });
      rules.push(textblockTypeInputRule(new RegExp(`^#{${level}}\\s$`), heading, { level }));
    }
    return shortcutPlugins(bindings, rules);
  }
});

export const CodeBlock = Node.create<HTMLAttributesOptions>({
  name: "code_block",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) => withHTMLAttributes(starterKitNodeSpecs.code_block, options.HTMLAttributes),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.toggleCodeBlock]: (context) =>
      toggleTextblockType(context, getNodeType(name, context.schema))
  }),
  addEditorPlugins: ({ name, schema }) => {
    const codeBlock = getNodeType(name, schema);
    return shortcutPlugins({ "Mod-Alt-c": setBlockType(codeBlock) }, [
      textblockTypeInputRule(/^```$/, codeBlock)
    ]);
  }
});

/**
 * Inline image node (`src`, `alt`, `title`). Kept in the starter kit so existing documents
 * with images still load; a full image extension (upload, commands) is tracked in #13.
 */
export const Image = Node.create<HTMLAttributesOptions>({
  name: "image",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) => withHTMLAttributes(starterKitNodeSpecs.image, options.HTMLAttributes)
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
  addEditorPlugins: ({ name, schema }) => {
    const orderedList = getNodeType(name, schema);
    return shortcutPlugins({ "Shift-Mod-7": wrapInList(orderedList) }, [
      wrappingInputRule(
        /^(\d+)\.\s$/,
        orderedList,
        (match) => ({ order: Number(match[1]) }),
        (match, node) => node.childCount + Number(node.attrs["order"]) === Number(match[1])
      )
    ]);
  }
});

export const BulletList = Node.create<HTMLAttributesOptions>({
  name: "bullet_list",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) =>
    withHTMLAttributes(starterKitNodeSpecs.bullet_list, options.HTMLAttributes),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.wrapBulletList]: wrapListCommand(name)
  }),
  addEditorPlugins: ({ name, schema }) => {
    const bulletList = getNodeType(name, schema);
    return shortcutPlugins({ "Shift-Mod-8": wrapInList(bulletList) }, [
      wrappingInputRule(/^\s*([-+*])\s$/, bulletList)
    ]);
  }
});

/** List item node with the `liftListItem` / `sinkListItem` commands. Keys live in `ListKeymap`. */
export const ListItem = Node.create<HTMLAttributesOptions>({
  name: "list_item",
  addOptions: defaultHTMLAttributes,
  spec: ({ options }) => withHTMLAttributes(starterKitNodeSpecs.list_item, options.HTMLAttributes),
  addCommands: ({ name }) => ({
    [starterKitCommandNames.liftListItem]: (context) =>
      pmLiftListItem(getNodeType(name, context.schema))(context.state, context.dispatch),
    [starterKitCommandNames.sinkListItem]: (context) =>
      pmSinkListItem(getNodeType(name, context.schema))(context.state, context.dispatch)
  })
});
