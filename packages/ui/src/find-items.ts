import { getFindState, type FindOptions } from "@lexion-rte/starter-kit";

import { lexionToolbarIcons } from "./icons.js";
import {
  createButton,
  createField,
  createForm,
  editorState,
  lexionFormClassNames
} from "./popover-items.js";
import { ensureLexionPickerStyles } from "./style-registry.js";
import type { LexionToolbarItemInput, LexionToolbarItemState } from "./types.js";

export interface FindReplaceLabels {
  readonly title: string;
  readonly find: string;
  readonly replace: string;
  readonly previous: string;
  readonly next: string;
  readonly replaceOne: string;
  readonly replaceAll: string;
  readonly caseSensitive: string;
  readonly wholeWord: string;
  readonly noResults: string;
  /** Match position, with `{current}` and `{total}` placeholders. */
  readonly count: string;
}

export const defaultFindReplaceLabels: FindReplaceLabels = {
  title: "Find and replace",
  find: "Find",
  replace: "Replace with",
  previous: "Previous",
  next: "Next",
  replaceOne: "Replace",
  replaceAll: "Replace all",
  caseSensitive: "Match case",
  wholeWord: "Whole words",
  noResults: "No results",
  count: "{current} of {total}"
};

export interface FindReplaceToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Keyboard shortcut that opens the popover. Default `"Mod-f"`; `null` for none. */
  readonly shortcut?: string | null;
  /** Show the replace field and buttons. Default `true`. */
  readonly replace?: boolean;
  readonly labels?: Partial<FindReplaceLabels>;
}

export const lexionFindReplaceClassNames = {
  form: "lexion-find-replace",
  row: "lexion-find-replace__row",
  status: "lexion-find-replace__status"
} as const;

export const lexionFindReplaceStyles = `
.${lexionFindReplaceClassNames.form} {
  min-width: 260px;
}

.${lexionFindReplaceClassNames.row} {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
}

.${lexionFindReplaceClassNames.status} {
  margin: 0;
  min-height: 1.2em;
  font-size: 12px;
}
`;

// Longest selection used as the initial search.
const maxInitialQuery = 200;

/**
 * A "Find and replace" button (`Mod-f` by default) that opens a popover to search the
 * document, step through the matches (Enter / Shift+Enter in the search field) and replace
 * them. Needs the starter-kit `FindReplace` extension; the selected text, when short and in
 * one block, is the initial search. Closing the popover clears the highlights.
 */
export const createFindReplaceToolbarItem = (
  options: FindReplaceToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels = { ...defaultFindReplaceLabels, ...(options.labels ?? {}) };
  const shortcut = options.shortcut === undefined ? "Mod-f" : options.shortcut;
  const withReplace = options.replace !== false;
  return {
    id: options.id ?? "findReplace",
    iconClass: lexionToolbarIcons.findReplace,
    title: labels.title,
    ...(options.withLabel === true ? { label: labels.title } : {}),
    state: options.state ?? "enabled",
    // Searching does not change the document.
    enabledWhenReadOnly: !withReplace,
    ...(shortcut !== null ? { shortcut } : {}),
    popover: (context) => {
      const documentNode = context.toolbar.element.ownerDocument;
      ensureLexionPickerStyles(documentNode, "find-replace", lexionFindReplaceStyles);
      const run = (command: string, ...args: readonly unknown[]): boolean =>
        context.editor?.execute(command, ...args) ?? false;

      const state = editorState(context.editor);
      const current = state ? getFindState(state) : null;
      let initial = current?.query ?? "";
      if (state && !state.selection.empty) {
        const { $from, $to } = state.selection;
        const selected = state.doc.textBetween($from.pos, $to.pos);
        if ($from.sameParent($to) && selected.length <= maxInitialQuery) {
          initial = selected;
        }
      }

      const { form, actions } = createForm(documentNode);
      form.classList.add(lexionFindReplaceClassNames.form);
      const find = createField(documentNode, labels.find, "find", initial);
      find.input.type = "search";
      const replacement = withReplace
        ? createField(documentNode, labels.replace, "replace", "")
        : null;

      const checkbox = (label: string, name: string, checked: boolean) => {
        const wrapper = documentNode.createElement("label");
        wrapper.className = lexionFormClassNames.checkbox;
        const input = documentNode.createElement("input");
        input.type = "checkbox";
        input.name = name;
        input.checked = checked;
        wrapper.append(input, documentNode.createTextNode(` ${label}`));
        return { wrapper, input };
      };
      const caseSensitive = checkbox(
        labels.caseSensitive,
        "caseSensitive",
        current?.caseSensitive ?? false
      );
      const wholeWord = checkbox(labels.wholeWord, "wholeWord", current?.wholeWord ?? false);
      const toggles = documentNode.createElement("div");
      toggles.className = lexionFindReplaceClassNames.row;
      toggles.append(caseSensitive.wrapper, wholeWord.wrapper);

      const status = documentNode.createElement("p");
      status.className = lexionFindReplaceClassNames.status;
      status.setAttribute("role", "status");

      const previous = createButton(documentNode, labels.previous, "button");
      const next = createButton(documentNode, labels.next, "button", true);
      const replaceOne = withReplace
        ? createButton(documentNode, labels.replaceOne, "button")
        : null;
      const replaceAll = withReplace
        ? createButton(documentNode, labels.replaceAll, "button")
        : null;
      actions.append(previous, next, ...(replaceOne && replaceAll ? [replaceOne, replaceAll] : []));

      form.append(
        find.wrapper,
        ...(replacement ? [replacement.wrapper] : []),
        toggles,
        status,
        actions
      );

      const refresh = (): void => {
        const latest = editorState(context.editor);
        const search = latest ? getFindState(latest) : null;
        const total = search?.matches.length ?? 0;
        const hasQuery = find.input.value.length > 0;
        status.textContent =
          total > 0 && search
            ? labels.count
                .replace("{current}", String(Math.max(search.activeIndex, 0) + 1))
                .replace("{total}", String(total))
            : hasQuery
              ? labels.noResults
              : "";
        for (const button of [previous, next, replaceOne, replaceAll]) {
          if (button) {
            button.disabled = total === 0;
          }
        }
      };

      const search = (): void => {
        const findOptions: FindOptions = {
          caseSensitive: caseSensitive.input.checked,
          wholeWord: wholeWord.input.checked
        };
        run("find", find.input.value, findOptions);
        refresh();
      };
      const act =
        (command: string, ...args: readonly unknown[]) =>
        (): void => {
          run(command, ...args);
          refresh();
        };
      const stepNext = act("findNext");
      const stepPrevious = act("findPrevious");

      find.input.addEventListener("input", search);
      caseSensitive.input.addEventListener("change", search);
      wholeWord.input.addEventListener("change", search);
      find.input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          (event.shiftKey ? stepPrevious : stepNext)();
        }
      });
      previous.addEventListener("click", stepPrevious);
      next.addEventListener("click", stepNext);
      if (replacement && replaceOne && replaceAll) {
        const replaceCurrent = (): void => {
          run("replace", replacement.input.value);
          refresh();
        };
        replacement.input.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            replaceCurrent();
          }
        });
        replaceOne.addEventListener("click", replaceCurrent);
        replaceAll.addEventListener("click", () => {
          run("replaceAll", replacement.input.value);
          refresh();
        });
      }
      form.addEventListener("submit", (event) => event.preventDefault());

      search();
      find.input.select();

      return {
        element: form,
        label: labels.title,
        initialFocus: find.input,
        onClose: () => {
          run("clearFind");
        }
      };
    }
  };
};
