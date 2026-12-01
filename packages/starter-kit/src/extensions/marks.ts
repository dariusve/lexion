import { toggleMark } from "prosemirror-commands";
import type { MarkSpec } from "prosemirror-model";
import { schema as basicSchema } from "prosemirror-schema-basic";
import { Mark, type CommandMap } from "@lexion-rte/core";

import { starterKitCommandNames } from "../command-names.js";
import {
  getMarkType,
  shortcutPlugins,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { findMarkRange } from "../helpers.js";
import {
  createLinkMarkSpec,
  defaultAllowedLinkProtocols,
  isSafeLinkHref,
  linkMarkSpec
} from "../link.js";
import type { LinkAttributes } from "../types.js";

const basicMarkSpec = (name: string): MarkSpec => {
  const spec = basicSchema.spec.marks.get(name);
  if (!spec) {
    throw new Error(`Missing base mark spec: ${name}`);
  }
  return spec;
};

/** Default mark specs used by the starter-kit mark extensions. */
export const starterKitMarkSpecs = {
  link: linkMarkSpec,
  em: basicMarkSpec("em"),
  strong: basicMarkSpec("strong"),
  code: basicMarkSpec("code"),
  strike: {
    parseDOM: [
      { tag: "s" },
      { tag: "del" },
      { tag: "strike" },
      { style: "text-decoration=line-through" }
    ],
    toDOM: () => ["s", 0]
  } satisfies MarkSpec as MarkSpec,
  underline: {
    parseDOM: [{ tag: "u" }, { style: "text-decoration=underline" }],
    toDOM: () => ["u", 0]
  } satisfies MarkSpec as MarkSpec
} as const;

/** A mark with a toggle command and a keyboard shortcut. */
const createToggleMark = (
  name: keyof typeof starterKitMarkSpecs,
  command: string,
  shortcut: string
) =>
  Mark.create<HTMLAttributesOptions>({
    name,
    addOptions: () => ({ HTMLAttributes: {} }),
    spec: ({ options }) => withHTMLAttributes(starterKitMarkSpecs[name], options.HTMLAttributes),
    addCommands: ({ name: markName }): CommandMap => ({
      [command]: (context) =>
        toggleMark(getMarkType(markName, context.schema))(context.state, context.dispatch)
    }),
    addEditorPlugins: ({ name: markName, schema }) =>
      shortcutPlugins({ [shortcut]: toggleMark(getMarkType(markName, schema)) })
  });

export const Italic = createToggleMark("em", starterKitCommandNames.toggleItalic, "Mod-i");
export const Bold = createToggleMark("strong", starterKitCommandNames.toggleBold, "Mod-b");
export const Code = createToggleMark("code", starterKitCommandNames.toggleCode, "Mod-e");
export const Strike = createToggleMark(
  "strike",
  starterKitCommandNames.toggleStrike,
  "Shift-Mod-s"
);
export const Underline = createToggleMark(
  "underline",
  starterKitCommandNames.toggleUnderline,
  "Mod-u"
);

const asLinkAttributes = (value: unknown): LinkAttributes | null => {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const candidate = value as Record<string, unknown>;
  if (typeof candidate["href"] !== "string" || candidate["href"].length === 0) {
    return null;
  }

  const titleValue = candidate["title"];
  if (titleValue !== undefined && titleValue !== null && typeof titleValue !== "string") {
    return null;
  }

  return {
    href: candidate["href"],
    title: (titleValue as string | null | undefined) ?? null
  };
};

export interface LinkOptions extends HTMLAttributesOptions {
  /** Protocols allowed in `href` when parsing, rendering and in `setLink`. */
  readonly protocols: readonly string[];
}

export const Link = Mark.create<LinkOptions>({
  name: "link",
  addOptions: () => ({ protocols: defaultAllowedLinkProtocols, HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      options.protocols === defaultAllowedLinkProtocols
        ? linkMarkSpec
        : createLinkMarkSpec(options.protocols),
      options.HTMLAttributes
    ),
  addCommands: ({ name, options }) => ({
    [starterKitCommandNames.setLink]: (context, linkValue) => {
      const link = getMarkType(name, context.schema);
      const attributes = asLinkAttributes(linkValue);
      if (
        !attributes ||
        !isSafeLinkHref(attributes.href, options.protocols) ||
        context.state.selection.empty
      ) {
        return false;
      }

      if (context.dispatch) {
        const { from, to } = context.state.selection;
        const transaction = context.state.tr
          .removeMark(from, to, link)
          .addMark(from, to, link.create(attributes));
        context.dispatch(transaction.scrollIntoView());
      }
      return true;
    },

    [starterKitCommandNames.unsetLink]: (context) => {
      const link = getMarkType(name, context.schema);
      const { empty, from, to, $from } = context.state.selection;
      const range = empty
        ? findMarkRange($from, link)
        : context.state.doc.rangeHasMark(from, to, link)
          ? { from, to }
          : null;
      if (!range) {
        return false;
      }

      context.dispatch?.(context.state.tr.removeMark(range.from, range.to, link).scrollIntoView());
      return true;
    }
  })
});
