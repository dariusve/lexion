import { Extension, type PluginLifecycleContext } from "@lexion-rte/core";

import {
  createSuggestionPlugin,
  type SuggestionRange,
  type SuggestionRenderer
} from "../suggestion.js";
import type { SuggestionBehaviorOptions } from "./mention.js";

export interface SlashCommandItem {
  readonly title: string;
  readonly description?: string;
  /** Extra words the filter matches (`"h1"`, `"title"`). */
  readonly keywords?: readonly string[];
  /** Icon hint for renderers (a name, an emoji…). */
  readonly icon?: string;
  /** Runs the item. `range` is the `/query` text, which the command should replace. */
  readonly command: (props: {
    readonly editor: PluginLifecycleContext["editor"];
    readonly range: SuggestionRange;
  }) => void;
}

export interface SlashCommandsOptions {
  /** Trigger character. Default `"/"`. */
  readonly char: string;
  readonly items: readonly SlashCommandItem[];
  /** Items for a query. Default: title contains it, or a keyword starts with it. */
  readonly filter: (
    items: readonly SlashCommandItem[],
    query: string
  ) => readonly SlashCommandItem[];
  /** Shows the items; see `createSuggestionMenu` in `@lexion-rte/ui`. */
  readonly render: (() => SuggestionRenderer<SlashCommandItem>) | undefined;
  readonly suggestion: SuggestionBehaviorOptions;
}

export const filterSlashCommandItems = (
  items: readonly SlashCommandItem[],
  query: string
): readonly SlashCommandItem[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return items;
  }
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(needle) ||
      (item.keywords ?? []).some((keyword) => keyword.toLowerCase().startsWith(needle))
  );
};

/** Starter-kit block commands. Each replaces the `/query` text in the same undo step. */
export const defaultSlashCommandItems: readonly SlashCommandItem[] = [
  {
    title: "Text",
    description: "Plain paragraph",
    keywords: ["paragraph", "p"],
    icon: "paragraph",
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setParagraph().run();
    }
  },
  ...([1, 2, 3] as const).map((level): SlashCommandItem => ({
    title: `Heading ${level}`,
    description: level === 1 ? "Large section title" : level === 2 ? "Section title" : "Subsection",
    keywords: [`h${level}`, "heading", "title"],
    icon: `heading${level}`,
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleHeading(level).run();
    }
  })),
  {
    title: "Bullet list",
    description: "Unordered list",
    keywords: ["ul", "list", "bullets"],
    icon: "bulletList",
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).wrapBulletList().run();
    }
  },
  {
    title: "Numbered list",
    description: "Ordered list",
    keywords: ["ol", "list", "ordered"],
    icon: "orderedList",
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).wrapOrderedList().run();
    }
  },
  {
    title: "Quote",
    description: "Blockquote",
    keywords: ["blockquote", "citation"],
    icon: "blockquote",
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleBlockquote().run();
    }
  },
  {
    title: "Code block",
    description: "Preformatted code",
    keywords: ["code", "pre"],
    icon: "codeBlock",
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleCodeBlock().run();
    }
  },
  {
    title: "Divider",
    description: "Horizontal rule",
    keywords: ["hr", "rule", "separator"],
    icon: "horizontalRule",
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).insertHorizontalRule().run();
    }
  }
];

/**
 * A `/` menu of block commands, built on the suggestion plugin. Not part of `StarterKit`.
 *
 * ```ts
 * SlashCommands.configure({ render: createSuggestionMenu({ itemLabel: (item) => item.title }) })
 * ```
 */
export const SlashCommands = Extension.create<SlashCommandsOptions>({
  name: "slashCommands",
  addOptions: () => ({
    char: "/",
    items: defaultSlashCommandItems,
    filter: filterSlashCommandItems,
    render: undefined,
    suggestion: {}
  }),
  addEditorPlugins: ({ editor, options }) => [
    createSuggestionPlugin<SlashCommandItem>({
      ...options.suggestion,
      editor,
      char: options.char,
      items: ({ query }) => options.filter(options.items, query),
      ...(options.render ? { render: options.render } : {}),
      command: ({ range, props }) => {
        props.command({ editor, range });
      }
    })
  ]
});
