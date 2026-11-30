// Deprecated: presentational status bar helpers moved to `@lexion-rte/web`. Core cannot
// re-export them from there (web depends on core), so these copies stay here for at least
// one minor version. Remove them together with the core index re-exports.
import { LEXION_BRANDING_CLASS_NAME } from "./branding.js";
import type { LexionStatusBarAlignment, LexionStatusBarItem } from "./types.js";

/** @deprecated Import `LexionStatusBarAppearance` from `@lexion-rte/web` instead. */
export interface LexionStatusBarAppearance {
  readonly className: "lexion-editor-status-bar";
  readonly groupClassName: "lexion-editor-status-bar-group";
  readonly itemClassName: "lexion-editor-status-item";
  /**
   * @deprecated Status bar styling now comes from `lexionStatusBarStyles` (CSS classes),
   * so it can be themed. Kept for consumers that still apply inline styles.
   */
  readonly style: Readonly<Record<string, string>>;
  /** @deprecated See `style`. */
  readonly groupStyles: Readonly<
    Record<LexionStatusBarAlignment, Readonly<Record<string, string>>>
  >;
}

/** @deprecated Import `lexionStatusBarAppearance` from `@lexion-rte/web` instead. */
export const lexionStatusBarAppearance: LexionStatusBarAppearance = {
  className: "lexion-editor-status-bar",
  groupClassName: "lexion-editor-status-bar-group",
  itemClassName: "lexion-editor-status-item",
  style: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    padding: "6px 12px",
    borderRight: "1px solid #cbd5e1",
    borderBottom: "1px solid #cbd5e1",
    borderLeft: "1px solid #cbd5e1",
    background: "transparent",
    color: "rgb(79,79,79)",
    fontSize: "11px",
    lineHeight: "1.3",
    whiteSpace: "nowrap"
  },
  groupStyles: {
    start: {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      minWidth: "0"
    },
    end: {
      display: "flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: "12px",
      minWidth: "0"
    }
  }
};

/**
 * @deprecated Import `lexionStatusBarStyles` from `@lexion-rte/web` instead.
 *
 * Default status bar styles. Selectors are wrapped in `:where()` (zero specificity), so any
 * user rule targeting the same classes wins without `!important`. Theme via the
 * `--lexion-status-bar-*` custom properties or by overriding the classes.
 */
export const lexionStatusBarStyles = `
:where(.lexion-editor-status-bar) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: var(--lexion-status-bar-padding, 6px 12px);
  border: 1px solid var(--lexion-status-bar-border-color, #cbd5e1);
  border-top: none;
  background: var(--lexion-status-bar-background, transparent);
  color: var(--lexion-status-bar-color, rgb(79, 79, 79));
  font-size: var(--lexion-status-bar-font-size, 11px);
  line-height: 1.3;
  white-space: nowrap;
}

:where(.lexion-editor-status-bar-group) {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

:where(.lexion-editor-status-bar-group--end) {
  justify-content: flex-end;
}

:where(.lexion-editor-status-item) {
  overflow: hidden;
  text-overflow: ellipsis;
}

:where(.${LEXION_BRANDING_CLASS_NAME}) {
  font-family: Helvetica, Arial, Tahoma, Verdana, sans-serif;
  font-size: var(--lexion-status-bar-font-size, 11px);
  font-weight: 700;
  letter-spacing: -0.2px;
  text-transform: uppercase;
}
`;

/** @deprecated Import `LexionStatusBarGroups` from `@lexion-rte/web` instead. */
export interface LexionStatusBarGroups {
  readonly start: readonly LexionStatusBarItem[];
  readonly end: readonly LexionStatusBarItem[];
}

/** @deprecated Import `splitStatusBarItems` from `@lexion-rte/web` instead. */
export const splitStatusBarItems = (
  items: readonly LexionStatusBarItem[]
): LexionStatusBarGroups => ({
  start: items.filter((item) => (item.align ?? "start") === "start"),
  end: items.filter((item) => item.align === "end")
});

/** @deprecated Import `getStatusBarGroupClassName` from `@lexion-rte/web` instead. */
export const getStatusBarGroupClassName = (align: LexionStatusBarAlignment): string =>
  `${lexionStatusBarAppearance.groupClassName} ${lexionStatusBarAppearance.groupClassName}--${align}`;

/** @deprecated Import `getStatusBarItemClassName` from `@lexion-rte/web` instead. */
export const getStatusBarItemClassName = (item: LexionStatusBarItem): string =>
  item.className
    ? `${lexionStatusBarAppearance.itemClassName} ${item.className}`
    : lexionStatusBarAppearance.itemClassName;
