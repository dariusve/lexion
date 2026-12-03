import { toggleMark } from "prosemirror-commands";
import type { MarkSpec, MarkType } from "prosemirror-model";
import { schema as basicSchema } from "prosemirror-schema-basic";
import { Plugin, PluginKey } from "prosemirror-state";
import {
  InputRule,
  Mark,
  markInputRule,
  markPasteRule,
  type CommandMap,
  type PasteRule
} from "@lexion-rte/core";

import { starterKitCommandNames } from "../command-names.js";
import {
  getMarkType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { findMarkRange } from "../helpers.js";
import {
  createLinkMarkSpec,
  defaultAllowedLinkProtocols,
  isSafeLinkHref,
  linkMarkSpec,
  matchUrl,
  urlPattern,
  urlToHref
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

/**
 * Markdown-like syntax per mark, as typing patterns (ending with `$`). The last capture group
 * is the marked text; lookbehinds keep the text before the opening delimiter. Paste rules
 * use the same patterns without `$`.
 */
export const markdownMarkPatterns = {
  strong: [/(?<=^|\s)\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, /(?<=^|\s)__([^_\s](?:[^_]*[^_\s])?)__$/],
  em: [/(?<=^|\s)\*([^*\s](?:[^*]*[^*\s])?)\*$/, /(?<=^|\s)_([^_\s](?:[^_]*[^_\s])?)_$/],
  code: [/(?<=^|[^`])`([^`]+)`$/],
  strike: [/(?<=^|\s)~~([^~\s](?:[^~]*[^~\s])?)~~$/],
  underline: []
} as const satisfies Record<string, readonly RegExp[]>;

const withoutEndAnchor = (pattern: RegExp): RegExp =>
  new RegExp(pattern.source.replace(/\$$/, ""), pattern.flags);

/** A mark with a toggle command, a keyboard shortcut and its Markdown syntax rules. */
const createToggleMark = <Options extends HTMLAttributesOptions = HTMLAttributesOptions>(
  name: keyof typeof markdownMarkPatterns,
  command: string,
  shortcut: string,
  custom?: {
    readonly options: () => Options;
    readonly spec: (options: Options) => MarkSpec;
  }
) =>
  Mark.create<Options>({
    name,
    addOptions: custom?.options ?? (() => ({ HTMLAttributes: {} }) as Options),
    spec: ({ options }) =>
      withHTMLAttributes(
        custom ? custom.spec(options) : starterKitMarkSpecs[name],
        options.HTMLAttributes
      ),
    addCommands: ({ name: markName }): CommandMap => ({
      [command]: (context) =>
        toggleMark(getMarkType(markName, context.schema))(context.state, context.dispatch)
    }),
    addKeyboardShortcuts: ({ name: markName, schema }) => ({
      [shortcut]: toggleMark(getMarkType(markName, schema))
    }),
    addInputRules: ({ name: markName }) =>
      markdownMarkPatterns[name].map((find) => markInputRule({ find, type: markName })),
    addPasteRules: ({ name: markName }) =>
      markdownMarkPatterns[name].map((find) =>
        markPasteRule({ find: withoutEndAnchor(find), type: markName })
      )
  });

export interface ItalicOptions extends HTMLAttributesOptions {
  /**
   * Element written for italic text: `"em"` (default) or `"i"`, as CKEditor 5 writes it.
   * Both are read either way. The mark is still called `em` in JSON.
   */
  readonly tag: "em" | "i";
}

/** Italic (`em` mark). `Italic.configure({ tag: "i" })` writes `<i>` instead of `<em>`. */
export const Italic = createToggleMark<ItalicOptions>(
  "em",
  starterKitCommandNames.toggleItalic,
  "Mod-i",
  {
    options: () => ({ tag: "em", HTMLAttributes: {} }),
    spec: (options) =>
      options.tag === "i"
        ? { ...starterKitMarkSpecs.em, toDOM: () => ["i", 0] }
        : starterKitMarkSpecs.em
  }
);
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
  /** Protocols allowed in `href` when parsing, rendering, linking and in `setLink`. */
  readonly protocols: readonly string[];
  /** Link a URL (`https://…`, `www.…`) when a space is typed after it. Default `true`. */
  readonly autolink: boolean;
  /**
   * Pasting a URL over selected text links the text; URLs inside pasted text become links.
   * Default `true`.
   */
  readonly linkOnPaste: boolean;
  /**
   * Open a link (new tab, `noopener`) when it is clicked: always, never, or only when the
   * view is read-only (default `"whenNotEditable"`).
   */
  readonly openOnClick: boolean | "whenNotEditable";
  /** Protocol for `www.` URLs. Default `"https"`. */
  readonly defaultProtocol: string;
}

/** A safe `href` for `url`, or `null`. */
const safeHref = (url: string, options: LinkOptions): string | null => {
  const href = urlToHref(url, options.defaultProtocol);
  return isSafeLinkHref(href, options.protocols) ? href : null;
};

/** Typing a space after a URL links it. */
const autolinkRule = (linkType: MarkType, options: LinkOptions): InputRule =>
  new InputRule(
    new RegExp(`(?<=^|\\s)(${urlPattern.source})\\s$`),
    (state, match, start, end, text) => {
      const url = matchUrl(match[1] ?? "");
      const href = url ? safeHref(url, options) : null;
      if (!url || !href) {
        return null;
      }
      const urlEnd = start + url.length;
      if (state.doc.rangeHasMark(start, urlEnd, linkType)) {
        return null;
      }
      // Returning a transaction keeps the typed space out, so insert it here.
      return state.tr.addMark(start, urlEnd, linkType.create({ href })).insertText(text, end);
    },
    { inCodeMark: false }
  );

/** URLs in pasted text become links (unless they already are). */
const urlPasteRule = (linkType: MarkType, options: LinkOptions): PasteRule => ({
  find: new RegExp(`(?<=^|\\s)${urlPattern.source}`),
  handler: ({ state, tr, match, range }) => {
    const url = matchUrl(match[0]);
    const href = url ? safeHref(url, options) : null;
    const to = url ? range.from + url.length : range.from;
    if (!url || !href || state.doc.rangeHasMark(range.from, to, linkType)) {
      return;
    }
    tr.addMark(range.from, to, linkType.create({ href }));
  }
});

interface ClickableWindow {
  open: (url: string, target: string, features: string) => unknown;
}

/** Pasting a URL over selected text, and opening links on click. */
const linkBehaviorPlugin = (linkType: MarkType, options: LinkOptions): Plugin =>
  new Plugin({
    key: new PluginKey("lexion-link-behavior"),
    props: {
      handlePaste: (view, _event, slice) => {
        const { state } = view;
        if (!options.linkOnPaste || state.selection.empty) {
          return false;
        }
        const pasted = slice.content.textBetween(0, slice.content.size, " ").trim();
        const url = matchUrl(pasted);
        const href = url === pasted ? safeHref(pasted, options) : null;
        if (!href) {
          return false;
        }
        const { from, to } = state.selection;
        view.dispatch(
          state.tr
            .removeMark(from, to, linkType)
            .addMark(from, to, linkType.create({ href }))
            .scrollIntoView()
        );
        return true;
      },
      handleClick: (view, pos, event) => {
        const mode = options.openOnClick;
        const button = (event as unknown as { button?: number }).button ?? 0;
        if (button !== 0 || mode === false || (mode === "whenNotEditable" && view.editable)) {
          return false;
        }
        const $pos = view.state.doc.resolve(pos);
        const mark =
          linkType.isInSet($pos.marks()) ??
          linkType.isInSet(view.state.doc.nodeAt(pos)?.marks ?? []);
        const href = mark?.attrs["href"];
        if (typeof href !== "string" || !isSafeLinkHref(href, options.protocols)) {
          return false;
        }
        const window = (
          view.dom as unknown as { ownerDocument: { defaultView: ClickableWindow | null } }
        ).ownerDocument.defaultView;
        window?.open(href, "_blank", "noopener,noreferrer");
        return true;
      }
    }
  });

export const Link = Mark.create<LinkOptions>({
  name: "link",
  addOptions: () => ({
    protocols: defaultAllowedLinkProtocols,
    autolink: true,
    linkOnPaste: true,
    openOnClick: "whenNotEditable",
    defaultProtocol: "https",
    HTMLAttributes: {}
  }),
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
      if (!attributes || !isSafeLinkHref(attributes.href, options.protocols)) {
        return false;
      }
      // A cursor inside a link edits the whole link; otherwise the selection is linked.
      const { empty, $from } = context.state.selection;
      const range = empty ? findMarkRange($from, link) : context.state.selection;
      if (!range) {
        return false;
      }

      if (context.dispatch) {
        const { from, to } = range;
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
    },

    [starterKitCommandNames.insertLink]: (context, value) => {
      const link = getMarkType(name, context.schema);
      const attributes = asLinkAttributes(value);
      const rawText = (value as { readonly text?: unknown } | null)?.text;
      const text = typeof rawText === "string" && rawText.length > 0 ? rawText : attributes?.href;
      if (!attributes || !text || !isSafeLinkHref(attributes.href, options.protocols)) {
        return false;
      }
      const { $from } = context.state.selection;
      if (!$from.parent.inlineContent || !$from.parent.type.allowsMarkType(link)) {
        return false;
      }
      if (context.dispatch) {
        // Keep the formatting at the cursor (bold, color…), replacing any other link.
        const marks = link.create(attributes).addToSet(context.state.storedMarks ?? $from.marks());
        const tr = context.state.tr.replaceSelectionWith(context.schema.text(text, marks), false);
        context.dispatch(tr.removeStoredMark(link).scrollIntoView());
      }
      return true;
    }
  }),
  addInputRules: ({ name, schema, options }) =>
    options.autolink ? [autolinkRule(getMarkType(name, schema), options)] : [],
  addPasteRules: ({ name, schema, options }) =>
    options.linkOnPaste ? [urlPasteRule(getMarkType(name, schema), options)] : [],
  addEditorPlugins: ({ name, schema, options }) => [
    linkBehaviorPlugin(getMarkType(name, schema), options)
  ]
});
