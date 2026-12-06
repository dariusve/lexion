import { ensureLexionPickerStyles } from "./style-registry.js";
import { isActive } from "@lexion-rte/core";
import {
  areInvisibleCharactersVisible,
  bulletListStyleTypes,
  orderedListStyleTypes,
  starterKitCommandNames
} from "@lexion-rte/starter-kit";

import { resolveToolbarStateSource } from "./auto-state.js";
import { lexionToolbarIcons } from "./icons.js";
import {
  createButton,
  createField,
  createForm,
  createSelect,
  editorState,
  lexionFormClassNames,
  runAndClose
} from "./popover-items.js";
import type {
  LexionToolbarActiveCheck,
  LexionToolbarEditor,
  LexionToolbarItemInput,
  LexionToolbarItemState
} from "./types.js";

type EditorState = Parameters<LexionToolbarActiveCheck>[0];

/**
 * Moves focus between `buttons` laid out `columns` per row with the arrow keys, Home and End,
 * keeping a single Tab stop (the focused button has `tabIndex` 0, the others -1).
 */
const bindGridKeys = (
  grid: HTMLElement,
  buttons: () => readonly HTMLButtonElement[],
  columns: number
): void => {
  grid.addEventListener("keydown", (event) => {
    const list = buttons();
    const index = list.indexOf(event.target as HTMLButtonElement);
    if (index < 0) {
      return;
    }
    const last = list.length - 1;
    const moves: Readonly<Record<string, number>> = {
      ArrowRight: Math.min(last, index + 1),
      ArrowLeft: Math.max(0, index - 1),
      ArrowDown: Math.min(last, index + columns),
      ArrowUp: Math.max(0, index - columns),
      Home: 0,
      End: last
    };
    const next = moves[event.key];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    list.forEach((button, position) => {
      button.tabIndex = position === next ? 0 : -1;
    });
    list[next]?.focus();
  });
};

// ---------------------------------------------------------------------------------------------
// Special characters
// ---------------------------------------------------------------------------------------------

/** A character the picker offers (the shape of `SpecialCharacter` in starter-kit). */
export interface SpecialCharacterOption {
  readonly character: string;
  readonly title: string;
}

/** A group of characters (the shape of `SpecialCharacterCategory` in starter-kit). */
export interface SpecialCharacterCategoryOption {
  readonly id: string;
  readonly label: string;
  readonly characters: readonly SpecialCharacterOption[];
}

export interface SpecialCharactersLabels {
  readonly title: string;
  readonly search: string;
  readonly category: string;
  /** `{count}` is replaced with the number of matches. */
  readonly results: string;
  readonly noResults: string;
  readonly unavailable: string;
}

export const defaultSpecialCharactersLabels: SpecialCharactersLabels = {
  title: "Special Characters",
  search: "Search",
  category: "Category",
  results: "{count} characters found.",
  noResults: "No characters found.",
  unavailable: "No special characters are configured."
};

export interface InvisibleCharactersToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Default `"Show invisible characters"`. */
  readonly label?: string;
}

/**
 * A button that runs `toggleInvisibleCharacters` and shows as pressed while the marks are
 * visible. Needs the starter-kit `InvisibleCharacters` extension; disabled without it.
 */
export const createInvisibleCharactersToolbarItem = (
  options: InvisibleCharactersToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const label = options.label ?? "Show invisible characters";
  return {
    id: options.id ?? "invisible-characters",
    iconClass: lexionToolbarIcons.invisibleCharacters,
    title: label,
    ...(options.withLabel === false ? {} : { label }),
    command: "toggleInvisibleCharacters",
    isActive: (state) => areInvisibleCharactersVisible(state),
    state: options.state ?? "enabled"
  };
};

export interface SpecialCharactersToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Characters per row. Default `8`. */
  readonly columns?: number;
  /**
   * Categories to offer. Default: the editor's `editor.storage.specialCharacters.categories`
   * (the `SpecialCharacters` extension of `@lexion-rte/starter-kit/special-characters`).
   */
  readonly categories?: readonly SpecialCharacterCategoryOption[];
  readonly labels?: Partial<SpecialCharactersLabels>;
}

interface SpecialCharactersSource {
  readonly categories: readonly SpecialCharacterCategoryOption[];
  readonly search?: (query: string) => readonly SpecialCharacterOption[];
}

const specialCharactersStorage = (
  editor: LexionToolbarEditor | null
): SpecialCharactersSource | null => {
  const source = resolveToolbarStateSource(editor) as { readonly storage?: unknown } | null;
  const storage = source?.storage as
    { readonly specialCharacters?: Partial<SpecialCharactersSource> } | undefined;
  const found = storage?.specialCharacters;
  return found && Array.isArray(found.categories)
    ? {
        categories: found.categories,
        ...(typeof found.search === "function" ? { search: found.search } : {})
      }
    : null;
};

const fold = (value: string): string => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Same rule as starter-kit's `searchSpecialCharacters`, for categories passed as an option. */
const searchCategories = (
  categories: readonly SpecialCharacterCategoryOption[],
  query: string
): SpecialCharacterOption[] => {
  const trimmed = query.trim();
  const words = fold(trimmed).split(/\s+/);
  const seen = new Set<string>();
  const found: SpecialCharacterOption[] = [];
  for (const category of categories) {
    for (const item of category.characters) {
      const title = fold(item.title);
      if (
        (item.character === trimmed || words.every((word) => title.includes(word))) &&
        !seen.has(item.character)
      ) {
        seen.add(item.character);
        found.push(item);
      }
    }
  }
  return found;
};

export const lexionSpecialCharactersClassNames = {
  picker: "lexion-special-characters",
  grid: "lexion-special-characters__grid",
  character: "lexion-special-characters__character",
  status: "lexion-special-characters__status"
} as const;

/**
 * A "Special Characters" button whose popover has a search field, a category select and a
 * grid of characters (arrow keys move, Enter inserts). Each character's accessible name is its
 * title ("Degree sign"), and the number of search matches is announced. Inserting runs
 * `insertSpecialCharacter` and closes the popover. Needs the starter-kit `SpecialCharacters`
 * extension; the button is disabled without it.
 */
export const createSpecialCharactersToolbarItem = (
  options: SpecialCharactersToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels = { ...defaultSpecialCharactersLabels, ...(options.labels ?? {}) };
  const columns = Math.max(1, Math.floor(options.columns ?? 8));
  return {
    id: options.id ?? "special-characters",
    iconClass: lexionToolbarIcons.specialCharacters,
    title: labels.title,
    ...(options.withLabel === false ? {} : { label: labels.title }),
    state: options.state ?? "enabled",
    // Disabled when the extension is missing or the selection cannot take text.
    command: "insertSpecialCharacter",
    args: ["Ω"],
    popover: (context) => {
      const documentNode = context.toolbar.element.ownerDocument;
      ensureLexionPickerStyles(documentNode, "editing", lexionEditingItemStyles);
      const stored = options.categories ? null : specialCharactersStorage(context.editor);
      const categories = options.categories ?? stored?.categories ?? [];
      const search = (query: string): readonly SpecialCharacterOption[] =>
        stored?.search ? stored.search(query) : searchCategories(categories, query);

      const picker = documentNode.createElement("div");
      picker.className = lexionSpecialCharactersClassNames.picker;
      const status = documentNode.createElement("p");
      status.className = lexionSpecialCharactersClassNames.status;
      status.setAttribute("role", "status");

      const firstCategory = categories[0];
      if (!firstCategory) {
        status.textContent = labels.unavailable;
        picker.appendChild(status);
        return { element: picker, label: labels.title };
      }

      const searchField = createField(documentNode, labels.search, "search", "");
      searchField.input.type = "search";
      const categoryField = createSelect(
        documentNode,
        labels.category,
        "category",
        firstCategory.id,
        categories.map((category) => [category.id, category.label] as const)
      );

      const grid = documentNode.createElement("div");
      grid.className = lexionSpecialCharactersClassNames.grid;
      grid.setAttribute("role", "group");
      grid.style.gridTemplateColumns = `repeat(${columns}, 2em)`;
      let buttons: HTMLButtonElement[] = [];

      const render = (characters: readonly SpecialCharacterOption[], groupLabel: string): void => {
        grid.setAttribute("aria-label", groupLabel);
        buttons = characters.map((item, index) => {
          const button = documentNode.createElement("button");
          button.type = "button";
          button.className = lexionSpecialCharactersClassNames.character;
          button.textContent = item.character;
          button.setAttribute("aria-label", item.title);
          button.title = item.title;
          button.tabIndex = index === 0 ? 0 : -1;
          button.addEventListener("click", () =>
            runAndClose(context, "insertSpecialCharacter", item.character)
          );
          return button;
        });
        grid.replaceChildren(...buttons);
      };
      const showCategory = (): void => {
        const category =
          categories.find((entry) => entry.id === categoryField.select.value) ?? firstCategory;
        render(category.characters, category.label);
        status.textContent = "";
      };

      searchField.input.addEventListener("input", () => {
        const query = searchField.input.value;
        if (query.trim() === "") {
          showCategory();
          return;
        }
        const found = search(query);
        render(found, labels.search);
        status.textContent =
          found.length === 0
            ? labels.noResults
            : labels.results.replace("{count}", `${found.length}`);
      });
      // Down from the search field enters the grid.
      searchField.input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown" && buttons[0]) {
          event.preventDefault();
          buttons[0].focus();
        }
      });
      categoryField.select.addEventListener("change", () => {
        searchField.input.value = "";
        showCategory();
      });
      bindGridKeys(grid, () => buttons, columns);

      showCategory();
      picker.append(searchField.wrapper, categoryField.wrapper, grid, status);
      return { element: picker, label: labels.title, initialFocus: searchField.input };
    }
  };
};

// ---------------------------------------------------------------------------------------------
// List properties
// ---------------------------------------------------------------------------------------------

export interface ListPropertiesLabels {
  readonly title: string;
  readonly style: string;
  readonly default: string;
  readonly start: string;
  readonly reversed: string;
  readonly save: string;
  readonly cancel: string;
  readonly invalidStart: string;
  /** Names of the `list-style-type` keywords. */
  readonly styles: Readonly<Record<string, string>>;
}

export const defaultListPropertiesLabels: ListPropertiesLabels = {
  title: "List Properties",
  style: "List style",
  default: "Default",
  start: "Start at",
  reversed: "Reversed order",
  save: "Save",
  cancel: "Cancel",
  invalidStart: "Enter a whole number from 0 to 999999.",
  styles: {
    disc: "Disc",
    circle: "Circle",
    square: "Square",
    decimal: "Decimal",
    "decimal-leading-zero": "Decimal with leading zero",
    "lower-roman": "Lower Roman",
    "upper-roman": "Upper Roman",
    "lower-latin": "Lower Latin",
    "upper-latin": "Upper Latin"
  }
};

export interface ListPropertiesToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Styles offered for bullet lists. Default `bulletListStyleTypes`. */
  readonly bulletStyles?: readonly string[];
  /** Styles offered for numbered lists. Default `orderedListStyleTypes`. */
  readonly orderedStyles?: readonly string[];
  readonly labels?: Partial<Omit<ListPropertiesLabels, "styles">> & {
    readonly styles?: Readonly<Record<string, string>>;
  };
}

/** The closest bullet or ordered list around the selection. */
const listAround = (state: EditorState) => {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "bullet_list" || node.type.name === "ordered_list") {
      return node;
    }
  }
  return null;
};

const startPattern = /^\d{1,6}$/;

/**
 * A "List Properties" button whose panel edits the list around the cursor: its style
 * (`setListStyleType`), and for numbered lists the start number (`setListStart`) and reversed
 * order (`toggleListReversed`). Only changed values are applied. Needs the starter-kit
 * `ListStyles` extension; the button is disabled outside a list.
 */
export const createListPropertiesToolbarItem = (
  options: ListPropertiesToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels: ListPropertiesLabels = {
    ...defaultListPropertiesLabels,
    ...(options.labels ?? {}),
    styles: { ...defaultListPropertiesLabels.styles, ...(options.labels?.styles ?? {}) }
  };
  return {
    id: options.id ?? "list-properties",
    iconClass: lexionToolbarIcons.listSettings,
    title: labels.title,
    ...(options.withLabel === false ? {} : { label: labels.title }),
    state: options.state ?? "enabled",
    // Disabled outside a list, or without `ListStyles`.
    command: "setListStyleType",
    args: [null],
    popover: (context) => {
      const documentNode = context.toolbar.element.ownerDocument;
      ensureLexionPickerStyles(documentNode, "editing", lexionEditingItemStyles);
      const state = editorState(context.editor);
      const list = state ? listAround(state) : null;
      const ordered = list?.type.name === "ordered_list";
      const attrs = list?.attrs ?? {};
      const { form, error, actions, showError } = createForm(documentNode);

      const initialStyle = typeof attrs["listStyleType"] === "string" ? attrs["listStyleType"] : "";
      const styles = ordered
        ? (options.orderedStyles ?? orderedListStyleTypes)
        : (options.bulletStyles ?? bulletListStyleTypes);
      const styleField = createSelect(documentNode, labels.style, "listStyleType", initialStyle, [
        ["", labels.default],
        ...styles.map((style) => [style, labels.styles[style] ?? style] as const)
      ]);
      form.appendChild(styleField.wrapper);

      const order = attrs["order"];
      const initialStart = typeof order === "number" ? `${order}` : "1";
      const startField =
        ordered && "order" in attrs
          ? createField(documentNode, labels.start, "start", initialStart, {
              inputMode: "numeric"
            })
          : null;
      if (startField) {
        form.appendChild(startField.wrapper);
      }

      const initialReversed = attrs["reversed"] === true;
      let reversed: HTMLInputElement | null = null;
      if (ordered && "reversed" in attrs) {
        const wrapper = documentNode.createElement("label");
        wrapper.className = lexionFormClassNames.checkbox;
        reversed = documentNode.createElement("input");
        reversed.type = "checkbox";
        reversed.name = "reversed";
        reversed.checked = initialReversed;
        wrapper.append(reversed, documentNode.createTextNode(` ${labels.reversed}`));
        form.appendChild(wrapper);
      }

      const cancel = createButton(documentNode, labels.cancel, "button");
      cancel.addEventListener("click", () => context.close());
      actions.append(createButton(documentNode, labels.save, "submit", true), cancel);
      form.append(error, actions);

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const start = startField?.input.value.trim() ?? initialStart;
        if (startField && !startPattern.test(start)) {
          showError(startField.input, labels.invalidStart);
          return;
        }
        if (startField) {
          showError(startField.input, null);
        }
        const editor = context.editor;
        const style = styleField.select.value;
        if (style !== initialStyle) {
          editor?.execute("setListStyleType", style === "" ? null : style);
        }
        if (startField && start !== initialStart) {
          editor?.execute("setListStart", Number(start));
        }
        if (reversed && reversed.checked !== initialReversed) {
          editor?.execute("toggleListReversed");
        }
        context.close({ returnFocus: false });
        editor?.focus?.();
      });

      return { element: form, label: labels.title, initialFocus: styleField.select };
    }
  };
};

// ---------------------------------------------------------------------------------------------
// Editing buttons
// ---------------------------------------------------------------------------------------------

export type EditingToolbarItemName =
  "outdent" | "indent" | "blockquote" | "horizontalRule" | "strike" | "subscript" | "superscript";

export interface EditingToolbarLabels {
  readonly outdent: string;
  readonly indent: string;
  readonly blockquote: string;
  readonly horizontalRule: string;
  readonly strike: string;
  readonly subscript: string;
  readonly superscript: string;
}

export const defaultEditingToolbarLabels: EditingToolbarLabels = {
  outdent: "Decrease indent",
  indent: "Increase indent",
  blockquote: "Block quote",
  horizontalRule: "Horizontal line",
  strike: "Strikethrough",
  subscript: "Subscript",
  superscript: "Superscript"
};

export interface EditingToolbarItemsOptions {
  readonly state?: LexionToolbarItemState;
  readonly withLabels?: boolean;
  /** Which buttons, in order. Default all of them, in the order of `EditingToolbarItemName`. */
  readonly items?: readonly EditingToolbarItemName[];
  /**
   * What indent and outdent do: `"block"` (default) runs `indent` / `outdent` from the
   * starter-kit `BlockStyles` (nest a list item, else move the block one step); `"list"` runs
   * `sinkListItem` / `liftListItem` and works in lists only, without `BlockStyles`.
   */
  readonly indent?: "block" | "list";
  readonly labels?: Partial<EditingToolbarLabels>;
}

const typeActive =
  (name: string): LexionToolbarActiveCheck =>
  (state) =>
    isActive(state, name);

/**
 * Indent, outdent, block quote, horizontal line, strikethrough, subscript and superscript
 * buttons. Marks and the block quote show as pressed.
 * Subscript and superscript need the starter-kit `Subscript` / `Superscript` marks, and
 * `indent: "block"` needs `BlockStyles`; a button whose command is missing is disabled.
 */
export const createEditingToolbarItems = (
  options: EditingToolbarItemsOptions = {}
): readonly LexionToolbarItemInput[] => {
  const labels = { ...defaultEditingToolbarLabels, ...(options.labels ?? {}) };
  const state = options.state ?? "enabled";
  const list = options.indent === "list";
  const button = (
    id: string,
    name: EditingToolbarItemName,
    iconClass: string,
    command: string,
    isActiveCheck?: LexionToolbarActiveCheck
  ): LexionToolbarItemInput => ({
    id,
    iconClass,
    command,
    title: labels[name],
    ...(options.withLabels === false ? {} : { label: labels[name] }),
    ...(isActiveCheck ? { isActive: isActiveCheck } : {}),
    state
  });
  const all: Readonly<Record<EditingToolbarItemName, LexionToolbarItemInput>> = {
    outdent: button(
      "outdent",
      "outdent",
      lexionToolbarIcons.outdent,
      list ? starterKitCommandNames.liftListItem : "outdent"
    ),
    indent: button(
      "indent",
      "indent",
      lexionToolbarIcons.indent,
      list ? starterKitCommandNames.sinkListItem : "indent"
    ),
    blockquote: button(
      "blockquote",
      "blockquote",
      lexionToolbarIcons.quote,
      starterKitCommandNames.toggleBlockquote,
      typeActive("blockquote")
    ),
    horizontalRule: button(
      "horizontal-rule",
      "horizontalRule",
      lexionToolbarIcons.horizontalRule,
      starterKitCommandNames.insertHorizontalRule
    ),
    strike: button(
      "strike",
      "strike",
      lexionToolbarIcons.strike,
      starterKitCommandNames.toggleStrike,
      typeActive("strike")
    ),
    subscript: button(
      "subscript",
      "subscript",
      lexionToolbarIcons.subscript,
      "toggleSubscript",
      typeActive("subscript")
    ),
    superscript: button(
      "superscript",
      "superscript",
      lexionToolbarIcons.superscript,
      "toggleSuperscript",
      typeActive("superscript")
    )
  };
  const names = options.items ?? (Object.keys(all) as EditingToolbarItemName[]);
  return names.map((name) => all[name]);
};

export const lexionEditingItemStyles = `
.${lexionSpecialCharactersClassNames.picker} {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 22em;
}

.${lexionSpecialCharactersClassNames.grid} {
  display: grid;
  gap: 2px;
  max-height: 14em;
  overflow-y: auto;
}

.${lexionSpecialCharactersClassNames.character} {
  width: 2em;
  height: 2em;
  padding: 0;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  font-size: 1.1em;
  cursor: pointer;
}

.${lexionSpecialCharactersClassNames.character}:hover {
  border-color: #c6cfda;
  background: #eef2f7;
}

.${lexionSpecialCharactersClassNames.character}:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 1px;
}

.${lexionSpecialCharactersClassNames.status} {
  margin: 0;
  font-size: 12px;
}

.${lexionFormClassNames.checkbox} {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
}
`;
