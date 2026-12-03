import { starterKitCommandNames } from "@lexion-rte/starter-kit";

import { lexionToolbarIcons } from "./icons.js";
import { createLinkToolbarItem } from "./popover-items.js";
import type {
  LexionStarterKitToolbarPresetOptions,
  LexionTableToolbarPresetOptions,
  LexionToolbarDropdownOptionInput,
  LexionToolbarItemInput,
  LexionToolbarItemState
} from "./types.js";

export const createToolbarSeparatorItem = (
  id: string,
  state: LexionToolbarItemState = "enabled"
): LexionToolbarItemInput => ({
  id,
  separator: true,
  state
});

const withStarterKitLabel = (
  label: string,
  withLabels: boolean | undefined
): Pick<LexionToolbarItemInput, "label" | "title"> => ({
  ...(withLabels === false ? {} : { label }),
  title: label
});

export const createStarterKitToolbarItems = (
  options: LexionStarterKitToolbarPresetOptions = {}
): readonly LexionToolbarItemInput[] => {
  const state = options.state ?? "enabled";
  const withLabels = options.withLabels ?? true;
  const linkAttributes = options.linkAttributes;
  const linkItems: readonly LexionToolbarItemInput[] =
    linkAttributes === undefined
      ? [createLinkToolbarItem({ state, withLabel: withLabels })]
      : [
          {
            id: "set-link",
            iconClass: lexionToolbarIcons.link,
            command: starterKitCommandNames.setLink,
            args: [linkAttributes],
            state,
            ...withStarterKitLabel("Set Link", withLabels)
          },
          {
            id: "unset-link",
            iconClass: lexionToolbarIcons.unlink,
            command: starterKitCommandNames.unsetLink,
            state,
            ...withStarterKitLabel("Unset Link", withLabels)
          }
        ];

  return [
    {
      id: "paragraph",
      iconClass: lexionToolbarIcons.paragraph,
      command: starterKitCommandNames.setParagraph,
      state,
      ...withStarterKitLabel("Paragraph", withLabels)
    },
    {
      id: "heading-1",
      iconClass: lexionToolbarIcons.heading1,
      command: starterKitCommandNames.toggleHeading,
      args: [1],
      state,
      ...withStarterKitLabel("H1", withLabels)
    },
    {
      id: "heading-2",
      iconClass: lexionToolbarIcons.heading2,
      command: starterKitCommandNames.toggleHeading,
      args: [2],
      state,
      ...withStarterKitLabel("H2", withLabels)
    },
    {
      id: "heading-3",
      iconClass: lexionToolbarIcons.heading3,
      command: starterKitCommandNames.toggleHeading,
      args: [3],
      state,
      ...withStarterKitLabel("H3", withLabels)
    },
    {
      id: "bold",
      iconClass: lexionToolbarIcons.bold,
      command: starterKitCommandNames.toggleBold,
      state,
      ...withStarterKitLabel("Bold", withLabels)
    },
    {
      id: "italic",
      iconClass: lexionToolbarIcons.italic,
      command: starterKitCommandNames.toggleItalic,
      state,
      ...withStarterKitLabel("Italic", withLabels)
    },
    {
      id: "code",
      iconClass: lexionToolbarIcons.code,
      command: starterKitCommandNames.toggleCode,
      state,
      ...withStarterKitLabel("Code", withLabels)
    },
    {
      id: "strike",
      iconClass: lexionToolbarIcons.strike,
      command: starterKitCommandNames.toggleStrike,
      state,
      ...withStarterKitLabel("Strike", withLabels)
    },
    {
      id: "underline",
      iconClass: lexionToolbarIcons.underline,
      command: starterKitCommandNames.toggleUnderline,
      state,
      ...withStarterKitLabel("Underline", withLabels)
    },
    {
      id: "blockquote",
      iconClass: lexionToolbarIcons.quote,
      command: starterKitCommandNames.toggleBlockquote,
      state,
      ...withStarterKitLabel("Quote", withLabels)
    },
    {
      id: "code-block",
      iconClass: lexionToolbarIcons.codeBlock,
      command: starterKitCommandNames.toggleCodeBlock,
      state,
      ...withStarterKitLabel("Code Block", withLabels)
    },
    {
      id: "bullet-list",
      iconClass: lexionToolbarIcons.bulletList,
      command: starterKitCommandNames.wrapBulletList,
      state,
      ...withStarterKitLabel("Bullet List", withLabels)
    },
    {
      id: "ordered-list",
      iconClass: lexionToolbarIcons.orderedList,
      command: starterKitCommandNames.wrapOrderedList,
      state,
      ...withStarterKitLabel("Ordered List", withLabels)
    },
    {
      id: "outdent",
      iconClass: lexionToolbarIcons.outdent,
      command: starterKitCommandNames.liftListItem,
      state,
      ...withStarterKitLabel("Outdent", withLabels)
    },
    {
      id: "indent",
      iconClass: lexionToolbarIcons.indent,
      command: starterKitCommandNames.sinkListItem,
      state,
      ...withStarterKitLabel("Indent", withLabels)
    },
    ...linkItems,
    {
      id: "horizontal-rule",
      iconClass: lexionToolbarIcons.horizontalRule,
      command: starterKitCommandNames.insertHorizontalRule,
      state,
      ...withStarterKitLabel("Rule", withLabels)
    },
    {
      id: "hard-break",
      iconClass: lexionToolbarIcons.hardBreak,
      command: starterKitCommandNames.insertHardBreak,
      state,
      ...withStarterKitLabel("Break", withLabels)
    },
    {
      id: "undo",
      iconClass: lexionToolbarIcons.undo,
      command: starterKitCommandNames.undo,
      state,
      ...withStarterKitLabel("Undo", withLabels)
    },
    {
      id: "redo",
      iconClass: lexionToolbarIcons.redo,
      command: starterKitCommandNames.redo,
      state,
      ...withStarterKitLabel("Redo", withLabels)
    }
  ];
};

/**
 * A "Table" dropdown for the `Table` extensions of `@lexion-rte/starter-kit` (insert a table,
 * add or delete rows and columns, merge or split cells, toggle headers, delete the table).
 * Kept out of `createStarterKitToolbarItems` because the commands only exist when the table
 * extensions are registered. Options the selection does not allow are disabled automatically.
 */
export const createTableToolbarItems = (
  options: LexionTableToolbarPresetOptions = {}
): readonly LexionToolbarItemInput[] => {
  const state = options.state ?? "enabled";
  const withLabels = options.withLabels ?? true;
  const insertOptions = options.insertTable ?? { rows: 3, cols: 3, withHeaderRow: true };
  const option = (
    id: string,
    iconClass: (typeof lexionToolbarIcons)[keyof typeof lexionToolbarIcons],
    command: string,
    label: string,
    args?: readonly unknown[]
  ): LexionToolbarDropdownOptionInput => ({
    id,
    iconClass,
    command,
    label,
    title: label,
    state,
    ...(args ? { args } : {})
  });
  return [
    {
      id: "table",
      iconClass: lexionToolbarIcons.table,
      state,
      ...withStarterKitLabel("Table", withLabels),
      items: [
        option("insert-table", lexionToolbarIcons.insertTable, "insertTable", "Insert table", [
          insertOptions
        ]),
        option("add-row-before", lexionToolbarIcons.addRowBefore, "addRowBefore", "Row above"),
        option("add-row-after", lexionToolbarIcons.addRowAfter, "addRowAfter", "Row below"),
        option("delete-row", lexionToolbarIcons.deleteRow, "deleteRow", "Delete row"),
        option(
          "add-column-before",
          lexionToolbarIcons.addColumnBefore,
          "addColumnBefore",
          "Column left"
        ),
        option(
          "add-column-after",
          lexionToolbarIcons.addColumnAfter,
          "addColumnAfter",
          "Column right"
        ),
        option("delete-column", lexionToolbarIcons.deleteColumn, "deleteColumn", "Delete column"),
        option("merge-cells", lexionToolbarIcons.mergeCells, "mergeCells", "Merge cells"),
        option("split-cell", lexionToolbarIcons.splitCell, "splitCell", "Split cell"),
        option(
          "toggle-header-row",
          lexionToolbarIcons.toggleHeaderRow,
          "toggleHeaderRow",
          "Header row"
        ),
        option(
          "toggle-header-column",
          lexionToolbarIcons.toggleHeaderColumn,
          "toggleHeaderColumn",
          "Header column"
        ),
        option("delete-table", lexionToolbarIcons.deleteTable, "deleteTable", "Delete table")
      ]
    }
  ];
};
