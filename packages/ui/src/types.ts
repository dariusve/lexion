import type { LexionEditor } from "@lexion-rte/core";

import type { lexionToolbarIcons } from "./icons.js";
import type { LexionPopoverCloseOptions, LexionPopoverCloseReason } from "./popover.js";
import type { LexionToolbar } from "./toolbar.js";

export type LexionToolbarItemState = "enabled" | "disabled" | "hidden";
export type LexionToolbarIconValue = string & {};

export type LexionToolbarIconKey = keyof typeof lexionToolbarIcons;
export type LexionToolbarIconClass = (typeof lexionToolbarIcons)[LexionToolbarIconKey];

/**
 * What the toolbar needs from an editor to update itself: a `LexionEditor` satisfies it.
 * `state` is read only while `isDestroyed` is not `true`.
 */
export interface LexionToolbarStateSource {
  readonly state: LexionEditor["state"];
  readonly isDestroyed?: boolean;
  readonly can: (command: string, ...args: readonly unknown[]) => boolean;
  readonly subscribe: (listener: () => void) => () => void;
  /** The mounted view, used to scope item shortcuts to the editor. */
  readonly view?: { readonly dom: Element } | null;
}

export type LexionToolbarEditor = Pick<LexionEditor, "execute"> & {
  readonly focus?: () => void;
  /** With `state`, `can` and `subscribe` (a `LexionEditor`), the toolbar updates itself. */
  readonly state?: LexionEditor["state"];
  readonly isDestroyed?: boolean;
  readonly can?: (command: string, ...args: readonly unknown[]) => boolean;
  readonly subscribe?: (listener: () => void) => () => void;
  /** Wrapped core editor (e.g. `LexionWebEditor.editor`), used for automatic updates. */
  readonly editor?: LexionToolbarStateSource;
};

/** A label computed from the editor state, or `null` for none. */
export type LexionToolbarLabelCheck = (state: LexionEditor["state"]) => string | null;

/** Returns whether a toolbar item running a command with `args` should show as pressed. */
export type LexionToolbarActiveCheck = (
  state: LexionEditor["state"],
  args: readonly unknown[]
) => boolean;

export interface LexionToolbarExecuteEvent {
  readonly item: LexionToolbarItem;
  readonly executed: boolean;
  readonly editor: LexionToolbarEditor | null;
  readonly groupId?: string;
}

export interface LexionToolbarActionContext {
  readonly toolbar: LexionToolbar;
  readonly item: LexionToolbarItem;
  readonly editor: LexionToolbarEditor | null;
  readonly groupId?: string;
}

export type LexionToolbarItemAction = (
  context: LexionToolbarActionContext,
  event: MouseEvent
) => boolean | void;

/** Passed to a `popover` factory; `close()` closes the popover. */
export interface LexionToolbarPopoverContext extends LexionToolbarActionContext {
  readonly close: (options?: LexionPopoverCloseOptions) => void;
}

export interface LexionToolbarPopoverContent {
  readonly element: HTMLElement;
  /** Accessible name of the popover. Default: the item's title or label. */
  readonly label?: string;
  /** Element focused on open. Default: the first focusable element. */
  readonly initialFocus?: HTMLElement;
  readonly className?: string;
  readonly align?: "start" | "end";
  /** Called once the popover has closed, whatever closed it. */
  readonly onClose?: (reason: LexionPopoverCloseReason) => void;
}

/**
 * Builds the content of a toolbar popover. Called each time the popover opens, so it can read
 * the current editor state (for example the link under the cursor).
 */
export type LexionToolbarPopoverFactory = (
  context: LexionToolbarPopoverContext
) => LexionToolbarPopoverContent;

export interface LexionToolbarItemInput {
  readonly id: string;
  readonly iconClass?: LexionToolbarIconClass | LexionToolbarIconValue;
  readonly label?: string;
  readonly title?: string;
  readonly command?: string;
  readonly args?: readonly unknown[];
  readonly state?: LexionToolbarItemState;
  readonly onClick?: LexionToolbarItemAction;
  readonly items?: readonly LexionToolbarDropdownOptionInput[];
  readonly separator?: boolean;
  /**
   * Toggle state for buttons such as bold or a list type. When set, the button gets
   * `aria-pressed` and the active class. Leave undefined for plain action buttons.
   */
  readonly active?: boolean;
  /**
   * Opens an accessible popover (`role="dialog"`) anchored to the button instead of running
   * a command. Clicking the button again, Escape or a click outside closes it.
   */
  readonly popover?: LexionToolbarPopoverFactory;
  /** Keep the item usable while the toolbar is read-only (for example "Export"). */
  readonly enabledWhenReadOnly?: boolean;
  /** Dropdowns only: show the label of the active option on the trigger (e.g. "Heading 1"). */
  readonly showActiveLabel?: boolean;
  /**
   * Dropdowns with `showActiveLabel` only: the label shown on the trigger when no option is
   * checked, for example a current value that is not in the list (`"13.5pt"`). Return `null`
   * to show the item's own label. Computed from the editor, like `isActive`.
   */
  readonly activeLabel?: LexionToolbarLabelCheck;
  /**
   * Keyboard shortcut that triggers the item while focus is in the editor, in ProseMirror
   * notation (`"Mod-k"`: Cmd on Apple platforms, Ctrl elsewhere). Shown in the tooltip and
   * exposed as `aria-keyshortcuts`. Needs an editor with a mounted view.
   */
  readonly shortcut?: string;
  /** Pressed-state check for this item, used instead of the check for its command. */
  readonly isActive?: LexionToolbarActiveCheck;
}

export interface LexionToolbarDropdownOptionInput {
  readonly id: string;
  readonly iconClass: LexionToolbarIconClass | LexionToolbarIconValue;
  readonly label: string;
  readonly title?: string;
  readonly command?: string;
  readonly args?: readonly unknown[];
  readonly state?: LexionToolbarItemState;
  readonly onClick?: LexionToolbarItemAction;
  /**
   * Checked state. When any option of a dropdown has one, options are rendered as
   * `menuitemradio` with `aria-checked`. Computed from the editor for commands with an
   * active check.
   */
  readonly active?: boolean;
  /** Checked-state check for this option, used instead of the check for its command. */
  readonly isActive?: LexionToolbarActiveCheck;
}

export interface LexionToolbarItem {
  readonly id: string;
  readonly iconClass?: LexionToolbarIconClass | LexionToolbarIconValue;
  readonly label?: string;
  readonly title?: string;
  readonly command?: string;
  readonly args?: readonly unknown[];
  readonly state: LexionToolbarItemState;
  readonly onClick?: LexionToolbarItemAction;
  readonly items?: readonly LexionToolbarDropdownOption[];
  readonly separator?: boolean;
  readonly active?: boolean;
  readonly popover?: LexionToolbarPopoverFactory;
  readonly enabledWhenReadOnly?: boolean;
  readonly showActiveLabel?: boolean;
  readonly activeLabel?: LexionToolbarLabelCheck;
  /** Rendered items only: the label `activeLabel` computed for the current state. */
  readonly currentLabel?: string;
  readonly shortcut?: string;
  readonly isActive?: LexionToolbarActiveCheck;
}

export interface LexionToolbarDropdownOption {
  readonly id: string;
  readonly iconClass: LexionToolbarIconClass | LexionToolbarIconValue;
  readonly label: string;
  readonly title?: string;
  readonly command?: string;
  readonly args?: readonly unknown[];
  readonly state: LexionToolbarItemState;
  readonly onClick?: LexionToolbarItemAction;
  readonly active?: boolean;
  readonly isActive?: LexionToolbarActiveCheck;
}

export type ToolbarItemRecord = {
  -readonly [Key in keyof LexionToolbarItem]: LexionToolbarItem[Key];
};

export interface LexionToolbarItemUpdate {
  readonly separator?: boolean;
  readonly iconClass?: LexionToolbarIconClass | LexionToolbarIconValue;
  readonly label?: string | null;
  readonly title?: string | null;
  readonly command?: string | null;
  readonly args?: readonly unknown[] | null;
  readonly state?: LexionToolbarItemState;
  readonly onClick?: LexionToolbarItemAction | null;
  readonly items?: readonly LexionToolbarDropdownOptionInput[] | null;
  /** `null` removes the toggle state (the button stops exposing `aria-pressed`). */
  readonly active?: boolean | null;
  readonly popover?: LexionToolbarPopoverFactory | null;
  readonly enabledWhenReadOnly?: boolean | null;
  readonly showActiveLabel?: boolean | null;
  readonly activeLabel?: LexionToolbarLabelCheck | null;
  readonly shortcut?: string | null;
  readonly isActive?: LexionToolbarActiveCheck | null;
}

export interface LexionToolbarOptions {
  readonly element: HTMLElement;
  readonly editor?: LexionToolbarEditor;
  readonly items?: readonly LexionToolbarItemInput[];
  readonly className?: string;
  /** Accessible name of the toolbar (default "Editor toolbar"). */
  readonly ariaLabel?: string;
  readonly onItemExecute?: (event: LexionToolbarExecuteEvent) => void;
  /**
   * Update items from the editor after every change (default `true`). Needs an editor with
   * `state`, `can` and `subscribe` (a `LexionEditor`, or an adapter exposing one as `editor`).
   * - An `enabled` item whose command cannot run (`editor.can()` is `false`) is shown disabled.
   *   Items you set to `disabled` or `hidden` stay that way.
   * - Items whose command has an active check get their `active` (pressed) state.
   */
  readonly autoUpdate?: boolean;
  /** Extra or replacement active checks, keyed by command name (merged over the starter-kit ones). */
  readonly activeChecks?: Readonly<Record<string, LexionToolbarActiveCheck>>;
  /**
   * Disable every item (except those with `enabledWhenReadOnly`), for example while the editor
   * is read-only. Change it later with `setReadOnly()`.
   */
  readonly readOnly?: boolean;
  /**
   * Show a visible badge on pressed toggle buttons, in addition to `aria-pressed`: `true` for
   * "ON", or the text to show. Default `false`.
   */
  readonly pressedBadge?: boolean | string;
  /**
   * Inline SVG paths (24 x 24 view box) keyed by icon class, drawn instead of the icon font
   * for the classes they cover. `lexionToolbarSvgIcons` from `@lexion-rte/ui/svg-icons` covers
   * every built-in icon.
   */
  readonly svgIcons?: Readonly<Record<string, string>>;
}

export interface LexionToolbarStyleInjectionOptions {
  readonly document?: Document;
  readonly id?: string;
  readonly target?: HTMLElement;
}

export interface LexionStarterKitToolbarPresetOptions {
  readonly state?: LexionToolbarItemState;
  readonly withLabels?: boolean;
  /**
   * Fixed attributes for "Set Link" / "Unset Link" buttons. Without it the preset has one
   * "Link" button that opens the link popover (`createLinkToolbarItem`, `Mod-k`).
   */
  readonly linkAttributes?: Readonly<Record<string, unknown>>;
}

export interface LexionTableToolbarPresetOptions {
  readonly state?: LexionToolbarItemState;
  readonly withLabels?: boolean;
  /** Arguments of the "Insert table" option. Default `{ rows: 3, cols: 3, withHeaderRow: true }`. */
  readonly insertTable?: Readonly<Record<string, unknown>>;
}
