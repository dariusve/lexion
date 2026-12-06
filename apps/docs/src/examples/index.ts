import type { Demo } from "./demo.js";
import codeBlocksSource from "./code-blocks.ts?raw";
import imagesSource from "./images.ts?raw";
import linksSource from "./links.ts?raw";
import markdownSource from "./markdown.ts?raw";
import mentionsSource from "./mentions.ts?raw";
import outlineSource from "./outline.ts?raw";
import richContentSource from "./rich-content.ts?raw";
import menusSource from "./menus.ts?raw";
import placeholderSource from "./placeholder.ts?raw";
import starterKitSource from "./starter-kit.ts?raw";
import tablesSource from "./tables.ts?raw";
import taskListSource from "./task-list.ts?raw";
import textFormattingSource from "./text-formatting.ts?raw";
import utilitiesSource from "./utilities.ts?raw";

export interface Example {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  /** The example module's source, shown next to the live demo. */
  readonly source: string;
  /** Loads the example module (code-split, so pages only load the demo they show). */
  readonly load: () => Promise<{ readonly mount: (host: HTMLElement) => Demo }>;
}

export const examples: readonly Example[] = [
  {
    id: "example-starter-kit",
    title: "Starter Kit",
    summary:
      "The default bundle with the toolbar preset: marks, headings, lists, quotes, code, history.",
    source: starterKitSource,
    load: () => import("./starter-kit.js")
  },
  {
    id: "example-placeholder",
    title: "Placeholder",
    summary: "Placeholder text per empty node, rendered with CSS (the document is unchanged).",
    source: placeholderSource,
    load: () => import("./placeholder.js")
  },
  {
    id: "example-text-formatting",
    title: "Text Formatting",
    summary:
      "TextStyle, Color, FontFamily, FontSize, Highlight, TextAlign, Subscript and Superscript.",
    source: textFormattingSource,
    load: () => import("./text-formatting.js")
  },
  {
    id: "example-links",
    title: "Links",
    summary: "Autolinks while typing, links on paste, and the href safety check.",
    source: linksSource,
    load: () => import("./links.js")
  },
  {
    id: "example-task-list",
    title: "Task Lists",
    summary: "Checklists with real checkboxes, nesting and Markdown input rules.",
    source: taskListSource,
    load: () => import("./task-list.js")
  },
  {
    id: "example-images",
    title: "Images",
    summary: "setImage, safe sources, and paste/drop uploads with a placeholder.",
    source: imagesSource,
    load: () => import("./images.js")
  },
  {
    id: "example-tables",
    title: "Tables",
    summary: "Tables on prosemirror-tables with the Table toolbar dropdown and column resizing.",
    source: tablesSource,
    load: () => import("./tables.js")
  },
  {
    id: "example-code-blocks",
    title: "Code Blocks",
    summary: "Code block languages and syntax highlighting with lowlight.",
    source: codeBlocksSource,
    load: () => import("./code-blocks.js")
  },
  {
    id: "example-mentions",
    title: "Mentions & Slash Commands",
    summary: "Suggestions for @mentions and /commands with the ready-made menu.",
    source: mentionsSource,
    load: () => import("./mentions.js")
  },
  {
    id: "example-menus",
    title: "Bubble & Floating Menus",
    summary: "A toolbar over selected text and next to empty lines.",
    source: menusSource,
    load: () => import("./menus.js")
  },
  {
    id: "example-outline",
    title: "Sections & Outline",
    summary:
      "TableOfContents with the outline sidebar, Details, CommentMark and InvisibleCharacters.",
    source: outlineSource,
    load: () => import("./outline.js")
  },
  {
    id: "example-rich-content",
    title: "Math, Media, Ruby, Emoji",
    summary: "Mathematics with an app renderer, Video and Audio embeds, Ruby and Emoji.",
    source: richContentSource,
    load: () => import("./rich-content.js")
  },
  {
    id: "example-utilities",
    title: "Typography, Focus, Count, Drag",
    summary: "CharacterCount, Typography, Focus and the DragHandle.",
    source: utilitiesSource,
    load: () => import("./utilities.js")
  },
  {
    id: "example-markdown",
    title: "Markdown",
    summary: "Import and export Markdown with @lexion-rte/tools/markdown, kept in sync both ways.",
    source: markdownSource,
    load: () => import("./markdown.js")
  }
];
