import type { ResolvedPos } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { PluginLifecycleContext } from "@lexion-rte/core";

type HookEditor = PluginLifecycleContext["editor"];

export interface SuggestionRange {
  readonly from: number;
  readonly to: number;
}

/** What renderers receive while a suggestion is active. */
export interface SuggestionProps<Item> {
  readonly editor: HookEditor;
  /** Range of the trigger and query (`@jo`), replaced by the command. */
  readonly range: SuggestionRange;
  /** Text typed after the trigger character. */
  readonly query: string;
  /** Trigger character plus query. */
  readonly text: string;
  readonly items: readonly Item[];
  /** Picks `item`: runs the suggestion's `command` and closes the suggestion. */
  readonly command: (item: Item) => void;
  /** The decorated trigger element, to anchor a popup. */
  readonly decorationNode: Element | null;
  /** Screen rectangle of the trigger, to position a popup. */
  readonly clientRect: () => DOMRect | null;
}

export interface SuggestionKeyDownProps {
  readonly view: EditorView;
  readonly event: KeyboardEvent;
  readonly range: SuggestionRange;
}

/** Shows the items (a popup menu, a framework component…). Every method is optional. */
export interface SuggestionRenderer<Item> {
  onStart?: (props: SuggestionProps<Item>) => void;
  onUpdate?: (props: SuggestionProps<Item>) => void;
  onExit?: (props: SuggestionProps<Item>) => void;
  /** Return `true` to consume the key (arrows, Enter, Tab…). Escape is handled by the plugin. */
  onKeyDown?: (props: SuggestionKeyDownProps) => boolean;
}

export interface SuggestionOptions<Item> {
  readonly editor: HookEditor;
  /** Trigger character. Default `"@"`. */
  readonly char?: string;
  readonly pluginKey?: PluginKey;
  /** Whether the query may contain spaces. Default `false`. */
  readonly allowSpaces?: boolean;
  /**
   * Characters allowed right before the trigger; the start of a textblock always is. Default
   * `[" "]`, so `name@example.com` does not trigger `@`. `null` allows any.
   */
  readonly allowedPrefixes?: readonly string[] | null;
  /** Only trigger at the start of a textblock. Default `false`. */
  readonly startOfLine?: boolean;
  /** Class of the decoration around the trigger and query. Default `"suggestion"`. */
  readonly decorationClass?: string;
  /** Items for a query. May be async; results of outdated queries are dropped. */
  readonly items: (props: {
    readonly query: string;
    readonly editor: HookEditor;
  }) => readonly Item[] | Promise<readonly Item[]>;
  /** Applies a picked item, replacing `range`. */
  readonly command: (props: {
    readonly editor: HookEditor;
    readonly range: SuggestionRange;
    readonly props: Item;
  }) => void;
  /** Creates the renderer, once per suggestion session. */
  readonly render?: () => SuggestionRenderer<Item>;
  /** Extra check whether a match may become active. */
  readonly allow?: (props: {
    readonly editor: HookEditor;
    readonly state: EditorState;
    readonly range: SuggestionRange;
  }) => boolean;
}

interface SuggestionMatch {
  readonly range: SuggestionRange;
  readonly query: string;
  readonly text: string;
}

interface SuggestionState {
  readonly active: boolean;
  readonly match: SuggestionMatch | null;
  /** Start of a suggestion the user closed with Escape; it stays closed until the trigger moves. */
  readonly dismissedFrom: number | null;
  readonly decorationId: string;
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The trigger and query right before `$position`, if any. */
export const findSuggestionMatch = (
  $position: ResolvedPos,
  options: Required<Pick<SuggestionOptions<unknown>, "char" | "allowSpaces" | "startOfLine">> & {
    readonly allowedPrefixes: readonly string[] | null;
  }
): SuggestionMatch | null => {
  const char = escapeRegExp(options.char);
  const body = options.allowSpaces ? `[^${char}\\n]*` : `[^\\s${char}]*`;
  const pattern = new RegExp(`${options.startOfLine ? "^" : ""}${char}${body}$`);
  const textBefore = $position.parent.textBetween(0, $position.parentOffset, undefined, "￼");
  const match = pattern.exec(textBefore);
  if (!match) {
    return null;
  }

  const before = textBefore.slice(match.index - 1, match.index);
  if (
    match.index > 0 &&
    options.allowedPrefixes !== null &&
    !options.allowedPrefixes.includes(before)
  ) {
    return null;
  }

  const from = $position.start() + match.index;
  const text = match[0];
  return { range: { from, to: from + text.length }, query: text.slice(options.char.length), text };
};

let nextDecorationId = 0;

interface Session<Item> {
  readonly renderer: SuggestionRenderer<Item> | undefined;
  props: SuggestionProps<Item>;
  /** Increases with every items request; older responses are dropped. */
  request: number;
  /** Whether `onStart` ran: the first delivered result starts, even if it was not the first request. */
  started: boolean;
}

/**
 * The plugin behind mentions and slash commands: while a trigger character and query are
 * typed (`@jo`, `/head`), it fetches `items`, hands them to a renderer and replaces the
 * range with the picked item through `command`. Escape closes it until the trigger moves.
 */
export const createSuggestionPlugin = <Item>(options: SuggestionOptions<Item>): Plugin => {
  const {
    editor,
    char = "@",
    allowSpaces = false,
    allowedPrefixes = [" "],
    startOfLine = false,
    decorationClass = "suggestion"
  } = options;
  const pluginKey = options.pluginKey ?? new PluginKey(`lexion-suggestion-${char}`);
  let session: Session<Item> | null = null;

  const findMatch = (state: EditorState): SuggestionMatch | null => {
    const { selection } = state;
    if (!selection.empty) {
      return null;
    }
    const match = findSuggestionMatch(selection.$from, {
      char,
      allowSpaces,
      startOfLine,
      allowedPrefixes
    });
    if (!match || (options.allow && !options.allow({ editor, state, range: match.range }))) {
      return null;
    }
    return match;
  };

  const createProps = (
    view: EditorView,
    state: SuggestionState,
    match: SuggestionMatch,
    items: readonly Item[]
  ): SuggestionProps<Item> => {
    const decorationNode = view.dom.querySelector(`[data-decoration-id="${state.decorationId}"]`);
    return {
      editor,
      range: match.range,
      query: match.query,
      text: match.text,
      items,
      decorationNode,
      clientRect: () => {
        const current = view.dom.querySelector(`[data-decoration-id="${state.decorationId}"]`);
        return current ? current.getBoundingClientRect() : null;
      },
      command: (item) => {
        options.command({ editor, range: match.range, props: item });
      }
    };
  };

  /** Fetches items for the current match and reports them to the renderer. */
  const refresh = async (view: EditorView, state: SuggestionState): Promise<void> => {
    const current = session;
    const match = state.match;
    if (!current || !match) {
      return;
    }
    current.request += 1;
    const request = current.request;
    const items = await options.items({ query: match.query, editor });
    // Dropped when a newer query (or the end of the session) came in meanwhile.
    if (session !== current || current.request !== request) {
      return;
    }
    current.props = createProps(view, state, match, items);
    if (current.started) {
      current.renderer?.onUpdate?.(current.props);
    } else {
      current.started = true;
      current.renderer?.onStart?.(current.props);
    }
  };

  const startSession = (view: EditorView, state: SuggestionState): void => {
    if (!state.match) {
      return;
    }
    session = {
      renderer: options.render?.(),
      props: createProps(view, state, state.match, []),
      request: 0,
      started: false
    };
    void refresh(view, state);
  };

  const endSession = (): void => {
    const ended = session;
    session = null;
    // A renderer that never started has nothing to clean up.
    if (ended?.started) {
      ended.renderer?.onExit?.(ended.props);
    }
  };

  return new Plugin<SuggestionState>({
    key: pluginKey,

    state: {
      init: () => ({
        active: false,
        match: null,
        dismissedFrom: null,
        decorationId: `suggestion-${(nextDecorationId += 1)}`
      }),
      apply: (transaction, previous, _oldState, state) => {
        const dismiss = transaction.getMeta(pluginKey) as { dismiss?: number } | undefined;
        let dismissedFrom: number | null;
        if (dismiss?.dismiss !== undefined) {
          dismissedFrom = dismiss.dismiss;
        } else if (previous.dismissedFrom === null) {
          dismissedFrom = null;
        } else {
          const mapped = transaction.mapping.mapResult(previous.dismissedFrom);
          dismissedFrom = mapped.deleted ? null : mapped.pos;
        }

        const match = findMatch(state);
        if (dismissedFrom !== null && (!match || match.range.from !== dismissedFrom)) {
          // The dismissed trigger is gone or the cursor left it: forget the dismissal.
          dismissedFrom = match ? null : dismissedFrom;
        }
        const active = match !== null && match.range.from !== dismissedFrom;
        return { ...previous, active, match: active ? match : null, dismissedFrom };
      }
    },

    props: {
      decorations: (state) => {
        const pluginState = pluginKey.getState(state) as SuggestionState | undefined;
        if (!pluginState?.active || !pluginState.match) {
          return null;
        }
        const { from, to } = pluginState.match.range;
        return DecorationSet.create(state.doc, [
          Decoration.inline(from, to, {
            nodeName: "span",
            class: decorationClass,
            "data-decoration-id": pluginState.decorationId
          })
        ]);
      },

      handleKeyDown: (view, event) => {
        const pluginState = pluginKey.getState(view.state) as SuggestionState | undefined;
        if (!pluginState?.active || !pluginState.match) {
          return false;
        }
        if (event.key === "Escape") {
          view.dispatch(
            view.state.tr.setMeta(pluginKey, { dismiss: pluginState.match.range.from })
          );
          return true;
        }
        return (
          session?.renderer?.onKeyDown?.({ view, event, range: pluginState.match.range }) ?? false
        );
      }
    },

    view: () => ({
      update: (view, previousState) => {
        const previous = pluginKey.getState(previousState) as SuggestionState | undefined;
        const next = pluginKey.getState(view.state) as SuggestionState | undefined;
        const previousMatch = previous?.active ? previous.match : null;
        const nextMatch = next?.active ? next.match : null;
        const moved =
          previousMatch !== null &&
          nextMatch !== null &&
          previousMatch.range.from !== nextMatch.range.from;

        if (session && (!nextMatch || moved)) {
          endSession();
        }
        if (!next || !nextMatch) {
          return;
        }
        if (!session) {
          startSession(view, next);
        } else if (
          previousMatch?.query !== nextMatch.query ||
          previousMatch.range.to !== nextMatch.range.to
        ) {
          void refresh(view, next);
        }
      },
      destroy: () => {
        endSession();
      }
    })
  });
};
