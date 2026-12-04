import { ensureLexionPickerStyles } from "./style-registry.js";
import { getAttributes, isActive } from "@lexion-rte/core";
import { starterKitCommandNames } from "@lexion-rte/starter-kit";

import { resolveToolbarStateSource } from "./auto-state.js";
import { lexionToolbarIcons } from "./icons.js";
import {
  createButton,
  createField,
  createForm,
  editorState,
  lexionFormClassNames,
  runAndClose
} from "./popover-items.js";
import type {
  LexionToolbarActiveCheck,
  LexionToolbarDropdownOptionInput,
  LexionToolbarItemInput,
  LexionToolbarItemState
} from "./types.js";

type EditorState = Parameters<LexionToolbarActiveCheck>[0];

/** A palette entry: the CSS color written to the document and its accessible name. */
export interface LexionColorOption {
  readonly color: string;
  readonly label: string;
}

/**
 * The default font color palette, in the common `hsl(0,75%,60%)` format (no spaces), so
 * picked colors match stored content.
 */
export const lexionColorPalette: readonly LexionColorOption[] = [
  { color: "hsl(0,0%,0%)", label: "Black" },
  { color: "hsl(0,0%,30%)", label: "Dim grey" },
  { color: "hsl(0,0%,60%)", label: "Grey" },
  { color: "hsl(0,0%,90%)", label: "Light grey" },
  { color: "hsl(0,0%,100%)", label: "White" },
  { color: "hsl(0,75%,60%)", label: "Red" },
  { color: "hsl(30,75%,60%)", label: "Orange" },
  { color: "hsl(60,75%,60%)", label: "Yellow" },
  { color: "hsl(90,75%,60%)", label: "Light green" },
  { color: "hsl(120,75%,60%)", label: "Green" },
  { color: "hsl(150,75%,60%)", label: "Aquamarine" },
  { color: "hsl(180,75%,60%)", label: "Turquoise" },
  { color: "hsl(210,75%,60%)", label: "Light blue" },
  { color: "hsl(240,75%,60%)", label: "Blue" },
  { color: "hsl(270,75%,60%)", label: "Purple" }
];

/** Compares colors ignoring case and spaces (`hsl(0, 75%, 60%)` equals `hsl(0,75%,60%)`). */
const sameColor = (a: unknown, b: unknown): boolean =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();

const textStyleValue = (state: EditorState, attribute: string): unknown =>
  getAttributes(state, "textStyle")[attribute] ?? null;

const hexColorPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export const lexionColorPickerClassNames = {
  picker: "lexion-color-picker",
  grid: "lexion-color-picker__grid",
  swatch: "lexion-color-picker__swatch",
  swatchSelected: "lexion-color-picker__swatch--selected"
} as const;

export interface ColorPickerLabels {
  readonly title: string;
  readonly colors: string;
  readonly remove: string;
  readonly custom: string;
  readonly apply: string;
  readonly invalidColor: string;
}

export const defaultTextColorLabels: ColorPickerLabels = {
  title: "Font Color",
  colors: "Font colors",
  remove: "Remove color",
  custom: "Custom color (#rrggbb)",
  apply: "Apply",
  invalidColor: "Enter a color such as #1d4ed8."
};

export const defaultBackgroundColorLabels: ColorPickerLabels = {
  title: "Font Background Color",
  colors: "Background colors",
  remove: "Remove color",
  custom: "Custom color (#rrggbb)",
  apply: "Apply",
  invalidColor: "Enter a color such as #fde68a."
};

export interface ColorToolbarItemOptions {
  /** Text color (`setColor`, default) or background (`setBackgroundColor`). */
  readonly type?: "color" | "backgroundColor";
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Palette. Default `lexionColorPalette`. */
  readonly colors?: readonly LexionColorOption[];
  /** Swatches per row. Default `5`. */
  readonly columns?: number;
  /** Offer a field for a hex color. Default `true`. */
  readonly customColor?: boolean;
  readonly labels?: Partial<ColorPickerLabels>;
}

/**
 * A font color (or, with `type: "backgroundColor"`, font background color) button whose
 * popover shows a palette, "Remove color" and an optional hex field. The current color is
 * marked with `aria-pressed`; arrow keys move between swatches. Needs the starter-kit
 * `TextStyle` with `Color` or `BackgroundColor`; the button is disabled without them.
 */
export const createColorToolbarItem = (
  options: ColorToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const background = options.type === "backgroundColor";
  const labels = {
    ...(background ? defaultBackgroundColorLabels : defaultTextColorLabels),
    ...(options.labels ?? {})
  };
  const attribute = background ? "backgroundColor" : "color";
  const setCommand = background ? "setBackgroundColor" : "setColor";
  const unsetCommand = background ? "unsetBackgroundColor" : "unsetColor";
  const colors = options.colors ?? lexionColorPalette;
  const columns = Math.max(1, Math.floor(options.columns ?? 5));
  return {
    id: options.id ?? (background ? "font-background-color" : "font-color"),
    iconClass: background ? lexionToolbarIcons.backgroundColor : lexionToolbarIcons.fontColor,
    title: labels.title,
    ...(options.withLabel === false ? {} : { label: labels.title }),
    state: options.state ?? "enabled",
    // Disabled when the extension is missing or the selection cannot take the style.
    command: unsetCommand,
    popover: (context) => {
      const documentNode = context.toolbar.element.ownerDocument;
      ensureLexionPickerStyles(documentNode, "color-picker", lexionColorPickerStyles);
      const state = editorState(context.editor);
      const current = state ? textStyleValue(state, attribute) : null;

      const picker = documentNode.createElement("div");
      picker.className = lexionColorPickerClassNames.picker;

      const remove = createButton(documentNode, labels.remove, "button");
      remove.addEventListener("click", () => runAndClose(context, unsetCommand));

      const grid = documentNode.createElement("div");
      grid.className = lexionColorPickerClassNames.grid;
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", labels.colors);
      grid.style.gridTemplateColumns = `repeat(${columns}, 24px)`;
      const swatches = colors.map((entry) => {
        const swatch = documentNode.createElement("button");
        swatch.type = "button";
        swatch.className = lexionColorPickerClassNames.swatch;
        swatch.setAttribute("aria-label", entry.label);
        swatch.title = entry.label;
        const selected = sameColor(entry.color, current);
        swatch.setAttribute("aria-pressed", selected ? "true" : "false");
        swatch.classList.toggle(lexionColorPickerClassNames.swatchSelected, selected);
        // A DOM style property, never markup: an invalid color is just ignored.
        swatch.style.backgroundColor = entry.color;
        swatch.tabIndex = -1;
        swatch.addEventListener("click", () => runAndClose(context, setCommand, entry.color));
        grid.appendChild(swatch);
        return swatch;
      });
      const initial =
        swatches.find((swatch) => swatch.getAttribute("aria-pressed") === "true") ?? swatches[0];
      if (initial) {
        initial.tabIndex = 0;
      }
      // Arrow keys move between swatches (one Tab stop for the whole grid).
      grid.addEventListener("keydown", (event) => {
        const index = swatches.indexOf(event.target as HTMLButtonElement);
        if (index < 0) {
          return;
        }
        const last = swatches.length - 1;
        const next =
          event.key === "ArrowRight"
            ? Math.min(last, index + 1)
            : event.key === "ArrowLeft"
              ? Math.max(0, index - 1)
              : event.key === "ArrowDown"
                ? Math.min(last, index + columns)
                : event.key === "ArrowUp"
                  ? Math.max(0, index - columns)
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? last
                      : null;
        if (next === null) {
          return;
        }
        event.preventDefault();
        swatches.forEach((swatch, position) => {
          swatch.tabIndex = position === next ? 0 : -1;
        });
        swatches[next]?.focus();
      });

      picker.append(remove, grid);

      if (options.customColor !== false) {
        const { form, error, actions, showError } = createForm(documentNode);
        const isCustom =
          typeof current === "string" && !colors.some((entry) => sameColor(entry.color, current));
        const field = createField(
          documentNode,
          labels.custom,
          "color",
          isCustom && hexColorPattern.test(current) ? current : "",
          { placeholder: "#000000" }
        );
        actions.appendChild(createButton(documentNode, labels.apply, "submit"));
        form.append(field.wrapper, error, actions);
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const value = field.input.value.trim();
          if (!hexColorPattern.test(value)) {
            showError(field.input, labels.invalidColor);
            return;
          }
          showError(field.input, null);
          runAndClose(context, setCommand, value.toLowerCase());
        });
        picker.appendChild(form);
      }

      return {
        element: picker,
        label: labels.title,
        ...(initial ? { initialFocus: initial } : {})
      };
    }
  };
};

/** A font size choice: the CSS value written to the document and its menu label. */
export interface LexionFontSizeOption {
  readonly value: string;
  readonly label: string;
}

/** The default numeric font sizes (around "Default"). */
export const defaultFontSizes: readonly LexionFontSizeOption[] = [
  { value: "9px", label: "9" },
  { value: "11px", label: "11" },
  { value: "13px", label: "13" },
  { value: "17px", label: "17" },
  { value: "19px", label: "19" },
  { value: "21px", label: "21" }
];

/** Font sizes in points, for content written in `pt` (pass as `sizes`). */
export const ptFontSizes: readonly LexionFontSizeOption[] = [8, 9, 10, 11, 12, 14, 16, 18, 24].map(
  (size) => ({ value: `${size}pt`, label: String(size) })
);

export interface FontSizeToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly withLabel?: boolean;
  /** Sizes after "Default". Default `defaultFontSizes`. */
  readonly sizes?: readonly LexionFontSizeOption[];
  readonly labels?: { readonly title?: string; readonly default?: string };
}

const optionId = (value: string): string => value.replace(/[^\w-]/g, "_");

/**
 * A "Font Size" dropdown: "Default" (`unsetFontSize`) and `sizes` (`setFontSize`). The size
 * at the selection is checked and shown on the trigger; a size that is not one of `sizes`
 * (for example from pasted or stored content) is shown as it is written (`13.5pt`). Needs
 * the starter-kit `TextStyle` with `FontSize`.
 */
export const createFontSizeToolbarItem = (
  options: FontSizeToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const title = options.labels?.title ?? "Font Size";
  const sizes = options.sizes ?? defaultFontSizes;
  const sizeAt = (state: EditorState): unknown => textStyleValue(state, "fontSize");
  return {
    id: options.id ?? "font-size",
    iconClass: lexionToolbarIcons.fontSize,
    title,
    ...(options.withLabel === false ? {} : { label: title }),
    state: options.state ?? "enabled",
    showActiveLabel: options.withLabel !== false,
    activeLabel: (state) => {
      const size = sizeAt(state);
      return typeof size === "string" && size.length > 0 ? size : null;
    },
    items: [
      {
        id: "default",
        iconClass: lexionToolbarIcons.fontSize,
        label: options.labels?.default ?? "Default",
        command: "unsetFontSize",
        isActive: (state) => sizeAt(state) === null
      },
      ...sizes.map((size): LexionToolbarDropdownOptionInput => ({
        id: `size-${optionId(size.value)}`,
        iconClass: lexionToolbarIcons.fontSize,
        label: size.label,
        command: "setFontSize",
        args: [size.value],
        isActive: (state) => sizeAt(state) === size.value
      }))
    ]
  };
};

/** A block format choice: a paragraph, or a heading level. */
export interface LexionBlockFormatOption {
  readonly type: "paragraph" | "heading";
  readonly level?: number;
  readonly label: string;
}

export const defaultBlockFormats: readonly LexionBlockFormatOption[] = [
  { type: "paragraph", label: "Paragraph" },
  { type: "heading", level: 1, label: "Heading 1" },
  { type: "heading", level: 2, label: "Heading 2" },
  { type: "heading", level: 3, label: "Heading 3" }
];

const headingIcons: Readonly<Record<number, string>> = {
  1: lexionToolbarIcons.heading1,
  2: lexionToolbarIcons.heading2,
  3: lexionToolbarIcons.heading3
};

export interface BlockFormatToolbarItemOptions {
  readonly id?: string;
  readonly state?: LexionToolbarItemState;
  readonly formats?: readonly LexionBlockFormatOption[];
  readonly labels?: { readonly title?: string };
}

/**
 * A "Block format" dropdown (Paragraph, Heading 1–3 by default) that shows the format at
 * the selection on its trigger. Choosing the current format changes nothing (it does not
 * toggle a heading back to a paragraph).
 */
export const createBlockFormatToolbarItem = (
  options: BlockFormatToolbarItemOptions = {}
): LexionToolbarItemInput => {
  const title = options.labels?.title ?? "Block format";
  const formats = options.formats ?? defaultBlockFormats;
  return {
    id: options.id ?? "block-format",
    iconClass: lexionToolbarIcons.paragraph,
    title,
    label: title,
    state: options.state ?? "enabled",
    showActiveLabel: true,
    items: formats.map((format): LexionToolbarDropdownOptionInput => {
      if (format.type === "paragraph") {
        return {
          id: "paragraph",
          iconClass: lexionToolbarIcons.paragraph,
          label: format.label,
          command: starterKitCommandNames.setParagraph,
          isActive: (state) => isActive(state, "paragraph")
        };
      }
      const level = format.level ?? 1;
      const check: LexionToolbarActiveCheck = (state) => isActive(state, "heading", { level });
      return {
        id: `heading-${level}`,
        iconClass: headingIcons[level] ?? lexionToolbarIcons.heading,
        label: format.label,
        command: starterKitCommandNames.toggleHeading,
        args: [level],
        isActive: check,
        // toggleHeading on the current level would turn it back into a paragraph.
        onClick: ({ editor }) => {
          const state = resolveToolbarStateSource(editor)?.state ?? editor?.state;
          return state && check(state, [level]) ? false : undefined;
        }
      };
    })
  };
};

export const lexionColorPickerStyles = `
.${lexionColorPickerClassNames.picker} {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.${lexionColorPickerClassNames.grid} {
  display: grid;
  gap: 4px;
}

.${lexionColorPickerClassNames.swatch} {
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid rgba(15, 23, 42, 0.25);
  cursor: pointer;
}

.${lexionColorPickerClassNames.swatchSelected} {
  outline: 2px solid #1d4ed8;
  outline-offset: 1px;
}

.${lexionColorPickerClassNames.swatch}:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}

.${lexionColorPickerClassNames.picker} .${lexionFormClassNames.form} {
  border-top: 1px solid #e2e8f0;
  padding-top: 8px;
}
`;
