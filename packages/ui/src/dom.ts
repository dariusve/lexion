import { STATE_CLASS_NAMES, lexionToolbarAppearance } from "./appearance.js";
import { lexionToolbarIcons } from "./icons.js";
import { formatShortcut, toAriaKeyShortcut } from "./shortcuts.js";
import type {
  LexionToolbarDropdownOption,
  LexionToolbarItemState,
  ToolbarItemRecord
} from "./types.js";

/** Toolbar-wide rendering settings. */
export interface ToolbarRenderOptions {
  /** Prefix for element ids (dropdown menus), unique per toolbar. */
  readonly idPrefix: string;
  /** Badge text on pressed buttons, or `null` for none. */
  readonly pressedBadge: string | null;
  readonly svgIcons: Readonly<Record<string, string>> | undefined;
  /** Whether the item's popover is open. */
  readonly isPopoverOpen: (itemId: string) => boolean;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** An icon font `<i>`, or inline SVG when `svgIcons` has a path for the class. */
export const createIconElement = (
  documentNode: Document,
  iconClass: string,
  svgIcons: Readonly<Record<string, string>> | undefined
): Element => {
  const path = svgIcons?.[iconClass];
  if (path !== undefined) {
    const svg = documentNode.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", `${lexionToolbarAppearance.iconClassName} ${iconClass}`);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "1em");
    svg.setAttribute("height", "1em");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const pathElement = documentNode.createElementNS(SVG_NS, "path");
    pathElement.setAttribute("d", path);
    svg.appendChild(pathElement);
    return svg;
  }
  const icon = documentNode.createElement("i");
  icon.className = `${lexionToolbarAppearance.iconClassName} ${iconClass}`;
  icon.setAttribute("aria-hidden", "true");
  return icon;
};

export const clearElement = (element: HTMLElement): void => {
  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
};

const applyDisabledHidden = (button: HTMLButtonElement, state: LexionToolbarItemState): void => {
  button.setAttribute(lexionToolbarAppearance.stateAttribute, state);
  button.disabled = state !== "enabled";
  button.hidden = state === "hidden";
};

export const applyButtonState = (
  button: HTMLButtonElement,
  state: LexionToolbarItemState
): void => {
  button.classList.remove(
    lexionToolbarAppearance.buttonEnabledClassName,
    lexionToolbarAppearance.buttonDisabledClassName,
    lexionToolbarAppearance.buttonHiddenClassName
  );
  button.classList.add(STATE_CLASS_NAMES[state]);
  applyDisabledHidden(button, state);
};

export const createButtonElement = (
  documentNode: Document,
  item: ToolbarItemRecord,
  render: ToolbarRenderOptions
): HTMLButtonElement => {
  if (item.iconClass === undefined) {
    throw new Error(`Toolbar button item "${item.id}" is missing iconClass.`);
  }
  const button = documentNode.createElement("button");
  button.type = "button";
  button.className = lexionToolbarAppearance.buttonClassName;
  button.setAttribute(lexionToolbarAppearance.itemIdAttribute, item.id);
  const tooltipText = item.title ?? item.label ?? item.id;
  button.setAttribute("aria-label", tooltipText);
  button.setAttribute(
    lexionToolbarAppearance.tooltipAttribute,
    item.shortcut !== undefined ? `${tooltipText} (${formatShortcut(item.shortcut)})` : tooltipText
  );
  if (item.shortcut !== undefined) {
    button.setAttribute("aria-keyshortcuts", toAriaKeyShortcut(item.shortcut));
  }

  button.appendChild(createIconElement(documentNode, item.iconClass, render.svgIcons));

  if (item.label !== undefined) {
    const label = documentNode.createElement("span");
    label.className = lexionToolbarAppearance.labelClassName;
    label.textContent = item.label;
    button.appendChild(label);
  }

  // Toggle buttons expose their state; dropdown and popover triggers use aria-expanded instead.
  if (item.active !== undefined && item.items === undefined && item.popover === undefined) {
    button.setAttribute("aria-pressed", item.active ? "true" : "false");
    button.classList.toggle(lexionToolbarAppearance.buttonActiveClassName, item.active);
    if (item.active && render.pressedBadge !== null) {
      const badge = documentNode.createElement("span");
      badge.className = lexionToolbarAppearance.badgeClassName;
      badge.setAttribute("aria-hidden", "true");
      badge.textContent = render.pressedBadge;
      button.appendChild(badge);
    }
  }

  if (item.popover !== undefined && item.items === undefined) {
    const open = render.isPopoverOpen(item.id);
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", open ? "true" : "false");
    button.classList.toggle(lexionToolbarAppearance.buttonActiveClassName, open);
  }

  applyButtonState(button, item.state);
  return button;
};

export const createSeparatorElement = (
  documentNode: Document,
  item: ToolbarItemRecord
): HTMLDivElement => {
  const separator = documentNode.createElement("div");
  separator.className = lexionToolbarAppearance.separatorClassName;
  separator.setAttribute(lexionToolbarAppearance.itemIdAttribute, item.id);
  separator.setAttribute(lexionToolbarAppearance.stateAttribute, item.state);
  separator.setAttribute("role", "separator");
  separator.setAttribute("aria-orientation", "vertical");
  if (item.state === "hidden") {
    separator.hidden = true;
  }
  return separator;
};

export const applyDropdownOptionState = (
  button: HTMLButtonElement,
  state: LexionToolbarItemState
): void => {
  applyDisabledHidden(button, state);
};

export const createDropdownOptionButton = (
  documentNode: Document,
  parentId: string,
  option: LexionToolbarDropdownOption,
  render: ToolbarRenderOptions,
  checkable = false
): HTMLButtonElement => {
  const button = documentNode.createElement("button");
  button.type = "button";
  button.className = lexionToolbarAppearance.dropdownItemClassName;
  if (checkable) {
    // Options with a checked state (block format, font size) are a single-choice group.
    button.setAttribute("role", "menuitemradio");
    button.setAttribute("aria-checked", option.active === true ? "true" : "false");
    button.classList.toggle(
      lexionToolbarAppearance.dropdownItemCheckedClassName,
      option.active === true
    );
  } else {
    button.setAttribute("role", "menuitem");
  }
  button.tabIndex = -1;
  button.setAttribute(lexionToolbarAppearance.dropdownParentIdAttribute, parentId);
  button.setAttribute(lexionToolbarAppearance.dropdownOptionIdAttribute, option.id);
  const tooltipText = option.title ?? option.label ?? option.id;
  button.setAttribute("aria-label", tooltipText);
  button.setAttribute(lexionToolbarAppearance.tooltipAttribute, tooltipText);

  button.appendChild(createIconElement(documentNode, option.iconClass, render.svgIcons));

  const label = documentNode.createElement("span");
  label.className = lexionToolbarAppearance.labelClassName;
  label.textContent = option.label;
  button.appendChild(label);

  applyDropdownOptionState(button, option.state);
  return button;
};

export const createDropdownElement = (
  documentNode: Document,
  item: ToolbarItemRecord,
  render: ToolbarRenderOptions
): HTMLDivElement => {
  const wrapper = documentNode.createElement("div");
  wrapper.className = lexionToolbarAppearance.dropdownClassName;
  wrapper.setAttribute(lexionToolbarAppearance.itemIdAttribute, item.id);
  wrapper.setAttribute(lexionToolbarAppearance.stateAttribute, item.state);

  const options = item.items ?? [];
  const activeOption = options.find((option) => option.active === true);
  // The checked option's label, else the label computed by `activeLabel` (a current value
  // that is not one of the options).
  const shownLabel = activeOption?.label ?? item.currentLabel;
  const shownItem: ToolbarItemRecord =
    item.showActiveLabel === true && shownLabel !== undefined
      ? { ...item, label: shownLabel }
      : item;
  const trigger = createButtonElement(documentNode, shownItem, render);
  const menuId = `${render.idPrefix}-menu-${item.id.replace(/[^\w-]/g, "_")}`;
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", menuId);
  if (shownItem !== item) {
    // The visible label shows the current value; keep the item name in the accessible name.
    const name = item.title ?? item.label ?? item.id;
    trigger.setAttribute("aria-label", `${name}: ${shownLabel ?? ""}`);
  }
  const caret = createIconElement(documentNode, lexionToolbarIcons.dropdownCaret, render.svgIcons);
  caret.setAttribute(
    "class",
    `${caret.getAttribute("class") ?? ""} ${lexionToolbarAppearance.dropdownCaretClassName}`
  );
  trigger.appendChild(caret);
  wrapper.appendChild(trigger);

  const menu = documentNode.createElement("div");
  menu.id = menuId;
  menu.className = lexionToolbarAppearance.dropdownMenuClassName;
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", item.title ?? item.label ?? item.id);
  const checkable = options.some((option) => option.active !== undefined);
  for (const option of options) {
    menu.appendChild(createDropdownOptionButton(documentNode, item.id, option, render, checkable));
  }
  wrapper.appendChild(menu);

  if (item.state === "hidden") {
    wrapper.hidden = true;
  }

  return wrapper;
};

/**
 * Updates an existing toolbar item's DOM in place for automatic state changes (enabled/disabled,
 * active/pressed, active label, and dropdown option states) without recreating DOM nodes.
 */
export const patchItemElement = (
  documentNode: Document,
  element: HTMLElement,
  item: ToolbarItemRecord,
  render: ToolbarRenderOptions
): void => {
  const a = lexionToolbarAppearance;
  if (item.separator === true) {
    element.setAttribute(a.stateAttribute, item.state);
    element.hidden = item.state === "hidden";
    return;
  }
  if (item.items !== undefined) {
    element.setAttribute(a.stateAttribute, item.state);
    element.hidden = item.state === "hidden";
    const trigger = element.firstElementChild as HTMLButtonElement | null;
    if (trigger) {
      applyButtonState(trigger, item.state);
      if (item.showActiveLabel === true) {
        const shownLabel =
          item.items.find((option) => option.active === true)?.label ?? item.currentLabel;
        const nextLabel = shownLabel ?? item.label;
        const labelEl = trigger.querySelector(`.${a.labelClassName}`);
        if (nextLabel !== undefined) {
          if (labelEl) {
            labelEl.textContent = nextLabel;
          } else {
            const span = documentNode.createElement("span");
            span.className = a.labelClassName;
            span.textContent = nextLabel;
            trigger.insertBefore(span, trigger.querySelector(`.${a.dropdownCaretClassName}`));
          }
        } else {
          labelEl?.remove();
        }
        const baseName = item.title ?? item.label ?? item.id;
        trigger.setAttribute(
          "aria-label",
          shownLabel !== undefined ? `${baseName}: ${shownLabel}` : baseName
        );
      }
    }
    const menu = element.lastElementChild;
    if (menu) {
      const checkable = item.items.some((option) => option.active !== undefined);
      item.items.forEach((option, i) => {
        const optBtn = menu.children[i] as HTMLButtonElement | undefined;
        if (!optBtn) return;
        applyDisabledHidden(optBtn, option.state);
        if (checkable) {
          const checked = option.active === true;
          optBtn.setAttribute("role", "menuitemradio");
          optBtn.setAttribute("aria-checked", checked ? "true" : "false");
          optBtn.classList.toggle(a.dropdownItemCheckedClassName, checked);
        }
      });
    }
    return;
  }
  const button = element as HTMLButtonElement;
  applyButtonState(button, item.state);
  if (item.active !== undefined && item.popover === undefined) {
    button.setAttribute("aria-pressed", item.active ? "true" : "false");
    button.classList.toggle(a.buttonActiveClassName, item.active);
    if (render.pressedBadge !== null) {
      const existingBadge = button.querySelector(`.${a.badgeClassName}`);
      if (item.active && !existingBadge) {
        const badge = documentNode.createElement("span");
        badge.className = a.badgeClassName;
        badge.setAttribute("aria-hidden", "true");
        badge.textContent = render.pressedBadge;
        button.appendChild(badge);
      } else if (!item.active && existingBadge) {
        existingBadge.remove();
      }
    }
  }
};
