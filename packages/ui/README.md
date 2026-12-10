![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/ui

Framework-agnostic UI primitives for Lexion integrations.

## Overview

`@lexion-rte/ui` provides:

- `LexionToolbar`: an accessible toolbar with icon-first buttons, dropdowns and presets for the starter kit and tables
- `BubbleMenu` / `FloatingMenu`: show any element over a selection or next to an empty line (see [Bubble Menu and Floating Menu](#bubble-menu-and-floating-menu))
- `createSuggestionMenu`: the popup for mentions, slash commands and other suggestions (see [Suggestion Menu](#suggestion-menu))
- `DragHandle`: drag top-level blocks by a handle (see [Drag Handle](#drag-handle))
- editing pickers and panels for the toolbar: link and image-from-URL popovers, font color, background color, font size and block format, insert table, table and cell properties, a table toolbar, an image toolbar with `ImageResize`, special characters, list properties and editing buttons (see [Popovers](#popovers))
- a read-only mode for the toolbar (`readOnly`, `toolbar.setReadOnly()`)

They are plain DOM, so they work with every adapter.

The toolbar supports:

- command execution through `editor.execute(...)`
- automatic focus restoration through `editor.focus?.()` before command execution
- item management methods (`setItems`, `addItem`, `updateItem`, `removeItem`)
- icon states: `enabled`, `disabled`, `hidden`
- Remix Icon class names (for example `ri-bold`)

## Install

```bash
pnpm add @lexion-rte/ui remixicon
```

### Subpath Exports

To avoid pulling in unused UI modules, import primitives from their dedicated subpaths:

- `@lexion-rte/ui/toolbar` (`LexionToolbar`, `createLexionToolbar`)
- `@lexion-rte/ui/drag-handle` (`DragHandle`, `blockAtCoords`, `injectLexionDragHandleStyles`)
- `@lexion-rte/ui/floating-menus` (`BubbleMenu`, `FloatingMenu`)
- `@lexion-rte/ui/suggestion-menu` (`createSuggestionMenu`, `createEmojiMenu`)
- `@lexion-rte/ui/table-of-contents` (`createTableOfContents`)
- `@lexion-rte/ui/svg-icons` (`lexionToolbarSvgIcons`, inline SVG paths without `remixicon`)

## Example 1: Minimal Toolbar

```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import {
  createLexionToolbar,
  createToolbarSeparatorItem,
  lexionToolbarIcons,
  injectLexionToolbarStyles
} from "@lexion-rte/ui";

import "remixicon/fonts/remixicon.css";

injectLexionToolbarStyles();

const editor = new LexionEditor({ extensions: [starterKitExtension] });
const toolbarHost = document.getElementById("toolbar");
if (!toolbarHost) throw new Error("Missing #toolbar");

const toolbar = createLexionToolbar({
  element: toolbarHost,
  editor,
  items: [
    { id: "bold", iconClass: lexionToolbarIcons.bold, label: "Bold", command: "toggleBold" },
    { id: "italic", iconClass: lexionToolbarIcons.italic, label: "Italic", command: "toggleItalic" },
    createToolbarSeparatorItem("sep-main"),
    { id: "undo", iconClass: lexionToolbarIcons.undo, label: "Undo", command: "undo" }
  ]
});
```

## Example 2: Full Starter-kit Preset

```ts
import { LexionEditor } from "@lexion-rte/core";
import { starterKitExtension } from "@lexion-rte/starter-kit";
import {
  createLexionToolbar,
  createStarterKitToolbarItems,
  injectLexionToolbarStyles
} from "@lexion-rte/ui";

import "remixicon/fonts/remixicon.css";

injectLexionToolbarStyles();

const editor = new LexionEditor({ extensions: [starterKitExtension] });

const toolbar = createLexionToolbar({
  element: document.getElementById("toolbar")!,
  editor,
  items: createStarterKitToolbarItems({ withLabels: true })
});

// Example state changes
toolbar.disableItem("redo");
toolbar.hideItem("link");
```

## Example 3: Group Buttons in a Dropdown

```ts
const toolbar = createLexionToolbar({
  element: document.getElementById("toolbar")!,
  editor,
  items: [
    {
      id: "inline-format",
      iconClass: lexionToolbarIcons.textFormat,
      title: "Inline format",
      items: [
        { id: "bold", iconClass: lexionToolbarIcons.bold, label: "Bold", command: "toggleBold" },
        { id: "italic", iconClass: lexionToolbarIcons.italic, label: "Italic", command: "toggleItalic" },
        { id: "underline", iconClass: lexionToolbarIcons.underline, label: "Underline", command: "toggleUnderline" }
      ]
    }
  ]
});
```

Each dropdown row renders the icon + command name.

## Example 4: Dynamic Enabled/Disabled/Hidden States

```ts
import type { LexionToolbar } from "@lexion-rte/ui";

function applyToolbarPolicy(toolbar: LexionToolbar, canEdit: boolean, canLink: boolean): void {
  toolbar.setItemStates({
    bold: canEdit ? "enabled" : "disabled",
    italic: canEdit ? "enabled" : "disabled",
    link: canLink ? "enabled" : "hidden"
  });
}
```

## Example 5: Add Visual Separators (No Dropdown)

```ts
toolbar.setItems([
  { id: "bold", iconClass: lexionToolbarIcons.bold, title: "Bold", command: "toggleBold" },
  { id: "italic", iconClass: lexionToolbarIcons.italic, title: "Italic", command: "toggleItalic" },
  { id: "sep-inline-actions", separator: true },
  { id: "undo", iconClass: lexionToolbarIcons.undo, title: "Undo", command: "undo" },
  { id: "redo", iconClass: lexionToolbarIcons.redo, title: "Redo", command: "redo" }
]);
```

## Example 6: Add/Update/Remove Items at Runtime

```ts
toolbar.addItem({
  id: "save",
  iconClass: lexionToolbarIcons.save,
  label: "Save",
  title: "Save document",
  onClick: () => {
    console.log("saved");
    return false; // stop command execution path
  }
});

toolbar.updateItem("save", {
  iconClass: lexionToolbarIcons.check,
  label: "Saved",
  state: "disabled"
});

toolbar.removeItem("save");
```

## Example 7: Integrate with `@lexion-rte/web`

```ts
import { createLexionWebEditor } from "@lexion-rte/web";
import {
  createLexionToolbar,
  createStarterKitToolbarItems,
  injectLexionToolbarStyles
} from "@lexion-rte/ui";

import "remixicon/fonts/remixicon.css";

injectLexionToolbarStyles();

const editorHost = document.getElementById("editor")!;
const toolbarHost = document.getElementById("toolbar")!;

const webEditor = createLexionWebEditor({
  element: editorHost
});

const toolbar = createLexionToolbar({
  element: toolbarHost,
  editor: webEditor,
  items: createStarterKitToolbarItems({ withLabels: false }),
  onItemExecute: (event) => {
    console.log(`toolbar: ${event.item.id}, executed: ${event.executed}`);
  }
});

// cleanup
window.addEventListener("beforeunload", () => {
  toolbar.destroy();
  webEditor.destroy();
});
```

## Example 8: Inject Styles into a Specific Document

Useful for iframes or custom document roots.

```ts
const iframeDocument = iframe.contentDocument;
if (!iframeDocument) throw new Error("Iframe document not ready");

injectLexionToolbarStyles({
  document: iframeDocument,
  id: "lexion-toolbar-ui-styles"
});
```

`injectLexionToolbarStyles()` adds the toolbar and popover styles (`lexionToolbarBaseStyles`). Each picker (colors, insert table and table/cell properties, special characters, list properties, image resize) adds its own `<style>` the first time it is used, next to the toolbar's, so apps that never use a picker do not ship its CSS. Pickers add nothing to a document where `injectLexionToolbarStyles()` did not run.

To ship the CSS yourself instead (for example under a Content Security Policy that blocks inline styles), put `lexionToolbarStyles` (every style, pickers included) in your stylesheet and do not call `injectLexionToolbarStyles()`.

## Suggestion Menu

`createSuggestionMenu(options)` is a ready-made popup for `Mention`, `SlashCommands` or any `createSuggestionPlugin` suggestion: a list under the trigger, `ArrowUp` / `ArrowDown` to move (wrapping), `Enter` or `Tab` to pick, a click to pick, `Escape` to close.

```ts
import { Mention } from "@lexion-rte/starter-kit";
import { createSuggestionMenu } from "@lexion-rte/ui";

Mention.configure({
  items: ({ query }) => users.filter((user) => user.label.toLowerCase().startsWith(query)),
  render: createSuggestionMenu({
    itemLabel: (user) => user.label,
    itemDescription: (user) => user.email,
    emptyLabel: "No matches"
  })
});
```

Options: `itemLabel` (required), `itemDescription`, `emptyLabel` (without it the menu hides when there are no items), `className`, `ariaLabel` (`"Suggestions"`), `container` (default `document.body`), `injectStyles` (default `true`). The menu is a `role="listbox"` with `aria-activedescendant`; colors come from `--lexion-menu-bg`, `--lexion-menu-text`, `--lexion-menu-border` and `--lexion-menu-active-bg`.

`createEmojiMenu(options?)` is the same menu set up for the starter-kit `Emoji` extension: each item shows the emoji and its main shortcode (`👍  :+1:`), and the list is labeled "Emoji". Options override these defaults.

## Bubble Menu and Floating Menu

`BubbleMenu` shows an element over selected text; `FloatingMenu` shows one next to an empty line. Both take any element (a `LexionToolbar`, your own buttons, a framework component's root) and position it with `position: fixed`.

```ts
import { BubbleMenu, FloatingMenu, createLexionToolbar, createStarterKitToolbarItems } from "@lexion-rte/ui";

const bubble = document.createElement("div");
createLexionToolbar({ element: bubble, editor, items: createStarterKitToolbarItems() });
editor.use(BubbleMenu.configure({ element: bubble }));

const floating = document.createElement("div");
floating.textContent = "Type / for commands";
editor.use(FloatingMenu.configure({ element: floating }));
```

| Option | `BubbleMenu` default | `FloatingMenu` default |
| --- | --- | --- |
| `element` | — (required) | — (required) |
| `shouldShow({ editor, view, state, from, to })` | focused, editable, non-empty text selection | focused, editable, cursor in an empty top-level textblock (not code) |
| `placement` | `"top"` (flips to `"bottom"` without room) | `"right"` of the cursor, or `"left"` of the line |
| `offset` | `8` px | `8` px |

- Focus moving into the menu (or a press on it) keeps it open; other blurs hide it.
- A detached element is appended to `document.body` and removed again when the extension goes away; an element you placed yourself stays where it is (only hidden).
- They have no schema, so they can be added after construction and removed with `editor.removeExtension("bubbleMenu")`. That fits framework components. In React:

```tsx
const BubbleMenuView = ({ editor, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    editor.use(BubbleMenu.configure({ element: ref.current }));
    return () => editor.removeExtension("bubbleMenu");
  }, [editor]);
  return <div ref={ref}>{children}</div>;
};
```

- Several bubble menus need distinct names: `BubbleMenu.extend({ name: "linkMenu" })`.
- Helpers: `defaultBubbleMenuShouldShow`, `defaultFloatingMenuShouldShow`, `getRangeRect(view, from, to)`.

## Drag Handle

`DragHandle` shows a handle next to the top-level block under the pointer. Dragging it moves the block (holding the platform's copy modifier copies it), through ProseMirror's own drop handling, so undo and the drop cursor work as usual.

```ts
import { DragHandle, injectLexionDragHandleStyles } from "@lexion-rte/ui";

new LexionEditor({ extensions: [StarterKit, DragHandle] });
injectLexionDragHandleStyles(); // styles for the default handle (uses the Remix Icon `ri-draggable`)
```

- Options: `element` (your own handle; default a `div.lexion-drag-handle`), `offset` (gap to the block in px, `8`), `onNodeChange({ editor, node, pos })` (the hovered block, `null` when hidden — e.g. to drive a block menu).
- The handle is positioned with `position: fixed`, hidden in read-only views and after edits until the pointer moves again. It is hidden with the `hidden` attribute: if you style your own handle element with a `display` value, add `[hidden] { display: none }` for it (the default styles do). A detached element is appended to `document.body` and removed with the view; your own element stays where it is.
- Helpers: `blockAtCoords(view, { left, top })`, `lexionDragHandleStyles`, `lexionDragHandleClassName`.

## API

### `LexionToolbarOptions`

- `element: HTMLElement` (required)
- `editor?: { execute(command, ...args): boolean; focus?(): void }`
- `items?: LexionToolbarItemInput[]`
- `className?: string`
- `ariaLabel?: string` (default `"Editor toolbar"`)
- `onItemExecute?: (event) => void`
- `autoUpdate?: boolean` (default `true`, see [Automatic State](#automatic-state))
- `activeChecks?: Record<commandName, (state, args) => boolean>` (merged over `starterKitToolbarActiveChecks`)
- `readOnly?: boolean` (default `false`, see [Read-only](#read-only))
- `pressedBadge?: boolean | string` (default `false`): show a visible "ON" badge (or your text) on pressed buttons, in addition to `aria-pressed`
- `svgIcons?: Record<iconClass, svgPath>`: draw inline SVG instead of the icon font (see [Icons](#icons))

`LexionToolbarItemInput` supports:

- command button item (`command`, `args`, `label`, `iconClass`, ...)
- dropdown group item (`items`) where each nested item has `iconClass` + `label` + command config
- separator item (`separator: true`) for visual grouping in the same toolbar row
- `active?: boolean` on toggle buttons (bold, list types, ...): renders `aria-pressed` and the `lexion-toolbar-ui__button--active` class. Leave it undefined for plain action buttons.
- `active?: boolean` on dropdown options: the options become `menuitemradio` with `aria-checked`. Options whose command has an active check get it automatically.
- `showActiveLabel?: boolean` on dropdowns: the trigger shows the checked option's label (for example "Heading 1"), and its accessible name becomes "Block format: Heading 1".
- `activeLabel?: (state) => string | null` on dropdowns with `showActiveLabel`: the label shown on the trigger when no option is checked, such as a current value that is not in the list. `null` shows the item's own label.
- `popover?: (context) => { element, label?, initialFocus?, className?, align?, onClose? }`: the button opens a popover instead of running a command (see [Popovers](#popovers))
- `enabledWhenReadOnly?: boolean`: keep the item usable while the toolbar is read-only
- `isActive?: (state, args) => boolean` on items and dropdown options: their own pressed / checked check, used instead of the check for their command
- `shortcut?: string`: a shortcut in ProseMirror notation (`"Mod-k"`) that triggers the item while focus is in the editor; shown in the tooltip and as `aria-keyshortcuts`

### `LexionToolbarItemState`

- `"enabled"`
- `"disabled"`
- `"hidden"`

### `LexionToolbar` methods

- `setEditor(editor | null)`
- `getItems()`
- `setItems(items)`
- `addItem(item, index?)`
- `updateItem(id, update)`
- `removeItem(id)`
- `clearItems()`
- `setItemState(id, state)`
- `setItemStates(record)`
- `enableItem(id)`
- `disableItem(id)`
- `hideItem(id)`
- `showItem(id, state?)`
- `setItemActive(id, active)`
- `setItemsActive(record)`
- `refresh()`: recompute the automatic state now
- `setReadOnly(readOnly)`, `isReadOnly`
- `openItemPopover(id)`, `closePopover({ returnFocus? })`, `openPopoverId`
- `destroy()`

### Automatic State

Pass a `LexionEditor` (or an adapter that exposes one as `editor`, like `LexionWebEditor`) and the toolbar keeps itself in sync after every editor change:

- An `enabled` item whose command cannot run (`editor.can()` returns `false`) renders disabled, e.g. Undo with nothing to undo. Items you set to `disabled` or `hidden` keep that state.
- Known toggle commands get `active` / `aria-pressed` (computed with `isActive` from `@lexion-rte/core`): bold, italic, code, strike, underline and link marks; paragraph, headings, blockquote, code block and lists. Add or replace checks with `activeChecks`.
- `getItems()` returns what you configured; the automatic state only changes rendering. `setItemActive()` shows until the next editor update.
- Pass `autoUpdate: false` to manage states yourself.

### Read-only

Disable the whole toolbar while the editor is read-only:

```ts
const toolbar = createLexionToolbar({ element, editor, items, readOnly: true });

webEditor.setReadOnly(false);
toolbar.setReadOnly(false);
```

Every item renders disabled (the toolbar gets `aria-disabled="true"` and the `lexion-toolbar-ui--read-only` class), and an open popover closes. Items with `enabledWhenReadOnly: true` (for example "Export") stay usable. The configured item states are unchanged, so items you disabled stay disabled afterwards.

### Popovers

An item with `popover` opens an accessible popover anchored to its button: `role="dialog"` with an accessible name, focus moved to its first field (or `initialFocus`), Tab kept inside, and the button exposing `aria-haspopup="dialog"`, `aria-expanded` and `aria-controls`. `Escape` closes it and returns focus to the button; a click outside or on the button closes it too. The factory runs on every open, so it can read the current selection:

```ts
{
  id: "link",
  iconClass: lexionToolbarIcons.link,
  title: "Link",
  popover: ({ editor, close }) => {
    const form = document.createElement("form");
    const input = document.createElement("input");
    input.type = "url";
    form.append(input);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      editor?.execute("setLink", { href: input.value });
      close({ returnFocus: false });
      editor?.focus?.();
    });
    return { element: form, label: "Edit link" };
  }
}
```

The popover stays open while the editor updates, and closes when its item is removed, disabled or the toolbar becomes read-only. Commands from buttons and popovers apply to the editor's selection even while a popover field has focus: the editor keeps its selection when it loses focus, buttons give focus back before running, and popovers run their command and then give focus back. To keep the selection visible while a popover is open, add the starter-kit `BlurredSelection` extension. `LexionPopover` / `createPopover({ anchor, content, label, ... })` is the same primitive for use outside the toolbar; `anchor` may be a function, for anchors that are re-rendered.

### Link and image popovers

```ts
import { createImageUrlToolbarItem, createLinkToolbarItem } from "@lexion-rte/ui";

createLexionToolbar({
  element,
  editor,
  items: [createLinkToolbarItem(), createImageUrlToolbarItem()]
});
```

`createLinkToolbarItem(options?)` is a "Link" button (`Mod-k`) whose popover adds, edits, opens or removes the link at the selection:

- A selection is linked (`setLink`). A cursor in a link edits the whole link and also offers "Open link" (new tab, `noopener`) and "Remove link" (`unsetLink`). A cursor outside a link asks for the text too and inserts it (`insertLink`).
- Typed addresses are normalized with `normalizeLinkHref`: `example.com` gets `defaultProtocol` (default `"https"`), `name@example.com` gets `mailto:`. Anything outside `protocols` (default: the `Link` extension's) is refused with an error announced to screen readers.
- Options: `id` (default `"link"`), `state`, `withLabel`, `shortcut` (`null` for none), `labels` (translations), `defaultProtocol`, `protocols`, `markName`.

`createImageUrlToolbarItem(options?)` asks for an image URL and a text alternative and runs `command` (default `"setImage"`; use `"insertImageFigure"` for block images) with `{ src, alt }`. Only `http:`, `https:` and relative URLs pass (`isSafeImageSrc`); the `Image` extension checks again.

`createStarterKitToolbarItems()` now includes the link popover as its `link` item. Pass `linkAttributes` to get the earlier fixed "Set Link" / "Unset Link" buttons instead.

### Find and replace

```ts
import { FindReplace, StarterKit } from "@lexion-rte/starter-kit";
import { createFindReplaceToolbarItem } from "@lexion-rte/ui";

// Editor extensions: [StarterKit, FindReplace]
createLexionToolbar({ element, editor, items: [createFindReplaceToolbarItem()] });
```

`createFindReplaceToolbarItem(options?)` is a "Find and replace" button (`Mod-f` while the editor has focus) whose popover searches as you type and shows "2 of 5" (announced to screen readers). Enter and Shift+Enter in the search field go to the next and previous match; Enter in the replace field replaces the current match; "Replace all" replaces every match. "Match case" and "Whole words" refine the search. Short selected text in one block is the initial search, and closing the popover clears the highlights. Needs the starter-kit `FindReplace` extension. Options: `id` (default `"findReplace"`), `state`, `withLabel`, `shortcut` (`null` for none), `replace` (`false` for search only; the item then stays usable while the toolbar is read-only), `labels` (translations; `count` uses `{current}` and `{total}`).

### Colors, font size and block format

```ts
import {
  TextStyle,
  Color,
  BackgroundColor,
  FontSize,
  StarterKit
} from "@lexion-rte/starter-kit";
import {
  createBlockFormatToolbarItem,
  createColorToolbarItem,
  createFontSizeToolbarItem
} from "@lexion-rte/ui";

const editor = new LexionEditor({
  extensions: [
    StarterKit,
    TextStyle.configure({ styleProperties: ["color", "background-color", "font-size"] }),
    Color,
    BackgroundColor,
    FontSize
  ]
});

createLexionToolbar({
  element,
  editor,
  items: [
    createBlockFormatToolbarItem(),
    createFontSizeToolbarItem(),
    createColorToolbarItem(),
    createColorToolbarItem({ type: "backgroundColor" })
  ]
});
```

- `createColorToolbarItem(options?)`: a popover with a palette (`colors`, default `lexionColorPalette`, in the common `hsl(0,75%,60%)` format), "Remove color" and a hex field (`customColor`, default `true`). The color at the selection is marked with `aria-pressed`; the palette is one Tab stop and arrow keys move by column and row (`columns`, default `5`). `type: "backgroundColor"` uses `setBackgroundColor` / `unsetBackgroundColor`. The button is disabled when the extension is missing.
- `createFontSizeToolbarItem(options?)`: "Default" (`unsetFontSize`) plus `sizes` (default 9, 11, 13, 17, 19, 21 px). The size at the selection is checked and shown on the trigger; a size that is not one of `sizes` is shown as written (`13.5pt`). For content written in points, pass `sizes: ptFontSizes` (8, 9, 10, 11, 12, 14, 16, 18, 24 pt), for example with `HtmlKit` from `@lexion-rte/starter-kit`.
- `createBlockFormatToolbarItem(options?)`: Paragraph and Heading 1–3 (`formats`). Shows the current format on the trigger; choosing the current heading keeps it instead of toggling it off.
- All take `id`, `state` and `labels` for translations.

### Tables

```ts
import { StarterKit, TableKit } from "@lexion-rte/starter-kit";
import {
  BubbleMenu,
  createInsertTableToolbarItem,
  createTableContextToolbarItems,
  tableMenuShouldShow
} from "@lexion-rte/ui";

const editor = new LexionEditor({
  extensions: [StarterKit, TableKit.configure({ styles: true, figure: true })]
});

// Main toolbar: the size grid.
createLexionToolbar({
  element,
  editor,
  items: [createInsertTableToolbarItem({ withHeaderRow: false })]
});

// Table toolbar, shown while the cursor is in a table.
const tableMenu = document.createElement("div");
createLexionToolbar({ element: tableMenu, editor, items: createTableContextToolbarItems() });
editor.use(BubbleMenu.configure({ element: tableMenu, shouldShow: tableMenuShouldShow }));
```

- `createInsertTableToolbarItem(options?)`: a size grid (`rows` × `cols`, default 10 × 10) in a popover. Hover or arrow keys choose the size, and click or Enter inserts it. `withHeaderRow` defaults to `true`. Disabled inside a table.
- `createTableContextToolbarItems(options?)`: Column, Row and Merge menus, table and cell properties, caption toggle and delete. `tableMenuShouldShow` keeps a `BubbleMenu` open while the cursor is in a table, even while a panel has focus.
- `createTablePropertiesToolbarItem(options?)`: border style, color and width, background color, width, height and (with `TableFigure`) alignment.
- `createCellPropertiesToolbarItem(options?)`: the same for the selected cells, plus padding and horizontal and vertical alignment.
- The panels are prefilled from the selection and apply only the fields you changed, in one undo step (figure width, height and alignment are separate steps). Values are validated with the same rules the HTML writer uses. Invalid fields get `aria-invalid` and are named in an announced error. Color fields offer `lexionTableColorPalette` swatches (`hsl(0, 0%, 60%)`, the common table color format).
- The panels need `TableKit.configure({ styles: true })`; without it they are disabled.

### Images

```ts
import { StarterKit } from "@lexion-rte/starter-kit";
import {
  BubbleMenu,
  ImageResize,
  createImageToolbarItems,
  imageMenuShouldShow
} from "@lexion-rte/ui";

const editor = new LexionEditor({
  extensions: [StarterKit.configure({ image: { figure: true } }), ImageResize]
});

const imageMenu = document.createElement("div");
createLexionToolbar({ element: imageMenu, editor, items: createImageToolbarItems() });
editor.use(BubbleMenu.configure({ element: imageMenu, shouldShow: imageMenuShouldShow }));
```

- `createImageToolbarItems(options?)`: In line / Wrap text left / Wrap text right / Break text, the caption toggle, alternative text and a size dropdown.
  - The placement buttons convert between inline images and image figures (`setImageStyle`) and show the current placement as pressed.
  - The alternative text popover writes `alt=""` (a decorative image) when left empty, never a missing `alt`.
  - Size presets (`sizes`, default 25%, 50% and 75%, plus Original) are the keyboard and screen-reader path for resizing.
  - Caption and size apply to block images only and are disabled for inline images.
- `ImageResize`: corner handles on a selected block image (the figure, its image, or a cursor in it outside the caption). Dragging previews the size, and releasing sets the width once, as a percentage of the width available to the figure (its container's content box, without padding: `width: 48.5%`). The figure stays selected; a click on a handle without dragging changes nothing. Mouse and touch only; the handles are `aria-hidden`.
  - The preview is a decoration (the `lexion-image-resize-preview` class and the `--lexion-image-resize-width` custom property), never a direct DOM change, so integrators need no `nodeView` for `image_figure`. Its rule is in `lexionImageResizeStyles` (part of `lexionToolbarStyles`): include it if you ship the toolbar CSS yourself.
  - The figure must size by its `width` for the preview and the result to show: a block box, as with the `@lexion-rte/web` styles. Content CSS that makes `figure.image` a `display: table` treats `width` as a minimum; switch resized figures (`figure.image.image_resized`) to `display: block`.
- `imageMenuShouldShow` shows a `BubbleMenu` while an image is selected.

### Special characters, list properties and editing buttons

```ts
import { BlockStyles, ListStyles, StarterKit, Subscript, Superscript } from "@lexion-rte/starter-kit";
import { SpecialCharacters } from "@lexion-rte/starter-kit/special-characters";
import {
  createEditingToolbarItems,
  createListPropertiesToolbarItem,
  createSpecialCharactersToolbarItem
} from "@lexion-rte/ui";

const editor = new LexionEditor({
  extensions: [StarterKit, SpecialCharacters, ListStyles, BlockStyles, Subscript, Superscript]
});

createLexionToolbar({
  element: toolbarElement,
  editor,
  items: [
    ...createEditingToolbarItems(),
    createListPropertiesToolbarItem(),
    createSpecialCharactersToolbarItem()
  ]
});
```

- `createSpecialCharactersToolbarItem(options?)`: a popover with a search field, a category select and a grid of characters. It reads the categories from `editor.storage.specialCharacters`, or from `categories` when given.
  - Arrow keys, Home and End move in the grid (one Tab stop); Down from the search field enters it.
  - Each character's accessible name is its title ("Degree sign"); the number of matches is announced in a `role="status"` line.
  - Choosing a character runs `insertSpecialCharacter` and closes the popover.
- `createInvisibleCharactersToolbarItem(options?)`: a button that runs `toggleInvisibleCharacters` and shows as pressed while the marks are visible. Needs the starter-kit `InvisibleCharacters` extension; disabled without it. Options: `id`, `state`, `withLabel`, `label`.
- `createListPropertiesToolbarItem(options?)`: a panel for the list around the cursor: the style (bullet styles for bullet lists, numbering styles for numbered lists), and for numbered lists the start number and reversed order. Only changed values are applied, and one undo reverts the panel. Disabled outside a list or without `ListStyles`.
- `createEditingToolbarItems(options?)`: Decrease indent, Increase indent, Block quote, Horizontal line, Strikethrough, Subscript and Superscript. Pick and order them with `items`.
  - `indent: "block"` (default) runs `indent` / `outdent` from `BlockStyles` (nest a list item, else move the block); `indent: "list"` runs `sinkListItem` / `liftListItem` and needs no `BlockStyles`.
  - The block quote and the marks show as pressed; a button whose extension is missing is disabled.
  - The ids (`indent`, `strike`, `blockquote`…) match those of `createStarterKitToolbarItems`, so use one or the other for these buttons.

### Table of contents

```ts
import { StarterKit, TableOfContents } from "@lexion-rte/starter-kit";
import { createTableOfContents } from "@lexion-rte/ui";

const editor = new LexionEditor({ extensions: [StarterKit, TableOfContents] });
const toc = createTableOfContents({ element: sidebarElement, editor });
```

- `createTableOfContents({ element, editor, labels?, onSelect?, injectStyles? })` renders the headings of the starter-kit `TableOfContents` extension as a `<nav aria-label="Table of contents">` with a list of buttons, indented by level (`--lexion-toc-depth`). It follows the document as it changes.
- The heading that holds the cursor has `aria-current="location"` and the class `lexion-toc__item--active` on its item. Choosing a heading runs `scrollToHeading` and focuses the editor, or calls `onSelect(heading, editor)` instead.
- `editor` is a `LexionEditor` or a `LexionWebEditor`. Labels: `title`, `empty` ("No headings"), `untitled` (for a heading without text). Styles: `lexionTableOfContentsStyles`, with `--lexion-toc-active-color` and `--lexion-toc-hover-background`. `toc.refresh()` renders again, `toc.destroy()` removes it.

### Icons

Built-in icons are [Remix Icon](https://remixicon.com) classes (`lexionToolbarIcons`), drawn with the Remix Icon font. To avoid loading the font (for example in an Electron app), pass the inline SVG paths from a separate entry:

```ts
import { lexionToolbarSvgIcons } from "@lexion-rte/ui/svg-icons";

createLexionToolbar({ element, editor, items, svgIcons: lexionToolbarSvgIcons });
```

Every class in `lexionToolbarIcons` has a path; other classes keep using the font, and you can add your own paths (24 x 24 view box) to the map. Dropdown carets are icons too (`lexionToolbarIcons.dropdownCaret`).

### Accessibility

- The toolbar has `role="toolbar"` and an `aria-label`.
- It is a single Tab stop. `ArrowLeft` / `ArrowRight` / `Home` / `End` move between enabled buttons.
- Dropdown triggers reference their menu with `aria-controls`. `ArrowDown`, `Enter` or `Space` open the menu on its first item, `ArrowUp` on its last. Menu items have `role="menuitem"` (or `menuitemradio` with `aria-checked` when options have a checked state) and support `ArrowUp` / `ArrowDown` / `Home` / `End`. `Escape` closes the menu and returns focus to the trigger.
- Pressed buttons expose `aria-pressed`; `pressedBadge` adds a visible "ON" for users who cannot rely on the background color.
- A read-only toolbar has `aria-disabled="true"`.
- With `autoUpdate: false`, keep `active` in sync with the selection yourself, e.g. from `editor.subscribe()`.

### Styling helpers

- `lexionToolbarStyles`
- `injectLexionToolbarStyles(options?)`
- `lexionToolbarAppearance`

### Starter-kit preset

- `createStarterKitToolbarItems(options?)`
- `createTableToolbarItems(options?)`: a "Table" dropdown (insert table, rows, columns, merge/split, headers, delete) for the starter-kit `Table` extensions; options the selection does not allow are disabled. Options: `state`, `withLabels`, `insertTable` (arguments of "Insert table").
- `createToolbarSeparatorItem(id, state?)`
- `lexionToolbarIcons`
