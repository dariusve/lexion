import { setBlockType } from "prosemirror-commands";
import { inputRules, type InputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import type { Attrs, MarkSpec, MarkType, NodeSpec, NodeType, Schema } from "prosemirror-model";
import type { Command, Plugin } from "prosemirror-state";
import {
  mergeDOMOutputAttributes,
  type CommandHandler,
  type EditorCommandContext
} from "@lexion-rte/core";

import { isBlockActive } from "./helpers.js";

/** Extra DOM attributes rendered on a node or mark (Tiptap's `HTMLAttributes`). */
export type HTMLAttributes = Readonly<Record<string, string>>;

export interface HTMLAttributesOptions {
  readonly HTMLAttributes: HTMLAttributes;
}

export const asEditorCommand =
  (command: Command): CommandHandler =>
  (context) =>
    command(context.state, context.dispatch);

export const getNodeType = (name: string, schema: Schema): NodeType => {
  const nodeType = schema.nodes[name];
  if (!nodeType) {
    throw new Error(`Missing required node type: ${name}`);
  }
  return nodeType;
};

export const getMarkType = (name: string, schema: Schema): MarkType => {
  const markType = schema.marks[name];
  if (!markType) {
    throw new Error(`Missing required mark type: ${name}`);
  }
  return markType;
};

/**
 * Returns `spec` with `attributes` merged into its `toDOM` output. Without attributes the
 * spec object itself is returned, so a schema built from the default specs (such as
 * `starterKitSchema`) can be combined with the extensions.
 */
export const withHTMLAttributes = <Spec extends NodeSpec | MarkSpec>(
  spec: Spec,
  attributes: HTMLAttributes
): Spec => {
  const toDOM = spec.toDOM as
    ((...args: never[]) => ReturnType<NonNullable<NodeSpec["toDOM"]>>) | undefined;
  if (!toDOM || Object.keys(attributes).length === 0) {
    return spec;
  }
  return {
    ...spec,
    toDOM: (...args: never[]) => mergeDOMOutputAttributes(toDOM(...args), attributes)
  };
};

/**
 * Sets every selected textblock to `nodeType`, or back to a paragraph when they all already
 * are `nodeType` (with `attributes`).
 */
export const toggleTextblockType = (
  context: EditorCommandContext,
  nodeType: NodeType,
  attributes?: Attrs
): boolean => {
  const paragraph = getNodeType("paragraph", context.schema);
  if (isBlockActive(context.state, nodeType, attributes)) {
    return setBlockType(paragraph)(context.state, context.dispatch);
  }
  return setBlockType(nodeType, attributes)(context.state, context.dispatch);
};

export const insertNode =
  (nodeType: NodeType): CommandHandler =>
  (context) => {
    try {
      const transaction = context.state.tr.replaceSelectionWith(nodeType.create()).scrollIntoView();
      context.dispatch?.(transaction);
      return true;
    } catch {
      return false;
    }
  };

/** Builds the editor plugins for an extension's key bindings and input rules. */
export const shortcutPlugins = (
  bindings: Readonly<Record<string, Command>>,
  rules: readonly InputRule[] = []
): Plugin[] => {
  const plugins: Plugin[] = [];
  if (rules.length > 0) {
    plugins.push(inputRules({ rules: [...rules] }));
  }
  if (Object.keys(bindings).length > 0) {
    plugins.push(keymap(bindings));
  }
  return plugins;
};

export const isMac = (): boolean =>
  typeof navigator !== "undefined" && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
