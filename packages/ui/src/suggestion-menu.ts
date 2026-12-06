import type {
  EmojiItem,
  SuggestionKeyDownProps,
  SuggestionProps,
  SuggestionRenderer
} from "@lexion-rte/starter-kit";

export interface LexionSuggestionMenuOptions<Item> {
  /** Text shown for an item. */
  readonly itemLabel: (item: Item) => string;
  /** Optional second line. */
  readonly itemDescription?: (item: Item) => string | undefined;
  /** Shown when there are no items; without it the menu hides. */
  readonly emptyLabel?: string;
  /** Extra class for the menu element. */
  readonly className?: string;
  /** Accessible name of the list. Default `"Suggestions"`. */
  readonly ariaLabel?: string;
  /** Where the menu element goes. Default: the editor's `document.body`. */
  readonly container?: HTMLElement;
  /** Inject the default menu stylesheet (default `true`). */
  readonly injectStyles?: boolean;
}

export const lexionSuggestionMenuClassName = "lexion-suggestion-menu";

export const lexionSuggestionMenuStyles = `
.${lexionSuggestionMenuClassName} {
  position: fixed;
  z-index: 1000;
  min-width: 12rem;
  max-height: 18rem;
  overflow-y: auto;
  margin: 0;
  padding: 4px;
  list-style: none;
  background: var(--lexion-menu-bg, #ffffff);
  color: var(--lexion-menu-text, #1f2937);
  border: 1px solid var(--lexion-menu-border, #cdd5df);
  border-radius: 6px;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
  font: inherit;
}

.${lexionSuggestionMenuClassName}[hidden] {
  display: none;
}

.${lexionSuggestionMenuClassName}__item {
  display: flex;
  flex-direction: column;
  padding: 6px 10px;
  border-radius: 4px;
  cursor: pointer;
}

.${lexionSuggestionMenuClassName}__item[aria-selected="true"] {
  background: var(--lexion-menu-active-bg, #e8edf4);
}

.${lexionSuggestionMenuClassName}__description {
  font-size: 0.85em;
  opacity: 0.7;
}

.${lexionSuggestionMenuClassName}__empty {
  padding: 6px 10px;
  opacity: 0.7;
}
`;

const injectStyles = (documentNode: Document): void => {
  const id = "lexion-suggestion-menu-styles";
  if (documentNode.getElementById(id)) {
    return;
  }
  const style = documentNode.createElement("style");
  style.id = id;
  style.textContent = lexionSuggestionMenuStyles;
  (documentNode.head ?? documentNode.documentElement).appendChild(style);
};

let nextMenuId = 0;

/**
 * A ready-made, framework-agnostic popup for suggestions (mentions, slash commands): a list
 * under the trigger, Arrow keys to move, Enter or Tab to pick, a click to pick, Escape to close
 * (handled by the suggestion plugin). Pass it as the `render` option:
 *
 * ```ts
 * Mention.configure({ items, render: createSuggestionMenu({ itemLabel: (user) => user.label }) })
 * ```
 */
export const createSuggestionMenu =
  <Item>(options: LexionSuggestionMenuOptions<Item>) =>
  (): SuggestionRenderer<Item> => {
    const menuId = `lexion-suggestion-menu-${(nextMenuId += 1)}`;
    let menu: HTMLElement | null = null;
    let props: SuggestionProps<Item> | null = null;
    let selected = 0;

    const pick = (index: number): void => {
      const item = props?.items[index];
      if (props && item !== undefined) {
        props.command(item);
      }
    };

    const render = (): void => {
      if (!menu || !props) {
        return;
      }
      const documentNode = menu.ownerDocument;
      while (menu.firstChild) {
        menu.removeChild(menu.firstChild);
      }

      if (props.items.length === 0) {
        menu.removeAttribute("aria-activedescendant");
        if (options.emptyLabel === undefined) {
          menu.hidden = true;
          return;
        }
        const empty = documentNode.createElement("li");
        empty.className = `${lexionSuggestionMenuClassName}__empty`;
        empty.textContent = options.emptyLabel;
        menu.appendChild(empty);
        menu.hidden = false;
        return;
      }

      menu.hidden = false;
      props.items.forEach((item, index) => {
        const element = documentNode.createElement("li");
        element.id = `${menuId}-item-${index}`;
        element.className = `${lexionSuggestionMenuClassName}__item`;
        element.setAttribute("role", "option");
        element.setAttribute("aria-selected", String(index === selected));
        const label = documentNode.createElement("span");
        label.textContent = options.itemLabel(item);
        element.appendChild(label);
        const description = options.itemDescription?.(item);
        if (description) {
          const detail = documentNode.createElement("span");
          detail.className = `${lexionSuggestionMenuClassName}__description`;
          detail.textContent = description;
          element.appendChild(detail);
        }
        // Keep focus (and the selection) in the editor while clicking.
        element.addEventListener("mousedown", (event) => {
          event.preventDefault();
        });
        element.addEventListener("click", () => {
          pick(index);
        });
        menu?.appendChild(element);
      });
      menu.setAttribute("aria-activedescendant", `${menuId}-item-${selected}`);
      menu.querySelector(`#${menuId}-item-${selected}`)?.scrollIntoView?.({ block: "nearest" });
    };

    const position = (): void => {
      const rect = props?.clientRect();
      if (!menu || !rect) {
        return;
      }
      menu.style.left = `${Math.round(rect.left)}px`;
      menu.style.top = `${Math.round(rect.bottom + 4)}px`;
    };

    const move = (offset: number): void => {
      const count = props?.items.length ?? 0;
      if (count === 0) {
        return;
      }
      selected = (selected + offset + count) % count;
      render();
    };

    return {
      onStart: (startProps) => {
        props = startProps;
        selected = 0;
        const anchor = startProps.decorationNode ?? startProps.editor.view?.dom ?? null;
        const documentNode = anchor?.ownerDocument ?? document;
        if (options.injectStyles !== false) {
          injectStyles(documentNode);
        }
        menu = documentNode.createElement("ul");
        menu.id = menuId;
        menu.className = [lexionSuggestionMenuClassName, options.className]
          .filter(Boolean)
          .join(" ");
        menu.setAttribute("role", "listbox");
        menu.setAttribute("aria-label", options.ariaLabel ?? "Suggestions");
        (options.container ?? documentNode.body).appendChild(menu);
        render();
        position();
      },
      onUpdate: (updateProps) => {
        const itemsChanged = updateProps.items !== props?.items;
        props = updateProps;
        if (itemsChanged) {
          selected = 0;
        }
        render();
        position();
      },
      onExit: () => {
        menu?.remove();
        menu = null;
        props = null;
      },
      onKeyDown: ({ event }: SuggestionKeyDownProps) => {
        if (!props || (props.items.length === 0 && event.key !== "Enter")) {
          return false;
        }
        switch (event.key) {
          case "ArrowDown":
            move(1);
            return true;
          case "ArrowUp":
            move(-1);
            return true;
          case "Enter":
          case "Tab":
            if (props.items.length === 0) {
              return false;
            }
            pick(selected);
            return true;
          default:
            return false;
        }
      }
    };
  };

/**
 * `createSuggestionMenu` for the starter-kit `Emoji` extension: each item shows the emoji
 * and its main shortcode (`😄 :smile:`). Options override the defaults.
 */
export const createEmojiMenu = (
  options: Partial<LexionSuggestionMenuOptions<EmojiItem>> = {}
): (() => SuggestionRenderer<EmojiItem>) =>
  createSuggestionMenu<EmojiItem>({
    itemLabel: (item) => `${item.emoji}  :${item.shortcodes[0] ?? item.name}:`,
    ariaLabel: "Emoji",
    ...options
  });
