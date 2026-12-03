import type { EditorState } from "prosemirror-state";

import { isWProofreaderEnabled } from "./extension.js";

export type WProofreaderToolbarItemName = "toggle" | "dialog" | "settings";

export interface WProofreaderToolbarLabels {
  readonly toggle: string;
  readonly dialog: string;
  readonly settings: string;
}

export const defaultWProofreaderToolbarLabels: WProofreaderToolbarLabels = {
  toggle: "Spell checking",
  dialog: "Proofread in dialog",
  settings: "Spell checker settings"
};

export interface WProofreaderToolbarItemsOptions {
  /** Which buttons, in order. Default: all three. */
  readonly items?: readonly WProofreaderToolbarItemName[];
  readonly labels?: Partial<WProofreaderToolbarLabels>;
  /** Show the label next to the icon. Default `false` (icon and tooltip only). */
  readonly withLabels?: boolean;
}

/** A `@lexion-rte/ui` toolbar item (`LexionToolbarItemInput`), without depending on it. */
export interface WProofreaderToolbarItem {
  readonly id: string;
  readonly iconClass: string;
  readonly title: string;
  readonly label?: string;
  readonly command: string;
  readonly isActive?: (state: EditorState) => boolean;
}

const icons: Readonly<Record<WProofreaderToolbarItemName, string>> = {
  toggle: "ri-check-double-line",
  dialog: "ri-file-search-line",
  settings: "ri-settings-3-line"
};

const commands: Readonly<Record<WProofreaderToolbarItemName, string>> = {
  toggle: "toggleWProofreader",
  dialog: "openWProofreaderDialog",
  settings: "openWProofreaderSettings"
};

/**
 * Toolbar buttons for `createLexionToolbar` (`@lexion-rte/ui`): spell checking on and off
 * (pressed while on), "Proofread in dialog" and settings. The last two are disabled until
 * WProofreader is ready, and while checking is off or the editor is read-only.
 */
export const createWProofreaderToolbarItems = (
  options: WProofreaderToolbarItemsOptions = {}
): readonly WProofreaderToolbarItem[] => {
  const labels = { ...defaultWProofreaderToolbarLabels, ...(options.labels ?? {}) };
  const names = options.items ?? (["toggle", "dialog", "settings"] as const);
  return names.map((name) => ({
    id: `wproofreader-${name}`,
    iconClass: icons[name],
    title: labels[name],
    ...(options.withLabels ? { label: labels[name] } : {}),
    command: commands[name],
    ...(name === "toggle" ? { isActive: isWProofreaderEnabled } : {})
  }));
};
