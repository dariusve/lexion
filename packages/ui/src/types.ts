import type { LexionEditor } from "@lexion-rte/core";

import type { lexionToolbarIcons } from "./icons.js";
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
}

export interface LexionToolbarStyleInjectionOptions {
  readonly document?: Document;
  readonly id?: string;
  readonly target?: HTMLElement;
}

export interface LexionStarterKitToolbarPresetOptions {
  readonly state?: LexionToolbarItemState;
  readonly withLabels?: boolean;
  readonly linkAttributes?: Readonly<Record<string, unknown>>;
}

export interface LexionTableToolbarPresetOptions {
  readonly state?: LexionToolbarItemState;
  readonly withLabels?: boolean;
  /** Arguments of the "Insert table" option. Default `{ rows: 3, cols: 3, withHeaderRow: true }`. */
  readonly insertTable?: Readonly<Record<string, unknown>>;
}
