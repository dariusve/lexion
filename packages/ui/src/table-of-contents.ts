import type { LexionEditor } from "@lexion-rte/core";
import type { TableOfContentsHeading } from "@lexion-rte/starter-kit";

/** A `LexionEditor`, or an object with one as `editor` (e.g. a `LexionWebEditor`). */
export type TableOfContentsEditor = LexionEditor | { readonly editor: LexionEditor };

export interface TableOfContentsLabels {
  /** Accessible name of the `<nav>`. */
  readonly title: string;
  /** Shown when the document has no headings. */
  readonly empty: string;
  /** Text of a heading that has none. */
  readonly untitled: string;
}

export const defaultTableOfContentsLabels: TableOfContentsLabels = {
  title: "Table of contents",
  empty: "No headings",
  untitled: "Untitled"
};

export interface LexionTableOfContentsOptions {
  /** Element the list is rendered into. */
  readonly element: HTMLElement;
  readonly editor: TableOfContentsEditor;
  readonly labels?: Partial<TableOfContentsLabels>;
  /**
   * Called when a heading is chosen, instead of the default: `scrollToHeading` and focusing
   * the editor.
   */
  readonly onSelect?: (heading: TableOfContentsHeading, editor: LexionEditor) => void;
  /** Add `lexionTableOfContentsStyles` to the document. Default `true`. */
  readonly injectStyles?: boolean;
}

export interface LexionTableOfContents {
  /** The `<nav>` element. */
  readonly element: HTMLElement;
  /** Renders the list again from the editor. */
  refresh(): void;
  destroy(): void;
}

export const lexionTableOfContentsClassNames = {
  root: "lexion-toc",
  list: "lexion-toc__list",
  item: "lexion-toc__item",
  link: "lexion-toc__link",
  active: "lexion-toc__item--active",
  empty: "lexion-toc__empty"
} as const;

const names = lexionTableOfContentsClassNames;

export const lexionTableOfContentsStyles = `
.${names.list} {
  list-style: none;
  margin: 0;
  padding: 0;
}

.${names.item} {
  padding-inline-start: calc(var(--lexion-toc-depth, 0) * 12px);
}

.${names.link} {
  display: block;
  width: 100%;
  padding: 4px 8px;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.${names.link}:hover,
.${names.link}:focus-visible {
  background: var(--lexion-toc-hover-background, rgba(0, 0, 0, 0.06));
}

.${names.active} > .${names.link} {
  font-weight: 600;
  color: var(--lexion-toc-active-color, #2563eb);
}

.${names.empty} {
  margin: 0;
  padding: 4px 8px;
  opacity: 0.7;
}
`;

/** Injects `lexionTableOfContentsStyles` once per document. */
export const injectLexionTableOfContentsStyles = (documentNode: Document = document): void => {
  const id = "lexion-toc-styles";
  if (documentNode.getElementById(id)) {
    return;
  }
  const style = documentNode.createElement("style");
  style.id = id;
  style.textContent = lexionTableOfContentsStyles;
  documentNode.head.appendChild(style);
};

const resolveEditor = (editor: TableOfContentsEditor): LexionEditor =>
  "subscribe" in editor ? editor : editor.editor;

const signature = (headings: readonly TableOfContentsHeading[]): string =>
  JSON.stringify(headings.map((heading) => [heading.level, heading.text, heading.active]));

/**
 * Renders the headings of the starter-kit `TableOfContents` extension as a `<nav>` with a
 * list of buttons, indented by level. The heading that holds the cursor is marked
 * (`aria-current="location"`); choosing a heading moves the cursor there, scrolls it into
 * view and focuses the editor. The list follows the document as it changes. Without the
 * extension the list stays empty.
 */
export const createTableOfContents = (
  options: LexionTableOfContentsOptions
): LexionTableOfContents => {
  const editor = resolveEditor(options.editor);
  const labels = { ...defaultTableOfContentsLabels, ...(options.labels ?? {}) };
  const documentNode = options.element.ownerDocument;
  if (options.injectStyles !== false) {
    injectLexionTableOfContentsStyles(documentNode);
  }

  const nav = documentNode.createElement("nav");
  nav.className = names.root;
  nav.setAttribute("aria-label", labels.title);
  options.element.appendChild(nav);

  const headingsOf = (): readonly TableOfContentsHeading[] =>
    editor.storage.tableOfContents?.headings ?? [];

  const select = (index: number): void => {
    const heading = headingsOf()[index];
    if (!heading) {
      return;
    }
    if (options.onSelect) {
      options.onSelect(heading, editor);
      return;
    }
    editor.commands.scrollToHeading(index);
    editor.commands.focus();
  };

  let rendered: string | null = null;
  const render = (force = false): void => {
    const headings = headingsOf();
    const next = signature(headings);
    if (!force && next === rendered) {
      return;
    }
    rendered = next;
    nav.replaceChildren();
    if (headings.length === 0) {
      const empty = documentNode.createElement("p");
      empty.className = names.empty;
      empty.textContent = labels.empty;
      nav.appendChild(empty);
      return;
    }
    const top = Math.min(...headings.map((heading) => heading.level));
    const list = documentNode.createElement("ol");
    list.className = names.list;
    for (const heading of headings) {
      const item = documentNode.createElement("li");
      item.className = heading.active ? `${names.item} ${names.active}` : names.item;
      item.style.setProperty("--lexion-toc-depth", String(heading.level - top));
      const button = documentNode.createElement("button");
      button.type = "button";
      button.className = names.link;
      button.textContent = heading.text.trim() === "" ? labels.untitled : heading.text;
      if (heading.active) {
        button.setAttribute("aria-current", "location");
      }
      button.addEventListener("click", () => select(heading.index));
      item.appendChild(button);
      list.appendChild(item);
    }
    nav.appendChild(list);
  };

  render(true);
  const unsubscribe = editor.subscribe(() => render());

  return {
    element: nav,
    refresh: () => render(true),
    destroy: () => {
      unsubscribe();
      nav.remove();
    }
  };
};
