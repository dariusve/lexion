import { lexionToolbarAppearance } from "./appearance.js";
import { resolveToolbarStateSource, starterKitToolbarActiveChecks } from "./auto-state.js";
import {
  clearElement,
  createButtonElement,
  createDropdownElement,
  createSeparatorElement,
  patchItemElement,
  type ToolbarRenderOptions
} from "./dom.js";
import {
  assertUniqueIds,
  assertUniqueNestedIds,
  cloneItem,
  createDropdownOptionFromInput,
  createItemFromInput,
  hasOwn,
  normalizeState,
  sanitizeIconClass
} from "./items.js";
import { LexionPopover } from "./popover.js";
import { matchesShortcut } from "./shortcuts.js";
import type {
  LexionToolbarActionContext,
  LexionToolbarActiveCheck,
  LexionToolbarEditor,
  LexionToolbarExecuteEvent,
  LexionToolbarItem,
  LexionToolbarItemInput,
  LexionToolbarItemState,
  LexionToolbarItemUpdate,
  LexionToolbarOptions,
  LexionToolbarPopoverContent,
  LexionToolbarStateSource,
  ToolbarItemRecord
} from "./types.js";

/** Key of a dropdown option in the automatic state maps. */
const optionKey = (parentId: string, optionId: string): string => `${parentId}\u0000${optionId}`;

let toolbarCount = 0;

interface OpenPopover {
  readonly itemId: string;
  readonly popover: LexionPopover;
  readonly content: LexionToolbarPopoverContent;
}

export class LexionToolbar {
  private readonly hostElement: HTMLElement;
  private readonly toolbarElement: HTMLDivElement;
  private editorInstance: LexionToolbarEditor | null;
  private items: ToolbarItemRecord[];
  private onItemExecute: ((event: LexionToolbarExecuteEvent) => void) | undefined;
  private openDropdownId: string | null;
  private destroyed: boolean;
  private readonly autoUpdate: boolean;
  private readonly activeChecks: Readonly<Record<string, LexionToolbarActiveCheck>>;
  private stateSource: LexionToolbarStateSource | null = null;
  private unsubscribeEditor: (() => void) | null = null;
  /** Ids (or option keys) of `enabled` items whose command cannot run right now. */
  private autoDisabled: ReadonlySet<string> = new Set();
  /** Pressed state computed from the editor, by item id. */
  private autoActive: ReadonlyMap<string, boolean> = new Map();
  private autoLabels: ReadonlyMap<string, string> = new Map();
  /** Ids set with `setItemActive()` since the last editor update; they keep the manual value. */
  private readonly manualActive = new Set<string>();
  private readOnly: boolean;
  private readonly renderOptions: ToolbarRenderOptions;
  private openPopover: OpenPopover | null = null;
  private readonly renderedElements = new Map<string, HTMLElement>();

  public constructor(options: LexionToolbarOptions) {
    this.hostElement = options.element;
    this.editorInstance = options.editor ?? null;
    this.items = [];
    this.onItemExecute = options.onItemExecute;
    this.openDropdownId = null;
    this.destroyed = false;
    this.autoUpdate = options.autoUpdate ?? true;
    this.activeChecks = { ...starterKitToolbarActiveChecks, ...(options.activeChecks ?? {}) };
    this.readOnly = options.readOnly ?? false;
    toolbarCount += 1;
    const pressedBadge = options.pressedBadge ?? false;
    this.renderOptions = {
      idPrefix: `lexion-toolbar-${toolbarCount}`,
      pressedBadge: pressedBadge === true ? "ON" : pressedBadge === false ? null : pressedBadge,
      svgIcons: options.svgIcons,
      isPopoverOpen: (itemId) => this.openPopover?.itemId === itemId
    };

    this.toolbarElement = this.hostElement.ownerDocument.createElement("div");
    this.toolbarElement.className = options.className
      ? `${lexionToolbarAppearance.className} ${options.className}`
      : lexionToolbarAppearance.className;
    this.toolbarElement.setAttribute("role", "toolbar");
    this.toolbarElement.setAttribute("aria-orientation", "horizontal");
    this.toolbarElement.setAttribute("aria-label", options.ariaLabel ?? "Editor toolbar");
    this.applyReadOnlyAttributes();
    this.toolbarElement.addEventListener("keydown", this.handleToolbarKeydown);
    this.toolbarElement.addEventListener("pointerdown", this.handlePointerDown, true);
    this.toolbarElement.addEventListener("mousedown", this.handleMouseDown, true);
    this.toolbarElement.addEventListener("click", this.handleClick);
    this.hostElement.ownerDocument.addEventListener("click", this.handleDocumentClick);
    this.hostElement.ownerDocument.addEventListener("keydown", this.handleDocumentKeydown);
    this.hostElement.appendChild(this.toolbarElement);

    this.connectEditor();
    this.setItems(options.items ?? []);
  }

  public get element(): HTMLDivElement {
    return this.toolbarElement;
  }

  /** Whether every item is disabled (see the `readOnly` option). */
  public get isReadOnly(): boolean {
    return this.readOnly;
  }

  /**
   * Disables every item (except those with `enabledWhenReadOnly`) and closes open menus, or
   * restores them. Call it when the editor becomes read-only or editable again.
   */
  public setReadOnly(readOnly: boolean): void {
    this.assertNotDestroyed();
    if (this.readOnly === readOnly) {
      return;
    }
    this.readOnly = readOnly;
    this.applyReadOnlyAttributes();
    this.renderItems();
  }

  /** The id of the item whose popover is open, or `null`. */
  public get openPopoverId(): string | null {
    return this.openPopover?.itemId ?? null;
  }

  /** Opens the popover of an item with a `popover` factory (closing any other one). */
  public openItemPopover(id: string): void {
    this.assertNotDestroyed();
    const item = this.findItemById(id);
    if (!item || item.popover === undefined) {
      throw new Error(`Toolbar item has no popover: ${id}`);
    }
    if (item.state !== "enabled") {
      return;
    }
    this.showPopover(item);
  }

  /** Closes the open popover, if any. */
  public closePopover(options: { readonly returnFocus?: boolean } = {}): void {
    this.assertNotDestroyed();
    this.openPopover?.popover.close(options);
  }

  public setEditor(editor: LexionToolbarEditor | null): void {
    this.assertNotDestroyed();
    this.editorInstance = editor;
    this.connectEditor();
    this.renderItems();
  }

  /**
   * Recomputes enabled and pressed states from the editor. Runs automatically after every
   * editor update when `autoUpdate` is on; call it after changing state the toolbar cannot see.
   */
  public refresh(): void {
    this.assertNotDestroyed();
    if (this.computeAutoState()) {
      this.patchRenderedItems();
    }
  }

  /**
   * The configured items. `state` and `active` are what you set; automatic updates (see
   * `autoUpdate`) only change how items are rendered.
   */
  public getItems(): readonly LexionToolbarItem[] {
    this.assertNotDestroyed();
    return this.items.map((item) => cloneItem(item));
  }

  public setItems(items: readonly LexionToolbarItemInput[]): void {
    this.assertNotDestroyed();
    const nextItems = items.map((item) => createItemFromInput(item));
    assertUniqueIds(nextItems);
    this.items = nextItems;
    this.renderItems();
  }

  public addItem(item: LexionToolbarItemInput, index = this.items.length): void {
    this.assertNotDestroyed();
    const nextItem = createItemFromInput(item);
    if (this.items.some((existingItem) => existingItem.id === nextItem.id)) {
      throw new Error(`Toolbar item already exists: ${nextItem.id}`);
    }

    const safeIndex = Math.max(0, Math.min(index, this.items.length));
    this.items = [...this.items.slice(0, safeIndex), nextItem, ...this.items.slice(safeIndex)];
    this.renderItems();
  }

  public updateItem(id: string, update: LexionToolbarItemUpdate): void {
    this.assertNotDestroyed();
    const itemIndex = this.findItemIndex(id);
    const current = this.items[itemIndex];
    if (!current) {
      throw new Error(`Toolbar item not found: ${id}`);
    }

    const nextItem: ToolbarItemRecord = {
      ...current
    };

    if (hasOwn(update, "separator")) {
      if (update.separator === true) {
        nextItem.separator = true;
        delete nextItem.iconClass;
        delete nextItem.command;
        delete nextItem.args;
        delete nextItem.onClick;
        delete nextItem.items;
      } else if (update.separator === false) {
        delete nextItem.separator;
      }
    }

    if (hasOwn(update, "iconClass")) {
      if (update.iconClass === undefined) {
        throw new Error("Toolbar item iconClass cannot be undefined.");
      }
      nextItem.iconClass = sanitizeIconClass(update.iconClass);
    }

    if (hasOwn(update, "args")) {
      if (update.args === null) {
        delete nextItem.args;
      } else if (update.args !== undefined) {
        nextItem.args = [...update.args];
      }
    }

    if (hasOwn(update, "items")) {
      if (update.items === null) {
        delete nextItem.items;
      } else if (update.items !== undefined) {
        if (nextItem.separator === true) {
          throw new Error("Separator items cannot contain dropdown items.");
        }
        assertUniqueNestedIds(nextItem.id, update.items);
        nextItem.items = update.items.map((option) => createDropdownOptionFromInput(option));
      }
    }

    if (hasOwn(update, "state")) {
      nextItem.state = normalizeState(update.state);
    }

    for (const key of [
      "label",
      "title",
      "command",
      "onClick",
      "active",
      "popover",
      "enabledWhenReadOnly",
      "showActiveLabel",
      "activeLabel",
      "shortcut",
      "isActive"
    ] as const) {
      if (!hasOwn(update, key)) {
        continue;
      }
      const value = update[key];
      if (value === null) {
        delete nextItem[key];
      } else if (value !== undefined) {
        (nextItem as Record<typeof key, unknown>)[key] = value;
      }
    }

    if (nextItem.separator !== true && nextItem.iconClass === undefined) {
      throw new Error(`Toolbar item "${id}" requires an iconClass when not a separator.`);
    }

    this.items = [...this.items.slice(0, itemIndex), nextItem, ...this.items.slice(itemIndex + 1)];
    this.renderItems();
  }

  public removeItem(id: string): void {
    this.assertNotDestroyed();
    const itemIndex = this.findItemIndex(id);
    if (itemIndex < 0) {
      throw new Error(`Toolbar item not found: ${id}`);
    }

    this.items = [...this.items.slice(0, itemIndex), ...this.items.slice(itemIndex + 1)];
    this.renderItems();
  }

  public clearItems(): void {
    this.assertNotDestroyed();
    this.items = [];
    this.renderItems();
  }

  public setItemState(id: string, state: LexionToolbarItemState): void {
    this.assertNotDestroyed();
    this.updateItem(id, { state });
  }

  public setItemStates(states: Readonly<Record<string, LexionToolbarItemState>>): void {
    this.assertNotDestroyed();
    const entries = Object.entries(states);
    if (entries.length === 0) {
      return;
    }

    const nextItems = this.items.map((item) => ({ ...item }));
    for (const [id, state] of entries) {
      const index = nextItems.findIndex((item) => item.id === id);
      if (index < 0) {
        throw new Error(`Toolbar item not found: ${id}`);
      }
      const current = nextItems[index];
      if (!current) {
        throw new Error(`Toolbar item not found: ${id}`);
      }
      nextItems[index] = {
        ...current,
        state: normalizeState(state)
      };
    }

    this.items = nextItems;
    this.renderItems();
  }

  /** Sets the toggle state (`aria-pressed`) of a button, e.g. from the editor selection. */
  public setItemActive(id: string, active: boolean): void {
    this.assertNotDestroyed();
    this.manualActive.add(id);
    this.updateItem(id, { active });
  }

  /** Sets several toggle states with a single re-render. */
  public setItemsActive(states: Readonly<Record<string, boolean>>): void {
    this.assertNotDestroyed();
    const entries = Object.entries(states);
    if (entries.length === 0) {
      return;
    }
    entries.forEach(([id]) => this.manualActive.add(id));
    const nextItems = this.items.map((item) => ({ ...item }));
    for (const [id, active] of entries) {
      const item = nextItems.find((entry) => entry.id === id);
      if (!item) {
        throw new Error(`Toolbar item not found: ${id}`);
      }
      item.active = active;
    }
    this.items = nextItems;
    this.renderItems();
  }

  public enableItem(id: string): void {
    this.setItemState(id, "enabled");
  }

  public disableItem(id: string): void {
    this.setItemState(id, "disabled");
  }

  public hideItem(id: string): void {
    this.setItemState(id, "hidden");
  }

  public showItem(id: string, state: Exclude<LexionToolbarItemState, "hidden"> = "enabled"): void {
    this.setItemState(id, state);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.toolbarElement.removeEventListener("pointerdown", this.handlePointerDown, true);
    this.toolbarElement.removeEventListener("mousedown", this.handleMouseDown, true);
    this.toolbarElement.removeEventListener("click", this.handleClick);
    this.toolbarElement.removeEventListener("keydown", this.handleToolbarKeydown);
    this.hostElement.ownerDocument.removeEventListener("click", this.handleDocumentClick);
    this.hostElement.ownerDocument.removeEventListener("keydown", this.handleDocumentKeydown);
    this.closeDropdownMenus();
    this.destroyPopover();
    this.disconnectEditor();
    this.toolbarElement.remove();
    this.renderedElements.clear();
    this.items = [];
    this.editorInstance = null;
    this.openDropdownId = null;
    this.onItemExecute = undefined;
    this.destroyed = true;
  }

  private findItemIndex(id: string): number {
    return this.items.findIndex((item) => item.id === id);
  }

  private connectEditor(): void {
    this.disconnectEditor();
    const source = this.autoUpdate ? resolveToolbarStateSource(this.editorInstance) : null;
    this.stateSource = source;
    if (source) {
      this.unsubscribeEditor = source.subscribe(() => {
        if (this.destroyed) {
          return;
        }
        this.manualActive.clear();
        if (this.computeAutoState()) {
          this.patchRenderedItems();
        }
      });
    }
  }

  private disconnectEditor(): void {
    this.unsubscribeEditor?.();
    this.unsubscribeEditor = null;
    this.stateSource = null;
    this.autoDisabled = new Set();
    this.autoActive = new Map();
    this.autoLabels = new Map();
    this.manualActive.clear();
  }

  /** Recomputes the automatic state; returns `true` when it changed. */
  private computeAutoState(): boolean {
    const source = this.stateSource;
    const disabled = new Set<string>();
    const active = new Map<string, boolean>();
    const labels = new Map<string, string>();

    if (source && source.isDestroyed !== true) {
      const state = source.state;
      const cannotRun = (command: string | undefined, args: readonly unknown[] | undefined) =>
        command !== undefined && !source.can(command, ...(args ?? []));

      for (const item of this.items) {
        if (item.separator === true) {
          continue;
        }
        if (item.state === "enabled" && cannotRun(item.command, item.args)) {
          disabled.add(item.id);
        }
        const check =
          item.isActive ??
          (item.command !== undefined ? this.activeChecks[item.command] : undefined);
        if (check && item.items === undefined && !this.manualActive.has(item.id)) {
          active.set(item.id, check(state, item.args ?? []));
        }
        const label = item.activeLabel?.(state);
        if (typeof label === "string") {
          labels.set(item.id, label);
        }
        for (const option of item.items ?? []) {
          const key = optionKey(item.id, option.id);
          if (option.state === "enabled" && cannotRun(option.command, option.args)) {
            disabled.add(key);
          }
          const optionCheck =
            option.isActive ??
            (option.command !== undefined ? this.activeChecks[option.command] : undefined);
          if (optionCheck) {
            active.set(key, optionCheck(state, option.args ?? []));
          }
        }
      }
    }

    const changed =
      disabled.size !== this.autoDisabled.size ||
      [...disabled].some((key) => !this.autoDisabled.has(key)) ||
      active.size !== this.autoActive.size ||
      [...active].some(([id, value]) => this.autoActive.get(id) !== value) ||
      labels.size !== this.autoLabels.size ||
      [...labels].some(([id, value]) => this.autoLabels.get(id) !== value);
    this.autoDisabled = disabled;
    this.autoActive = active;
    this.autoLabels = labels;
    return changed;
  }

  /** The item as rendered: configured values with the automatic state applied. */
  private toRenderedItem(item: ToolbarItemRecord): ToolbarItemRecord {
    const readOnlyDisabled =
      this.readOnly && item.enabledWhenReadOnly !== true && item.state === "enabled";
    if (
      this.autoDisabled.size === 0 &&
      this.autoActive.size === 0 &&
      this.autoLabels.size === 0 &&
      !readOnlyDisabled
    ) {
      return item;
    }
    const rendered: ToolbarItemRecord = { ...item };
    if (this.autoDisabled.has(item.id) || readOnlyDisabled) {
      rendered.state = "disabled";
    }
    const active = this.autoActive.get(item.id);
    if (active !== undefined) {
      rendered.active = active;
    }
    const currentLabel = this.autoLabels.get(item.id);
    if (currentLabel !== undefined) {
      rendered.currentLabel = currentLabel;
    }
    if (item.items !== undefined) {
      rendered.items = item.items.map((option) => {
        const key = optionKey(item.id, option.id);
        const optionActive = this.autoActive.get(key);
        const optionDisabled = this.autoDisabled.has(key);
        if (optionActive === undefined && !optionDisabled) {
          return option;
        }
        return {
          ...option,
          ...(optionDisabled ? { state: "disabled" as const } : {}),
          ...(optionActive !== undefined ? { active: optionActive } : {})
        };
      });
    }
    return rendered;
  }

  private applyReadOnlyAttributes(): void {
    this.toolbarElement.classList.toggle(lexionToolbarAppearance.readOnlyClassName, this.readOnly);
    if (this.readOnly) {
      this.toolbarElement.setAttribute("aria-disabled", "true");
    } else {
      this.toolbarElement.removeAttribute("aria-disabled");
    }
  }

  private showPopover(item: ToolbarItemRecord): void {
    const factory = item.popover;
    if (factory === undefined) {
      return;
    }
    this.closeDropdownMenus();
    this.destroyPopover();
    const itemId = item.id;
    let popover: LexionPopover | null = null;
    const content = factory({
      toolbar: this,
      item: cloneItem(item),
      editor: this.editorInstance,
      close: (options) => popover?.close(options)
    });
    popover = new LexionPopover({
      anchor: () => this.getItemButton(itemId),
      content: content.element,
      label: content.label ?? item.title ?? item.label ?? item.id,
      container: this.toolbarElement.ownerDocument.body,
      ...(content.initialFocus !== undefined ? { initialFocus: content.initialFocus } : {}),
      ...(content.className !== undefined ? { className: content.className } : {}),
      ...(content.align !== undefined ? { align: content.align } : {}),
      onClose: (reason) => {
        if (this.openPopover?.popover === popover) {
          this.openPopover = null;
          // Update the button in place: re-rendering here (during a pointerdown elsewhere in
          // the toolbar) would replace the button the user is clicking.
          this.getItemButton(itemId)?.classList.remove(
            lexionToolbarAppearance.buttonActiveClassName
          );
        }
        content.onClose?.(reason);
      }
    });
    this.openPopover = { itemId, popover, content };
    this.getItemButton(itemId)?.classList.add(lexionToolbarAppearance.buttonActiveClassName);
    popover.open();
  }

  /** Closes the open popover without moving focus. */
  private destroyPopover(): void {
    const open = this.openPopover;
    if (open) {
      open.popover.close({ returnFocus: false });
    }
  }

  private getItemButton(id: string): HTMLButtonElement | null {
    return (
      Array.from(
        this.toolbarElement.querySelectorAll<HTMLButtonElement>(
          `button[${lexionToolbarAppearance.itemIdAttribute}]`
        )
      ).find((button) => button.getAttribute(lexionToolbarAppearance.itemIdAttribute) === id) ??
      null
    );
  }

  private syncOpenPopover(): boolean {
    const open = this.openPopover;
    if (!open) {
      return true;
    }
    const owner = this.items.find((entry) => entry.id === open.itemId);
    if (!owner || owner.popover === undefined || this.toRenderedItem(owner).state !== "enabled") {
      open.popover.close({ returnFocus: false });
      return false;
    }
    open.popover.syncAnchor();
    return true;
  }

  private patchRenderedItems(): void {
    if (this.renderedElements.size !== this.items.length) {
      this.renderItems(false);
      return;
    }
    const documentNode = this.toolbarElement.ownerDocument;
    for (const configuredItem of this.items) {
      const element = this.renderedElements.get(configuredItem.id);
      if (!element) {
        this.renderItems(false);
        return;
      }
      patchItemElement(
        documentNode,
        element,
        this.toRenderedItem(configuredItem),
        this.renderOptions
      );
    }
    if (this.openDropdownId !== null) {
      this.closeDropdownMenus();
    }
    if (this.syncOpenPopover()) {
      this.updateRovingTabIndex(this.getFocusedItemId());
    }
  }

  private renderItems(recompute = true): void {
    if (recompute) {
      this.computeAutoState();
    }
    const focusedId = this.getFocusedItemId();
    clearElement(this.toolbarElement);
    this.renderedElements.clear();
    const documentNode = this.toolbarElement.ownerDocument;
    const fragment = documentNode.createDocumentFragment();
    for (const configuredItem of this.items) {
      const item = this.toRenderedItem(configuredItem);
      const element =
        item.separator === true
          ? createSeparatorElement(documentNode, item)
          : item.items !== undefined
            ? createDropdownElement(documentNode, item, this.renderOptions)
            : createButtonElement(documentNode, item, this.renderOptions);
      this.renderedElements.set(item.id, element);
      fragment.appendChild(element);
    }
    this.toolbarElement.appendChild(fragment);
    this.closeDropdownMenus();
    if (!this.syncOpenPopover()) {
      return;
    }
    this.updateRovingTabIndex(focusedId);
    if (focusedId !== null) {
      // Re-rendering replaces the buttons; keep keyboard focus where it was.
      this.getTopLevelButtons()
        .find(
          (button) => button.getAttribute(lexionToolbarAppearance.itemIdAttribute) === focusedId
        )
        ?.focus();
    }
  }

  /** Visible, enabled top-level buttons in DOM order (the toolbar's arrow-key stops). */
  private getTopLevelButtons(): HTMLButtonElement[] {
    return Array.from(
      this.toolbarElement.querySelectorAll<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.itemIdAttribute}]`
      )
    ).filter((button) => !button.disabled && !button.hidden && !button.closest("[hidden]"));
  }

  private getFocusedItemId(): string | null {
    const active = this.toolbarElement.ownerDocument.activeElement;
    if (!(active instanceof HTMLElement) || !this.toolbarElement.contains(active)) {
      return null;
    }
    return (
      active
        .closest(`[${lexionToolbarAppearance.itemIdAttribute}]`)
        ?.getAttribute(lexionToolbarAppearance.itemIdAttribute) ?? null
    );
  }

  /** Only one toolbar button is in the Tab order; arrow keys move between them. */
  private updateRovingTabIndex(preferredId: string | null): void {
    const buttons = this.getTopLevelButtons();
    const current =
      buttons.find(
        (button) => button.getAttribute(lexionToolbarAppearance.itemIdAttribute) === preferredId
      ) ??
      buttons.find((button) => button.tabIndex === 0) ??
      buttons[0];
    this.toolbarElement
      .querySelectorAll<HTMLButtonElement>(`button[${lexionToolbarAppearance.itemIdAttribute}]`)
      .forEach((button) => {
        button.tabIndex = button === current ? 0 : -1;
      });
  }

  private focusTopLevelButton(button: HTMLButtonElement | undefined): void {
    if (!button) {
      return;
    }
    this.updateRovingTabIndex(button.getAttribute(lexionToolbarAppearance.itemIdAttribute));
    button.focus();
  }

  private getMenuItems(itemId: string): HTMLButtonElement[] {
    return Array.from(
      this.toolbarElement.querySelectorAll<HTMLButtonElement>(
        `button[${lexionToolbarAppearance.dropdownParentIdAttribute}]`
      )
    ).filter(
      (button) =>
        button.getAttribute(lexionToolbarAppearance.dropdownParentIdAttribute) === itemId &&
        !button.disabled &&
        !button.hidden
    );
  }

  private readonly handleToolbarKeydown = (event: KeyboardEvent): void => {
    if (this.destroyed) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) {
      return;
    }

    const parentId = target.getAttribute(lexionToolbarAppearance.dropdownParentIdAttribute);
    if (parentId !== null) {
      this.handleMenuKeydown(event, target, parentId);
      return;
    }

    const itemId = target.getAttribute(lexionToolbarAppearance.itemIdAttribute);
    if (itemId === null) {
      return;
    }
    const buttons = this.getTopLevelButtons();
    const index = buttons.indexOf(target);
    const item = this.findItemById(itemId);

    switch (event.key) {
      case "ArrowRight":
        this.focusTopLevelButton(buttons[(index + 1) % buttons.length]);
        break;
      case "ArrowLeft":
        this.focusTopLevelButton(buttons[(index - 1 + buttons.length) % buttons.length]);
        break;
      case "Home":
        this.focusTopLevelButton(buttons[0]);
        break;
      case "End":
        this.focusTopLevelButton(buttons[buttons.length - 1]);
        break;
      case "ArrowDown":
      case "ArrowUp": {
        if (item?.items === undefined || item.state !== "enabled") {
          return;
        }
        this.closeDropdownMenus(item.id);
        const menuItems = this.getMenuItems(item.id);
        (event.key === "ArrowDown" ? menuItems[0] : menuItems[menuItems.length - 1])?.focus();
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  private handleMenuKeydown(
    event: KeyboardEvent,
    target: HTMLButtonElement,
    parentId: string
  ): void {
    const menuItems = this.getMenuItems(parentId);
    const index = menuItems.indexOf(target);
    const trigger = this.getTopLevelButtons().find(
      (button) => button.getAttribute(lexionToolbarAppearance.itemIdAttribute) === parentId
    );

    switch (event.key) {
      case "ArrowDown":
        menuItems[(index + 1) % menuItems.length]?.focus();
        break;
      case "ArrowUp":
        menuItems[(index - 1 + menuItems.length) % menuItems.length]?.focus();
        break;
      case "Home":
        menuItems[0]?.focus();
        break;
      case "End":
        menuItems[menuItems.length - 1]?.focus();
        break;
      case "Escape":
        this.closeDropdownMenus();
        trigger?.focus();
        break;
      case "Tab":
        // Leave the menu with the normal Tab order, but close it.
        this.closeDropdownMenus();
        return;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  private executeItem(item: LexionToolbarItem, event: MouseEvent, groupId?: string): void {
    // Best effort: if the adapter exposes focus(), restore editor focus before command evaluation.
    this.editorInstance?.focus?.();

    const actionContext: LexionToolbarActionContext = {
      toolbar: this,
      item: cloneItem(item),
      editor: this.editorInstance,
      ...(groupId !== undefined ? { groupId } : {})
    };

    const onClickResult = item.onClick?.(actionContext, event);
    if (onClickResult === false) {
      this.onItemExecute?.({
        item: cloneItem(item),
        executed: false,
        editor: this.editorInstance,
        ...(groupId !== undefined ? { groupId } : {})
      });
      return;
    }

    let executed = false;
    if (item.command !== undefined) {
      executed = this.editorInstance?.execute(item.command, ...(item.args ?? [])) ?? false;
    }

    this.onItemExecute?.({
      item: cloneItem(item),
      executed,
      editor: this.editorInstance,
      ...(groupId !== undefined ? { groupId } : {})
    });
  }

  /** The item as rendered (automatic state applied), so clicks honor what the user sees. */
  private findItemById(id: string): ToolbarItemRecord | undefined {
    const item = this.items.find((entry) => entry.id === id);
    return item ? this.toRenderedItem(item) : undefined;
  }

  private closeDropdownMenus(exceptId?: string): void {
    const wrappers = this.toolbarElement.querySelectorAll<HTMLDivElement>(
      `.${lexionToolbarAppearance.dropdownClassName}`
    );
    wrappers.forEach((wrapper) => {
      const itemId = wrapper.getAttribute(lexionToolbarAppearance.itemIdAttribute);
      const shouldOpen = exceptId !== undefined && itemId === exceptId;
      wrapper.classList.toggle(lexionToolbarAppearance.dropdownOpenClassName, shouldOpen);
      const trigger = wrapper.querySelector(
        `button[${lexionToolbarAppearance.itemIdAttribute}]`
      ) as HTMLButtonElement | null;
      if (trigger) {
        trigger.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
      }
    });
    this.openDropdownId = exceptId ?? null;
  }

  private toggleDropdown(itemId: string): void {
    if (this.openDropdownId === itemId) {
      this.closeDropdownMenus();
      return;
    }
    this.closeDropdownMenus(itemId);
  }

  private readonly handleClick = (event: MouseEvent): void => {
    this.assertNotDestroyed();
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const optionSelector = `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}]`;
    const optionButton = target.closest<HTMLButtonElement>(optionSelector);
    if (optionButton && this.toolbarElement.contains(optionButton)) {
      const parentId = optionButton.getAttribute(lexionToolbarAppearance.dropdownParentIdAttribute);
      const optionId = optionButton.getAttribute(lexionToolbarAppearance.dropdownOptionIdAttribute);
      if (!parentId || !optionId) {
        return;
      }
      const parentItem = this.findItemById(parentId);
      if (!parentItem || parentItem.state !== "enabled" || parentItem.items === undefined) {
        return;
      }
      const option = parentItem.items.find((entry) => entry.id === optionId);
      if (!option || option.state !== "enabled") {
        return;
      }
      const optionItem: LexionToolbarItem = {
        id: option.id,
        iconClass: option.iconClass,
        label: option.label,
        ...(option.title !== undefined ? { title: option.title } : {}),
        ...(option.command !== undefined ? { command: option.command } : {}),
        ...(option.args !== undefined ? { args: [...option.args] } : {}),
        ...(option.onClick !== undefined ? { onClick: option.onClick } : {}),
        state: option.state
      };
      this.executeItem(optionItem, event, parentId);
      this.closeDropdownMenus();
      return;
    }

    const selector = `button[${lexionToolbarAppearance.itemIdAttribute}]`;
    const button = target.closest<HTMLButtonElement>(selector);
    if (!button || !this.toolbarElement.contains(button)) {
      return;
    }

    const itemId = button.getAttribute(lexionToolbarAppearance.itemIdAttribute);
    if (!itemId) {
      return;
    }

    const item = this.findItemById(itemId);
    if (!item || item.state !== "enabled") {
      return;
    }

    if (item.items !== undefined) {
      this.toggleDropdown(item.id);
      // Opened with Enter or Space (a click with no pointer): move focus into the menu.
      if (event.detail === 0 && this.openDropdownId === item.id) {
        this.getMenuItems(item.id)[0]?.focus();
      }
      return;
    }

    if (item.popover !== undefined) {
      if (this.openPopover?.itemId === item.id) {
        this.openPopover.popover.close();
      } else {
        this.showPopover(item);
      }
      return;
    }

    this.closeDropdownMenus();
    this.executeItem(item, event);
  };

  private preventToolbarButtonFocus(event: MouseEvent | PointerEvent): void {
    if (this.destroyed || event.button !== 0) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    if (!this.toolbarElement.contains(target)) {
      return;
    }

    const interactiveButton = target.closest<HTMLButtonElement>("button");
    if (!interactiveButton || interactiveButton.disabled) {
      return;
    }

    // Keep editor focus/selection while toolbar commands execute.
    event.preventDefault();
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.preventToolbarButtonFocus(event);
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    this.preventToolbarButtonFocus(event);
  };

  private readonly handleDocumentClick = (event: MouseEvent): void => {
    if (this.destroyed) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Node)) {
      return;
    }
    if (this.toolbarElement.contains(target)) {
      return;
    }
    this.closeDropdownMenus();
  };

  private readonly handleDocumentKeydown = (event: KeyboardEvent): void => {
    if (this.destroyed) {
      return;
    }
    if (event.key === "Escape") {
      this.closeDropdownMenus();
      return;
    }
    this.handleShortcut(event);
  };

  /** Runs the item whose `shortcut` matches a key pressed in the editor. */
  private handleShortcut(event: KeyboardEvent): void {
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey || event.altKey)) {
      return;
    }
    const source = this.stateSource;
    const target = event.target;
    const editorElement = source && source.isDestroyed !== true ? source.view?.dom : undefined;
    if (!editorElement || !(target instanceof Node) || !editorElement.contains(target)) {
      return;
    }
    const configured = this.items.find(
      (entry) => entry.shortcut !== undefined && matchesShortcut(event, entry.shortcut)
    );
    if (!configured) {
      return;
    }
    event.preventDefault();
    const item = this.toRenderedItem(configured);
    if (item.state !== "enabled") {
      return;
    }
    if (item.popover !== undefined) {
      this.showPopover(item);
    } else if (item.items === undefined) {
      this.executeItem(item, new MouseEvent("click"));
    }
  }

  private assertNotDestroyed(): void {
    if (this.destroyed) {
      throw new Error("LexionToolbar has been destroyed.");
    }
  }
}

export const createLexionToolbar = (options: LexionToolbarOptions): LexionToolbar =>
  new LexionToolbar(options);
