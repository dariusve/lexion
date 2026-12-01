import { Node } from "@lexion-rte/core";

import { withHTMLAttributes, type HTMLAttributesOptions } from "../extension-helpers.js";
import {
  createSuggestionPlugin,
  type SuggestionOptions,
  type SuggestionRenderer
} from "../suggestion.js";

export interface MentionItem {
  readonly id: string;
  readonly label: string;
}

/** Suggestion settings `Mention` and `SlashCommands` pass through. */
export type SuggestionBehaviorOptions = Pick<
  SuggestionOptions<unknown>,
  "allowSpaces" | "allowedPrefixes" | "startOfLine" | "decorationClass" | "allow"
>;

export interface MentionOptions extends HTMLAttributesOptions {
  /** Trigger character, also shown before the label. Default `"@"`. */
  readonly char: string;
  /** People (or anything) matching a query. May be async. */
  readonly items: SuggestionOptions<MentionItem>["items"];
  /** Shows the items; see `createSuggestionMenu` in `@lexion-rte/ui`. */
  readonly render: (() => SuggestionRenderer<MentionItem>) | undefined;
  readonly suggestion: SuggestionBehaviorOptions;
}

/**
 * Inline mention node (`id`, `label`) with an `@` suggestion. Rendered as
 * `<span class="mention" data-mention data-id data-label>@label</span>`; its text in
 * `getText()`-style output is `@label`.
 *
 * ```ts
 * Mention.configure({
 *   items: ({ query }) => users.filter((user) => user.label.toLowerCase().startsWith(query)),
 *   render: createSuggestionMenu({ itemLabel: (user) => user.label })
 * })
 * ```
 */
export const Mention = Node.create<MentionOptions>({
  name: "mention",
  addOptions: () => ({
    char: "@",
    items: () => [],
    render: undefined,
    suggestion: {},
    HTMLAttributes: {}
  }),
  spec: ({ options }) => {
    const text = (attrs: Record<string, unknown>): string =>
      `${options.char}${String(attrs["label"] ?? attrs["id"] ?? "")}`;
    return withHTMLAttributes(
      {
        group: "inline",
        inline: true,
        atom: true,
        selectable: false,
        attrs: { id: { default: null }, label: { default: null } },
        parseDOM: [
          {
            tag: "span[data-mention]",
            getAttrs: (element) => ({
              id: element.getAttribute("data-id"),
              label: element.getAttribute("data-label")
            })
          }
        ],
        toDOM: (node) => [
          "span",
          {
            class: "mention",
            "data-mention": "",
            "data-id": String(node.attrs["id"] ?? ""),
            "data-label": String(node.attrs["label"] ?? "")
          },
          text(node.attrs)
        ],
        leafText: (node) => text(node.attrs)
      },
      options.HTMLAttributes
    );
  },
  addEditorPlugins: ({ editor, name, options }) => [
    createSuggestionPlugin<MentionItem>({
      ...options.suggestion,
      editor,
      char: options.char,
      items: options.items,
      ...(options.render ? { render: options.render } : {}),
      command: ({ range, props }) => {
        const { state } = editor;
        const type = state.schema.nodes[name];
        if (!type) {
          return;
        }
        // Add a space after the mention unless one follows already.
        const next = state.doc.textBetween(
          range.to,
          Math.min(range.to + 1, state.doc.content.size)
        );
        const nodes = [type.create({ id: props.id, label: props.label })];
        if (next !== " ") {
          nodes.push(state.schema.text(" "));
        }
        const tr = state.tr.replaceWith(range.from, range.to, nodes);
        editor.dispatchTransaction(tr.scrollIntoView());
        editor.view?.focus();
      }
    })
  ]
});
