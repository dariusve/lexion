import type { Schema } from "prosemirror-model";
import {
  Extension,
  composeSchema,
  flattenExtensions,
  type CommandMap,
  type DeepPartial,
  type LexionExtension,
  type LexionExtensionDefinition
} from "@lexion-rte/core";

import {
  BaseKeymap,
  Dropcursor,
  Gapcursor,
  HardBreak,
  History,
  ListKeymap,
  Paragraph,
  TrailingNode,
  type DropcursorOptions,
  type HistoryOptions
} from "./extensions/behaviors.js";
import {
  Bold,
  Code,
  Italic,
  Link,
  type ItalicOptions,
  Strike,
  Underline,
  type LinkOptions
} from "./extensions/marks.js";
import {
  Blockquote,
  BulletList,
  Heading,
  HorizontalRule,
  ListItem,
  OrderedList,
  type HeadingOptions,
  type ListItemOptions
} from "./extensions/nodes.js";
import { CodeBlock, type CodeBlockOptions } from "./extensions/code-block.js";
import { Image, type ImageOptions } from "./extensions/image.js";
import { PasteCleanup, type PasteCleanupOptions } from "./extensions/paste-cleanup.js";
import type { HTMLAttributesOptions } from "./extension-helpers.js";

/** `false` leaves the extension out; an object configures it. */
type Toggle<Options> = false | DeepPartial<Options>;

export interface StarterKitOptions {
  readonly history?: Toggle<HistoryOptions>;
  readonly listKeymap?: false;
  readonly paragraph?: false;
  readonly blockquote?: Toggle<HTMLAttributesOptions>;
  readonly horizontalRule?: Toggle<HTMLAttributesOptions>;
  readonly heading?: Toggle<HeadingOptions>;
  readonly codeBlock?: Toggle<CodeBlockOptions>;
  readonly image?: Toggle<ImageOptions>;
  readonly orderedList?: Toggle<HTMLAttributesOptions>;
  readonly bulletList?: Toggle<HTMLAttributesOptions>;
  readonly listItem?: Toggle<ListItemOptions>;
  readonly link?: Toggle<LinkOptions>;
  readonly italic?: Toggle<ItalicOptions>;
  readonly bold?: Toggle<HTMLAttributesOptions>;
  readonly code?: Toggle<HTMLAttributesOptions>;
  readonly strike?: Toggle<HTMLAttributesOptions>;
  readonly underline?: Toggle<HTMLAttributesOptions>;
  readonly hardBreak?: false;
  readonly baseKeymap?: false;
  readonly gapcursor?: false;
  readonly dropcursor?: Toggle<DropcursorOptions>;
  readonly trailingNode?: false;
  readonly pasteCleanup?: Toggle<PasteCleanupOptions>;
}

type AnyDefinition = LexionExtensionDefinition<unknown, unknown>;

/**
 * The bundled extensions, in registration order. The order fixes the schema order: marks
 * keep the rank they had in the original starter-kit schema (link, em, strong, code,
 * strike, underline), so mark order in JSON does not change.
 */
const bundle: ReadonlyArray<readonly [keyof StarterKitOptions, AnyDefinition]> = [
  ["history", History],
  ["listKeymap", ListKeymap],
  ["paragraph", Paragraph],
  ["blockquote", Blockquote],
  ["horizontalRule", HorizontalRule],
  ["heading", Heading],
  ["codeBlock", CodeBlock],
  ["image", Image],
  ["orderedList", OrderedList],
  ["bulletList", BulletList],
  ["listItem", ListItem],
  ["link", Link],
  ["italic", Italic],
  ["bold", Bold],
  ["code", Code],
  ["strike", Strike],
  ["underline", Underline],
  ["hardBreak", HardBreak],
  ["baseKeymap", BaseKeymap],
  ["gapcursor", Gapcursor],
  ["dropcursor", Dropcursor],
  ["trailingNode", TrailingNode],
  ["pasteCleanup", PasteCleanup]
] as unknown as ReadonlyArray<readonly [keyof StarterKitOptions, AnyDefinition]>;

/**
 * Every starter-kit extension as one entry. Disable or configure parts with `configure()`:
 *
 * ```ts
 * StarterKit.configure({ heading: { levels: [1, 2, 3] }, strike: false })
 * ```
 *
 * Disabling `listItem` while a list is enabled fails schema creation (lists need it).
 */
export const StarterKit = Extension.create<StarterKitOptions>({
  name: "starter-kit",
  addOptions: () => ({}),
  addExtensions: ({ options }) => {
    const extensions: LexionExtension[] = [];
    for (const [optionName, definition] of bundle) {
      const setting = options[optionName];
      if (setting === false) {
        continue;
      }
      extensions.push(setting ? definition.configure(setting as never) : definition);
    }
    return extensions;
  }
});

/** The default starter kit. Same as `StarterKit`. */
export const starterKitExtension = StarterKit;

/** Builds the schema of the default starter kit. */
export const createStarterKitSchema = (): Schema => composeSchema([StarterKit]);

/** Schema of the default starter kit. */
export const starterKitSchema = createStarterKitSchema();

/** The commands of every default starter-kit extension, as one map. */
export const createStarterKitCommands = (): CommandMap => {
  const commands: Record<string, CommandMap[string]> = {};
  for (const extension of flattenExtensions([StarterKit])) {
    Object.assign(commands, extension.commands?.({ schema: starterKitSchema }) ?? {});
  }
  return commands;
};
