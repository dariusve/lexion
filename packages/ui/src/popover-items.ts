import { findMarkRange, getAttributes } from "@lexion-rte/core";
import {
  defaultAllowedLinkProtocols,
  isSafeImageSrc,
  isSafeLinkHref,
  starterKitCommandNames
} from "@lexion-rte/starter-kit";

import { resolveToolbarStateSource } from "./auto-state.js";
import { lexionToolbarIcons } from "./icons.js";
import type {
  LexionToolbarEditor,
  LexionToolbarItemInput,
  LexionToolbarItemState,
  LexionToolbarPopoverContext
} from "./types.js";

export const lexionFormClassNames = {
  form: "lexion-popover-form",
  field: "lexion-popover-form__field",
  input: "lexion-popover-form__input",
  error: "lexion-popover-form__error",
  actions: "lexion-popover-form__actions",
  button: "lexion-popover-form__button",
  primaryButton: "lexion-popover-form__button--primary",
  checkbox: "lexion-popover-form__checkbox"
} as const;

const schemePattern = /^([a-z][a-z0-9+.-]*):/i;
const emailPattern = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;
const hostPattern = /^[^\s/:?#.][^\s/:?#]*\.[^\s/:?#]+(?:[/:?#]|$)/;

export interface NormalizeLinkHrefOptions {
  /** Protocol added to addresses typed without one (`example.com`). Default `"https"`. */
  readonly defaultProtocol?: string;
  /** Allowed protocols. Default: the starter-kit `Link` defaults. */
  readonly protocols?: readonly string[];
}

/**
 * Turns what a user typed into a link target: trims it, adds `mailto:` to an e-mail address
 * and `defaultProtocol` to a host name without a protocol, and returns `null` when the result
 * is empty or not allowed (see `isSafeLinkHref`).
 */
export const normalizeLinkHref = (
  value: string,
  options: NormalizeLinkHrefOptions = {}
): string | null => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  let href = trimmed;
  if (!schemePattern.test(trimmed)) {
    if (emailPattern.test(trimmed)) {
      href = `mailto:${trimmed}`;
    } else if (hostPattern.test(trimmed)) {
      href = `${options.defaultProtocol ?? "https"}://${trimmed}`;
    }
  }
  return isSafeLinkHref(href, options.protocols ?? defaultAllowedLinkProtocols) ? href : null;
};

interface FieldElements {
  readonly wrapper: HTMLDivElement;
  readonly input: HTMLInputElement;
}

let fieldCount = 0;

export const createField = (
  documentNode: Document,
  label: string,
  name: string,
  value: string,
  extra: { readonly inputMode?: string; readonly placeholder?: string } = {}
): FieldElements => {
  fieldCount += 1;
  const id = `lexion-popover-field-${fieldCount}`;
  const wrapper = documentNode.createElement("div");
  wrapper.className = lexionFormClassNames.field;
  const labelElement = documentNode.createElement("label");
  labelElement.htmlFor = id;
  labelElement.textContent = label;
  const input = documentNode.createElement("input");
  input.id = id;
  input.name = name;
  input.type = "text";
  input.className = lexionFormClassNames.input;
  input.value = value;
  input.autocomplete = "off";
  input.spellcheck = false;
  if (extra.inputMode !== undefined) {
    input.inputMode = extra.inputMode;
  }
  if (extra.placeholder !== undefined) {
    input.placeholder = extra.placeholder;
  }
  wrapper.append(labelElement, input);
  return { wrapper, input };
};

/** A labelled `<select>`; an unknown `value` is added as an extra choice. */
export const createSelect = (
  documentNode: Document,
  label: string,
  name: string,
  value: string,
  choices: readonly (readonly [value: string, label: string])[]
) => {
  fieldCount += 1;
  const id = `lexion-popover-select-${fieldCount}`;
  const wrapper = documentNode.createElement("div");
  wrapper.className = lexionFormClassNames.field;
  const labelElement = documentNode.createElement("label");
  labelElement.htmlFor = id;
  labelElement.textContent = label;
  const select = documentNode.createElement("select");
  select.id = id;
  select.name = name;
  select.className = lexionFormClassNames.input;
  for (const [optionValue, optionLabel] of choices) {
    const option = documentNode.createElement("option");
    option.value = optionValue;
    option.textContent = optionLabel;
    select.appendChild(option);
  }
  // An unknown stored value stays selectable, so opening and saving never changes it.
  if (!choices.some(([optionValue]) => optionValue === value)) {
    const option = documentNode.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  }
  select.value = value;
  wrapper.append(labelElement, select);
  return { wrapper, select };
};

export const createButton = (
  documentNode: Document,
  label: string,
  type: "submit" | "button",
  primary = false
): HTMLButtonElement => {
  const button = documentNode.createElement("button");
  button.type = type;
  button.textContent = label;
  button.className = primary
    ? `${lexionFormClassNames.button} ${lexionFormClassNames.primaryButton}`
    : lexionFormClassNames.button;
  return button;
};

/** A form with an error line wired to its first input (`aria-describedby`, `aria-invalid`). */
export const createForm = (documentNode: Document) => {
  const form = documentNode.createElement("form");
  form.className = lexionFormClassNames.form;
  form.noValidate = true;
  fieldCount += 1;
  const error = documentNode.createElement("p");
  error.id = `lexion-popover-error-${fieldCount}`;
  error.className = lexionFormClassNames.error;
  error.setAttribute("role", "alert");
  error.hidden = true;
  const actions = documentNode.createElement("div");
  actions.className = lexionFormClassNames.actions;
  const showError = (input: HTMLInputElement, message: string | null): void => {
    error.textContent = message ?? "";
    error.hidden = message === null;
    if (message === null) {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
    } else {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", error.id);
      input.focus();
    }
  };
  return { form, error, actions, showError };
};

export const editorState = (editor: LexionToolbarEditor | null) =>
  resolveToolbarStateSource(editor)?.state ?? editor?.state ?? null;

/** Runs a command, then closes the popover and gives focus back to the editor. */
export const runAndClose = (
  context: LexionToolbarPopoverContext,
  command: string,
  ...args: readonly unknown[]
): boolean => {
  const executed = context.editor?.execute(command, ...args) ?? false;
  if (executed) {
    context.close({ returnFocus: false });
    context.editor?.focus?.();
  }
  return executed;
};

export interface LinkPopoverLabels {
  readonly title: string;
  readonly url: string;
  readonly text: string;
  readonly save: string;
  readonly cancel: string;
  readonly remove: string;
  readonly open: string;
  readonly emptyUrl: string;
  readonly unsafeUrl: string;
  readonly failed: string;
}

export const defaultLinkPopoverLabels: LinkPopoverLabels = {
  title: "Link",
  url: "Link URL",
  text: "Text to display",
  save: "Save",
  cancel: "Cancel",
  remove: "Remove link",
  open: "Open link",
  emptyUrl: "Enter a link URL.",
  unsafeUrl: "This kind of link is not allowed.",
  failed: "The link could not be added here."
};

export interface LinkToolbarItemOptions extends NormalizeLinkHrefOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Keyboard shortcut that opens the popover. Default `"Mod-k"`; `null` for none. */
  readonly shortcut?: string | null;
  readonly labels?: Partial<LinkPopoverLabels>;
  /** Name of the link mark. Default `"link"`. */
  readonly markName?: string;
}

/** The link at the selection: its `href` and `title`, or `null`. */
const linkAtSelection = (
  context: LexionToolbarPopoverContext,
  markName: string
): { readonly href: string; readonly title: string | null } | null => {
  const state = editorState(context.editor);
  const markType = state?.schema.marks[markName];
  if (!state || !markType) {
    return null;
  }
  const { empty, $from } = state.selection;
  let attrs: Record<string, unknown>;
  if (empty) {
    // The same link `setLink` and `unsetLink` act on: the one touching the cursor.
    const range = findMarkRange($from, markType);
    const mark = range ? markType.isInSet(state.doc.nodeAt(range.from)?.marks ?? []) : undefined;
    if (!mark) {
      return null;
    }
    attrs = mark.attrs;
  } else {
    attrs = getAttributes(state, markName);
  }
  const href = attrs["href"];
  if (typeof href !== "string") {
    return null;
  }
  const title = attrs["title"];
  return { href, title: typeof title === "string" ? title : null };
};

/**
 * A "Link" button that opens a popover to add, edit, open or remove the link at the selection
 * (`Mod-k` by default). A cursor outside a link asks for the text too and inserts it
 * (`insertLink`); a selection is linked, and a cursor in a link edits the whole link
 * (`setLink`). Typed addresses get `defaultProtocol` (`example.com`) or `mailto:`
 * (`name@example.com`), and links outside `protocols` are refused with a message.
 */
export const createLinkToolbarItem = (
  options: LinkToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels = { ...defaultLinkPopoverLabels, ...(options.labels ?? {}) };
  const markName = options.markName ?? "link";
  const shortcut = options.shortcut === undefined ? "Mod-k" : options.shortcut;
  return {
    id: options.id ?? "link",
    iconClass: lexionToolbarIcons.link,
    title: labels.title,
    ...(options.withLabel === false ? {} : { label: labels.title }),
    state: options.state ?? "enabled",
    ...(shortcut !== null ? { shortcut } : {}),
    popover: (context) => {
      const documentNode = context.toolbar.element.ownerDocument;
      const current = linkAtSelection(context, markName);
      const state = editorState(context.editor);
      const needsText = current === null && (state?.selection.empty ?? false);

      const { form, error, actions, showError } = createForm(documentNode);
      const url = createField(documentNode, labels.url, "href", current?.href ?? "", {
        inputMode: "url",
        placeholder: "https://"
      });
      const text = needsText ? createField(documentNode, labels.text, "text", "") : null;
      form.append(url.wrapper, ...(text ? [text.wrapper] : []), error, actions);

      actions.appendChild(createButton(documentNode, labels.save, "submit", true));
      if (current !== null) {
        const open = createButton(documentNode, labels.open, "button");
        const safe = isSafeLinkHref(current.href, options.protocols ?? defaultAllowedLinkProtocols);
        open.disabled = !safe;
        open.addEventListener("click", () => {
          if (safe) {
            documentNode.defaultView?.open(current.href, "_blank", "noopener,noreferrer");
          }
        });
        const remove = createButton(documentNode, labels.remove, "button");
        remove.addEventListener("click", () => {
          if (!runAndClose(context, starterKitCommandNames.unsetLink)) {
            showError(url.input, labels.failed);
          }
        });
        actions.append(open, remove);
      }
      const cancel = createButton(documentNode, labels.cancel, "button");
      cancel.addEventListener("click", () => context.close());
      actions.appendChild(cancel);

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (url.input.value.trim().length === 0) {
          showError(url.input, labels.emptyUrl);
          return;
        }
        const href = normalizeLinkHref(url.input.value, options);
        if (href === null) {
          showError(url.input, labels.unsafeUrl);
          return;
        }
        showError(url.input, null);
        const attributes = { href, ...(current?.title ? { title: current.title } : {}) };
        const done = needsText
          ? runAndClose(context, starterKitCommandNames.insertLink, {
              ...attributes,
              ...(text && text.input.value.length > 0 ? { text: text.input.value } : {})
            })
          : runAndClose(context, starterKitCommandNames.setLink, attributes);
        if (!done) {
          showError(url.input, labels.failed);
        }
      });

      return { element: form, label: labels.title, initialFocus: url.input };
    }
  };
};

export interface ImageUrlPopoverLabels {
  readonly title: string;
  readonly url: string;
  readonly alt: string;
  readonly insert: string;
  readonly cancel: string;
  readonly emptyUrl: string;
  readonly unsafeUrl: string;
  readonly failed: string;
}

export const defaultImageUrlPopoverLabels: ImageUrlPopoverLabels = {
  title: "Insert image from URL",
  url: "Image URL",
  alt: "Text alternative",
  insert: "Insert",
  cancel: "Cancel",
  emptyUrl: "Enter an image URL.",
  unsafeUrl: "Only http and https image addresses are allowed.",
  failed: "The image could not be inserted here."
};

export interface ImageUrlToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Command that inserts the image, called with `{ src, alt }`. Default `"setImage"`. */
  readonly command?: string;
  readonly labels?: Partial<ImageUrlPopoverLabels>;
}

/**
 * An "Insert image" button that opens a popover asking for an image URL and a text
 * alternative. Only `http:`, `https:` and relative URLs are accepted (never `javascript:` or
 * `data:`), checked with `isSafeImageSrc` before the command runs; the `Image` extension
 * checks again.
 */
export const createImageUrlToolbarItem = (
  options: ImageUrlToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const labels = { ...defaultImageUrlPopoverLabels, ...(options.labels ?? {}) };
  const command = options.command ?? "setImage";
  return {
    id: options.id ?? "image-url",
    iconClass: lexionToolbarIcons.imageAdd,
    title: labels.title,
    ...(options.withLabel === false ? {} : { label: labels.title }),
    state: options.state ?? "enabled",
    popover: (context) => {
      const documentNode = context.toolbar.element.ownerDocument;
      const { form, error, actions, showError } = createForm(documentNode);
      const url = createField(documentNode, labels.url, "src", "", {
        inputMode: "url",
        placeholder: "https://"
      });
      const alt = createField(documentNode, labels.alt, "alt", "");
      form.append(url.wrapper, alt.wrapper, error, actions);
      const cancel = createButton(documentNode, labels.cancel, "button");
      cancel.addEventListener("click", () => context.close());
      actions.append(createButton(documentNode, labels.insert, "submit", true), cancel);

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const src = url.input.value.trim();
        if (src.length === 0) {
          showError(url.input, labels.emptyUrl);
          return;
        }
        if (!isSafeImageSrc(src)) {
          showError(url.input, labels.unsafeUrl);
          return;
        }
        showError(url.input, null);
        const altText = alt.input.value.trim();
        if (!runAndClose(context, command, { src, ...(altText ? { alt: altText } : {}) })) {
          showError(url.input, labels.failed);
        }
      });

      return { element: form, label: labels.title, initialFocus: url.input };
    }
  };
};

export const lexionPopoverFormStyles = `
.${lexionFormClassNames.form} {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
}

.${lexionFormClassNames.field} {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.${lexionFormClassNames.field} label {
  font-size: 12px;
  font-weight: 600;
}

.${lexionFormClassNames.input} {
  font: inherit;
  padding: 5px 7px;
  border: 1px solid #c6cfda;
  background: #ffffff;
  color: inherit;
}

.${lexionFormClassNames.input}[aria-invalid="true"] {
  border-color: #b91c1c;
}

.${lexionFormClassNames.error} {
  margin: 0;
  font-size: 12px;
  color: #b91c1c;
}

.${lexionFormClassNames.actions} {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.${lexionFormClassNames.button} {
  font: inherit;
  font-size: 12px;
  padding: 5px 10px;
  border: 1px solid #c6cfda;
  background: #ffffff;
  color: inherit;
  cursor: pointer;
}

.${lexionFormClassNames.button}:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.${lexionFormClassNames.primaryButton} {
  border-color: #1d4ed8;
  background: #1d4ed8;
  color: #ffffff;
}

.${lexionFormClassNames.button}:focus-visible,
.${lexionFormClassNames.input}:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 1px;
}
`;
