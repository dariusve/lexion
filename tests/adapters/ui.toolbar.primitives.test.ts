import { afterEach, describe, expect, test, vi } from "vitest";
import { TextSelection } from "prosemirror-state";

import { LexionEditor, type JSONDocument } from "@lexion-rte/core";
import { starterKitCommandNames as cmd, starterKitExtension } from "@lexion-rte/starter-kit";
import {
  createLexionToolbar,
  createPopover,
  lexionToolbarAppearance,
  lexionToolbarIcons,
  type LexionToolbar,
  type LexionToolbarItemInput
} from "@lexion-rte/ui";
import { lexionToolbarSvgIcons } from "@lexion-rte/ui/svg-icons";

const headingThenParagraph: JSONDocument = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
    { type: "paragraph", content: [{ type: "text", text: "Body" }] }
  ]
};

const button = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.itemIdAttribute}="${id}"]`
  );
  if (!element) {
    throw new Error(`Missing toolbar button: ${id}`);
  }
  return element;
};

const option = (host: HTMLElement, id: string): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>(
    `button[${lexionToolbarAppearance.dropdownOptionIdAttribute}="${id}"]`
  );
  if (!element) {
    throw new Error(`Missing dropdown option: ${id}`);
  }
  return element;
};

const keyboardClick = (element: HTMLElement): void => {
  // Enter or Space on a button dispatches a click with `detail: 0`.
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
};

const pointerDown = (element: Element): void => {
  element.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
};

const key = (element: Element, keyName: string, init: KeyboardEventInit = {}): void => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, ...init }));
};

const toolbars: LexionToolbar[] = [];
const mount = (options: Omit<Parameters<typeof createLexionToolbar>[0], "element">) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const toolbar = createLexionToolbar({ element: host, ...options });
  toolbars.push(toolbar);
  return { host, toolbar };
};

afterEach(() => {
  toolbars.splice(0).forEach((toolbar) => toolbar.destroy());
  document.body.innerHTML = "";
});

const linkPopoverItem = (onClose?: () => void): LexionToolbarItemInput => ({
  id: "link",
  iconClass: lexionToolbarIcons.link,
  title: "Link",
  popover: ({ close }) => {
    const form = document.createElement("form");
    const input = document.createElement("input");
    input.name = "href";
    const apply = document.createElement("button");
    apply.type = "button";
    apply.textContent = "Apply";
    apply.addEventListener("click", () => close());
    form.append(input, apply);
    return { element: form, label: "Edit link", ...(onClose ? { onClose } : {}) };
  }
});

describe("toolbar read-only", () => {
  test("disables every item except enabledWhenReadOnly, and restores them", () => {
    const execute = vi.fn(() => true);
    const { host, toolbar } = mount({
      editor: { execute },
      readOnly: true,
      items: [
        { id: "bold", iconClass: lexionToolbarIcons.bold, command: "toggleBold" },
        {
          id: "save",
          iconClass: lexionToolbarIcons.save,
          command: "save",
          enabledWhenReadOnly: true
        },
        {
          id: "table",
          iconClass: lexionToolbarIcons.table,
          items: [{ id: "insert", iconClass: lexionToolbarIcons.insertTable, label: "Insert" }]
        }
      ]
    });

    expect(toolbar.isReadOnly).toBe(true);
    expect(toolbar.element.getAttribute("aria-disabled")).toBe("true");
    expect(toolbar.element.classList.contains(lexionToolbarAppearance.readOnlyClassName)).toBe(
      true
    );
    expect(button(host, "bold").disabled).toBe(true);
    expect(button(host, "table").disabled).toBe(true);
    expect(button(host, "save").disabled).toBe(false);
    // The configured state is unchanged.
    expect(toolbar.getItems().find((item) => item.id === "bold")?.state).toBe("enabled");

    button(host, "bold").click();
    expect(execute).not.toHaveBeenCalled();
    button(host, "save").click();
    expect(execute).toHaveBeenCalledWith("save");

    toolbar.setReadOnly(false);
    expect(toolbar.element.hasAttribute("aria-disabled")).toBe(false);
    expect(button(host, "bold").disabled).toBe(false);
    button(host, "bold").click();
    expect(execute).toHaveBeenCalledWith("toggleBold");
  });

  test("keeps items the caller disabled disabled after leaving read-only", () => {
    const { host, toolbar } = mount({
      editor: { execute: () => true },
      items: [
        { id: "bold", iconClass: lexionToolbarIcons.bold, command: "toggleBold", state: "disabled" }
      ]
    });
    toolbar.setReadOnly(true);
    toolbar.setReadOnly(false);
    expect(button(host, "bold").disabled).toBe(true);
  });

  test("closes an open popover when the toolbar becomes read-only", () => {
    const { host, toolbar } = mount({
      editor: { execute: () => true },
      items: [linkPopoverItem()]
    });
    button(host, "link").click();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    toolbar.setReadOnly(true);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(toolbar.openPopoverId).toBeNull();
  });
});

describe("toolbar pressed badge", () => {
  const items: LexionToolbarItemInput[] = [
    { id: "bold", iconClass: lexionToolbarIcons.bold, command: "toggleBold", active: true },
    { id: "italic", iconClass: lexionToolbarIcons.italic, command: "toggleItalic", active: false }
  ];
  const badge = (element: HTMLElement) =>
    element.querySelector(`.${lexionToolbarAppearance.badgeClassName}`);

  test("is off by default", () => {
    const { host } = mount({ items });
    expect(button(host, "bold").getAttribute("aria-pressed")).toBe("true");
    expect(badge(button(host, "bold"))).toBeNull();
  });

  test("shows ON on pressed buttons only, hidden from assistive technology", () => {
    const { host } = mount({ items, pressedBadge: true });
    const shown = badge(button(host, "bold"));
    expect(shown?.textContent).toBe("ON");
    expect(shown?.getAttribute("aria-hidden")).toBe("true");
    expect(badge(button(host, "italic"))).toBeNull();
  });

  test("accepts custom text", () => {
    const { host } = mount({ items, pressedBadge: "AN" });
    expect(badge(button(host, "bold"))?.textContent).toBe("AN");
  });
});

describe("toolbar icons", () => {
  test("every built-in icon has an inline SVG path", () => {
    for (const iconClass of Object.values(lexionToolbarIcons)) {
      expect(lexionToolbarSvgIcons[iconClass], iconClass).toMatch(
        /^M[\d.\sMLHVCSQTAZmlhvcsqtaz-]+$/
      );
    }
  });

  test("draws inline SVG for classes in svgIcons and the font icon otherwise", () => {
    const { host } = mount({
      svgIcons: lexionToolbarSvgIcons,
      items: [
        { id: "bold", iconClass: lexionToolbarIcons.bold, command: "toggleBold" },
        { id: "custom", iconClass: "ri-star-line", command: "star" }
      ]
    });
    const svg = button(host, "bold").querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg?.querySelector("path")?.getAttribute("d")).toBe(
      lexionToolbarSvgIcons[lexionToolbarIcons.bold]
    );
    expect(button(host, "custom").querySelector("i.ri-star-line")).not.toBeNull();
  });

  test("dropdown carets are icons, not text", () => {
    const { host } = mount({
      items: [
        {
          id: "table",
          iconClass: lexionToolbarIcons.table,
          items: [{ id: "insert", iconClass: lexionToolbarIcons.insertTable, label: "Insert" }]
        }
      ]
    });
    const caret = button(host, "table").querySelector(
      `.${lexionToolbarAppearance.dropdownCaretClassName}`
    );
    expect(caret?.classList.contains(lexionToolbarIcons.dropdownCaret)).toBe(true);
    expect(caret?.getAttribute("aria-hidden")).toBe("true");
    expect(caret?.textContent).toBe("");
  });
});

describe("toolbar dropdown accessibility", () => {
  const items: LexionToolbarItemInput[] = [
    {
      id: "table",
      iconClass: lexionToolbarIcons.table,
      title: "Table",
      items: [
        { id: "first", iconClass: lexionToolbarIcons.insertTable, label: "First" },
        { id: "second", iconClass: lexionToolbarIcons.deleteRow, label: "Second" },
        { id: "last", iconClass: lexionToolbarIcons.deleteTable, label: "Last" }
      ]
    }
  ];

  test("the trigger controls its menu", () => {
    const { host } = mount({ items });
    const trigger = button(host, "table");
    const menuId = trigger.getAttribute("aria-controls");
    expect(menuId).toBeTruthy();
    expect(host.querySelector(`#${menuId}`)?.getAttribute("role")).toBe("menu");
  });

  test("Enter or Space opens the menu and focuses its first option", () => {
    const { host } = mount({ items });
    const trigger = button(host, "table");
    trigger.focus();
    keyboardClick(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(option(host, "first"));
  });

  test("a pointer click opens the menu without moving focus", () => {
    const { host } = mount({ items });
    const trigger = button(host, "table");
    trigger.focus();
    trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(trigger);
  });

  test("ArrowUp opens the menu on its last option; Escape returns to the trigger", () => {
    const { host } = mount({ items });
    const trigger = button(host, "table");
    trigger.focus();
    key(trigger, "ArrowUp");
    expect(document.activeElement).toBe(option(host, "last"));
    key(option(host, "last"), "Escape");
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("toolbar dropdown checked options", () => {
  const blockFormat: LexionToolbarItemInput = {
    id: "block-format",
    iconClass: lexionToolbarIcons.paragraph,
    label: "Block format",
    showActiveLabel: true,
    items: [
      {
        id: "paragraph",
        iconClass: lexionToolbarIcons.paragraph,
        label: "Paragraph",
        command: cmd.setParagraph
      },
      {
        id: "heading-1",
        iconClass: lexionToolbarIcons.heading1,
        label: "Heading 1",
        command: cmd.toggleHeading,
        args: [1]
      }
    ]
  };

  test("marks the option matching the selection and shows it on the trigger", () => {
    const editor = new LexionEditor({
      doc: headingThenParagraph,
      extensions: [starterKitExtension]
    });
    const { host } = mount({ editor, items: [blockFormat] });
    const place = (position: number) =>
      editor.dispatchTransaction(
        editor.state.tr.setSelection(TextSelection.create(editor.state.doc, position))
      );

    place(2);
    expect(option(host, "heading-1").getAttribute("role")).toBe("menuitemradio");
    expect(option(host, "heading-1").getAttribute("aria-checked")).toBe("true");
    expect(option(host, "paragraph").getAttribute("aria-checked")).toBe("false");
    const trigger = button(host, "block-format");
    expect(trigger.querySelector(`.${lexionToolbarAppearance.labelClassName}`)?.textContent).toBe(
      "Heading 1"
    );
    expect(trigger.getAttribute("aria-label")).toBe("Block format: Heading 1");

    place(10);
    expect(option(host, "paragraph").getAttribute("aria-checked")).toBe("true");
    expect(trigger.isConnected).toBe(false);
    expect(
      button(host, "block-format").querySelector(`.${lexionToolbarAppearance.labelClassName}`)
        ?.textContent
    ).toBe("Paragraph");
    editor.destroy();
  });

  test("activeLabel shows a computed label when no option is checked", () => {
    const editor = new LexionEditor({
      doc: headingThenParagraph,
      extensions: [starterKitExtension]
    });
    const level = (state: typeof editor.state): string | null => {
      const parent = state.selection.$from.parent;
      return parent.type.name === "heading" ? `Level ${String(parent.attrs["level"])}` : null;
    };
    const item: LexionToolbarItemInput = {
      id: "levels",
      iconClass: lexionToolbarIcons.paragraph,
      label: "Levels",
      showActiveLabel: true,
      activeLabel: level,
      items: [
        // Never checked: only the computed label applies.
        {
          id: "h2",
          iconClass: lexionToolbarIcons.heading2,
          label: "Heading 2",
          command: cmd.toggleHeading,
          args: [2],
          isActive: () => false
        }
      ]
    };
    const { host, toolbar } = mount({ editor, items: [item] });
    const place = (position: number) =>
      editor.dispatchTransaction(
        editor.state.tr.setSelection(TextSelection.create(editor.state.doc, position))
      );
    const shown = () =>
      button(host, "levels").querySelector(`.${lexionToolbarAppearance.labelClassName}`)
        ?.textContent;

    place(2);
    expect(shown()).toBe("Level 1");
    expect(button(host, "levels").getAttribute("aria-label")).toBe("Levels: Level 1");

    // `null`: the item's own label.
    place(10);
    expect(shown()).toBe("Levels");
    expect(button(host, "levels").getAttribute("aria-label")).toBe("Levels");

    // Removed with `update`.
    place(2);
    expect(shown()).toBe("Level 1");
    toolbar.updateItem("levels", { activeLabel: null });
    place(3);
    expect(shown()).toBe("Levels");
    editor.destroy();
  });

  test("options without a checked state stay plain menu items", () => {
    const { host } = mount({
      items: [
        {
          id: "menu",
          iconClass: lexionToolbarIcons.table,
          items: [{ id: "a", iconClass: lexionToolbarIcons.insertTable, label: "A", command: "x" }]
        }
      ]
    });
    expect(option(host, "a").getAttribute("role")).toBe("menuitem");
    expect(option(host, "a").hasAttribute("aria-checked")).toBe(false);
  });
});

describe("toolbar popovers", () => {
  test("opens a labelled dialog, focuses its first field, and closes with Escape", () => {
    const onClose = vi.fn();
    const { host, toolbar } = mount({
      editor: { execute: () => true },
      items: [linkPopoverItem(onClose)]
    });
    const trigger = button(host, "link");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.hasAttribute("aria-pressed")).toBe(false);

    trigger.click();
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.getAttribute("aria-label")).toBe("Edit link");
    expect(toolbar.openPopoverId).toBe("link");
    const openTrigger = button(host, "link");
    expect(openTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(openTrigger.getAttribute("aria-controls")).toBe(dialog?.id);
    expect(document.activeElement).toBe(dialog?.querySelector("input"));

    key(document.activeElement as Element, "Escape");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(onClose).toHaveBeenCalledWith("escape");
    expect(document.activeElement).toBe(button(host, "link"));
    expect(button(host, "link").getAttribute("aria-expanded")).toBe("false");
    expect(button(host, "link").hasAttribute("aria-controls")).toBe(false);
  });

  test("the factory's close() closes it; clicking the button again toggles it", () => {
    const { host, toolbar } = mount({
      editor: { execute: () => true },
      items: [linkPopoverItem()]
    });
    button(host, "link").click();
    document.querySelector<HTMLButtonElement>('[role="dialog"] button')?.click();
    expect(toolbar.openPopoverId).toBeNull();

    button(host, "link").click();
    expect(toolbar.openPopoverId).toBe("link");
    button(host, "link").click();
    expect(toolbar.openPopoverId).toBeNull();
  });

  test("a pointer down outside closes it without moving focus", () => {
    const onClose = vi.fn();
    const { host, toolbar } = mount({
      editor: { execute: () => true },
      items: [linkPopoverItem(onClose)]
    });
    const outside = document.createElement("button");
    document.body.appendChild(outside);
    button(host, "link").click();
    pointerDown(document.querySelector('[role="dialog"] input') as Element);
    expect(toolbar.openPopoverId).toBe("link");

    pointerDown(outside);
    expect(toolbar.openPopoverId).toBeNull();
    expect(onClose).toHaveBeenCalledWith("outside");
  });

  test("stays open across editor updates and closes when its item becomes unusable", () => {
    const editor = new LexionEditor({
      doc: headingThenParagraph,
      extensions: [starterKitExtension]
    });
    const { host, toolbar } = mount({
      editor,
      items: [{ ...linkPopoverItem(), command: cmd.setLink, args: [{ href: "https://x.test" }] }]
    });
    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 4))
    );
    button(host, "link").click();
    expect(toolbar.openPopoverId).toBe("link");

    editor.dispatchTransaction(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2, 5))
    );
    expect(toolbar.openPopoverId).toBe("link");
    expect(button(host, "link").getAttribute("aria-expanded")).toBe("true");

    toolbar.disableItem("link");
    expect(toolbar.openPopoverId).toBeNull();
    editor.destroy();
  });

  test("the popover item does not run its command when clicked", () => {
    const execute = vi.fn(() => true);
    const { host } = mount({
      editor: { execute },
      items: [{ ...linkPopoverItem(), command: "setLink" }]
    });
    button(host, "link").click();
    expect(execute).not.toHaveBeenCalled();
  });
});

describe("LexionPopover", () => {
  test("keeps Tab inside the popover", () => {
    const anchor = document.createElement("button");
    document.body.appendChild(anchor);
    const content = document.createElement("div");
    const first = document.createElement("input");
    const last = document.createElement("button");
    content.append(first, last);
    const popover = createPopover({ anchor, content, label: "Test" });

    popover.open();
    expect(anchor.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(first);
    last.focus();
    key(last, "Tab");
    expect(document.activeElement).toBe(first);
    key(first, "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(last);

    popover.close();
    expect(document.activeElement).toBe(anchor);
    popover.destroy();
    expect(anchor.hasAttribute("aria-haspopup")).toBe(false);
  });
});
