import type { ContentProblem } from "./repair.js";
import type { Node as DocNode, MarkSpec, NodeSpec, Schema } from "prosemirror-model";
import type { InputRule } from "prosemirror-inputrules";
import type { Command, Plugin, EditorState, Transaction } from "prosemirror-state";
import type { DOMEventMap, EditorView, NodeViewConstructor } from "prosemirror-view";

import type {
  InsertContentOptions,
  LexionBeforePasteHook,
  LexionPasteErrorEvent
} from "./paste.js";
import type { PasteRule } from "./paste-rules.js";

export type JSONPrimitive = string | number | boolean | null;
export type JSONValue = JSONPrimitive | JSONObject | JSONArray;
export interface JSONObject {
  readonly [key: string]: JSONValue;
}
export type JSONArray = readonly JSONValue[];
export type JSONDocument = JSONObject;

export interface LexionEditorOptions {
  readonly schema?: Schema;
  readonly doc?: JSONDocument;
  readonly extensions?: readonly LexionExtension[];
  /** @deprecated Use `extensions` instead. */
  readonly plugins?: readonly LexionPlugin[];
  readonly commands?: CommandMap;
  /**
   * Controls the "Powered by lexion" status bar item. `false` hides it; an object
   * customizes it. Defaults to the standard item.
   */
  readonly branding?: boolean | LexionBrandingOptions;
  /**
   * What to do when `doc` or `setJSON()` content does not fit the schema: `"throw"` (default)
   * throws `Invalid document: …`; `"recover"` repairs it (see `repairJSONDocument`) and keeps
   * going. Either way `onContentError` and the `contentError` event report it.
   */
  readonly invalidContent?: "throw" | "recover";
  /**
   * Called synchronously for invalid content, also during construction (before `editor.state`
   * exists). Use it to log, or to tell the user that content was repaired.
   */
  readonly onContentError?: (event: LexionContentErrorEvent) => void;
  /**
   * Runs on every paste of HTML or text from the clipboard, after the extensions'
   * `beforePaste` hooks: may change the content or cancel the paste, and may be async (see
   * `LexionBeforePasteHook`).
   */
  readonly beforePaste?: LexionBeforePasteHook;
  /**
   * Converts HTML for `getHTML()` and `setContent(html)`. `@lexion-rte/web` (and every
   * framework adapter) sets a browser converter when it mounts an editor that has none; on a
   * server pass `serverHTMLConverter` from `@lexion-rte/tools/server`. Without one those
   * methods throw.
   */
  readonly html?: LexionHTMLConverter;
}

/**
 * Options of `setContent()` and `LexionHTMLConverter.parse`. Packages that provide a
 * converter add their options through declaration merging (`@lexion-rte/tools` adds
 * `onContentLoss`).
 */
export interface LexionHTMLParseOptions {}

/**
 * Turns HTML into a document of the editor's schema and back. Pluggable so the core needs no
 * DOM: the browser and the server provide their own (see `LexionEditorOptions.html`).
 */
export interface LexionHTMLConverter {
  /** Parses `html` into a document of `schema`. Must be inert: no scripts, no network. */
  readonly parse: (html: string, schema: Schema, options?: LexionHTMLParseOptions) => DocNode;
  /** Writes `doc` as HTML. */
  readonly serialize: (doc: DocNode, schema: Schema) => string;
}

/** Invalid content passed to the editor (`doc` option or `setJSON()`). */
export interface LexionContentErrorEvent {
  readonly editor: LexionEditor;
  /** The validation error (`Invalid document: …`). */
  readonly error: Error;
  /** The content as passed in. */
  readonly content: JSONDocument;
  /** With `invalidContent: "recover"`: what was changed to make it valid; otherwise empty. */
  readonly problems: readonly ContentProblem[];
  /** Whether the editor continued with repaired content (`"recover"`) or threw. */
  readonly recovered: boolean;
}

export interface LexionBrandingOptions {
  readonly text?: string;
  readonly align?: LexionStatusBarAlignment;
  readonly className?: string;
  readonly style?: Readonly<Record<string, string>>;
}

export interface PluginFactoryContext {
  readonly schema: Schema;
}

export interface PluginLifecycleContext extends PluginFactoryContext {
  readonly editor: LexionEditor;
}

export type LexionStatusBarAlignment = "start" | "end";

export interface LexionStatusBarItem {
  readonly key: string;
  readonly text: string;
  readonly align?: LexionStatusBarAlignment;
  readonly className?: string;
  readonly style?: Readonly<Record<string, string>>;
}

export interface StatusBarContext extends PluginLifecycleContext {
  readonly state: EditorState;
  readonly doc: DocNode;
}

export interface EditorCommandContext {
  readonly editor: LexionEditor;
  readonly schema: Schema;
  readonly state: EditorState;
  /**
   * Applies a transaction. It is `undefined` when the command is only being checked
   * (`editor.can()`): the handler must then return whether it could run, without changing
   * anything. Same contract as a ProseMirror command's `dispatch`.
   */
  readonly dispatch?: (transaction: Transaction) => void;
}

export type CommandHandler = (
  context: EditorCommandContext,
  ...args: readonly unknown[]
) => boolean;

export type CommandMap = Readonly<Record<string, CommandHandler>>;

/**
 * Maps command names to their argument tuples, for typed `execute()` / `can()` calls.
 * Extensions add their commands through declaration merging:
 *
 * ```ts
 * declare module "@lexion-rte/core" {
 *   interface LexionCommands {
 *     insertMention: [userId: string];
 *   }
 * }
 * ```
 *
 * Names that are not declared here stay callable with any arguments.
 */
export interface LexionCommands {
  /**
   * Built into core: focuses the most recently mounted view, optionally moving the cursor
   * first. `false` when no view is mounted.
   */
  focus: [position?: FocusPosition];
  /** Built into core: deletes the document range `{ from, to }`. */
  deleteRange: [range: { readonly from: number; readonly to: number }];
  /**
   * Built into core: inserts HTML (or, with `format: "text"`, text) at the selection.
   * With `asPaste: true` it goes through the view's paste pipeline (needs a mounted view).
   */
  insertContent: [content: string, options?: InsertContentOptions];
}

/** Argument tuple of `command`: its declared tuple, or `readonly unknown[]` for unknown names. */
export type LexionCommandArgs<C extends string> = C extends keyof LexionCommands
  ? LexionCommands[C] extends readonly unknown[]
    ? LexionCommands[C]
    : readonly unknown[]
  : readonly unknown[];

export interface LexionExtension {
  readonly key: string;
  /**
   * Ordering weight, default `100`. Higher priorities come first: their nodes and marks are
   * added to the schema first (so their `parseDOM` rules win) and their editor plugins run
   * first (so their key bindings win). Equal priorities keep registration order.
   */
  readonly priority?: number;
  /**
   * A complete schema. At most one extension per editor may provide one; it becomes the base
   * that the `nodes` and `marks` of other extensions are added to. Prefer `nodes` / `marks`
   * for new extensions.
   */
  readonly schema?: Schema | (() => Schema);
  /**
   * Node specs this extension adds to the editor schema, by node name. A name that is
   * already defined (by the base schema or another extension) is an error.
   */
  readonly nodes?: Readonly<Record<string, NodeSpec>>;
  /** Mark specs this extension adds to the editor schema, by mark name. */
  readonly marks?: Readonly<Record<string, MarkSpec>>;
  /**
   * Attributes this extension adds to node or mark types defined elsewhere (for example a
   * `textAlign` attribute on `paragraph` and `heading`). Types that are not in the schema
   * are skipped; an attribute name the type already has is an error.
   */
  readonly globalAttributes?: readonly LexionGlobalAttributes[];
  /**
   * Creates this extension's per-editor storage, reachable as `editor.storage[key]`. Called
   * once per editor when the extension is registered.
   */
  readonly storage?: () => unknown;
  /**
   * Child extensions registered together with this one (after it, depth first). Use it to
   * ship a bundle such as a starter kit as a single entry. Removing the parent with
   * `removeExtension()` also removes its children.
   */
  readonly extensions?: readonly LexionExtension[];
  /** Editor plugins. Receives the editor too, for plugins that call back into it. */
  readonly editorPlugins?: (context: PluginLifecycleContext) => readonly Plugin[];
  /** @deprecated Use `editorPlugins` instead. */
  readonly prosemirrorPlugins?: (context: PluginFactoryContext) => readonly Plugin[];
  readonly commands?: (context: PluginFactoryContext) => CommandMap;
  readonly statusBarItems?: (context: StatusBarContext) => readonly LexionStatusBarItem[];
  readonly onCreate?: (context: PluginLifecycleContext) => void;
  readonly onDestroy?: (context: PluginLifecycleContext) => void;
  /**
   * Key bindings, as ProseMirror commands (`(state, dispatch, view) => boolean`). An
   * editor-based binding is a function that ignores its arguments:
   * `({ editor }) => ({ "Mod-b": () => editor.commands.toggleBold() })`.
   */
  readonly keyboardShortcuts?: (
    context: PluginLifecycleContext
  ) => Readonly<Record<string, Command>>;
  /** Rules applied while typing (`prosemirror-inputrules`). */
  readonly inputRules?: (context: PluginLifecycleContext) => readonly InputRule[];
  /** Rules applied to pasted text (see `PasteRule` and `markPasteRule`). */
  readonly pasteRules?: (context: PluginLifecycleContext) => readonly PasteRule[];
  /**
   * Node views by node type name, used by every view the adapters mount. When several
   * extensions define one for the same type, the highest-priority extension wins.
   */
  readonly nodeViews?: (
    context: PluginLifecycleContext
  ) => Readonly<Record<string, NodeViewConstructor>>;
  /** After every transaction that changes the document, and after `setJSON()`. */
  readonly onUpdate?: (context: LexionEditorEvents["update"]) => void;
  /** After every change of the selection. */
  readonly onSelectionUpdate?: (context: LexionEditorEvents["selectionUpdate"]) => void;
  /** After every dispatched transaction. */
  readonly onTransaction?: (context: LexionEditorEvents["transaction"]) => void;
  /** When a mounted view gains focus. */
  readonly onFocus?: (context: LexionEditorEvents["focus"]) => void;
  /** When a mounted view loses focus. */
  readonly onBlur?: (context: LexionEditorEvents["blur"]) => void;
  /**
   * Before HTML or text from the clipboard is pasted, in priority order, then the editor's
   * `beforePaste` option. See `LexionBeforePasteHook`.
   */
  readonly beforePaste?: LexionBeforePasteHook;
}

/** Payloads of the events `editor.on()` emits, by event name. */
export interface LexionEditorEvents {
  /** After construction, once every extension's `onCreate` ran. */
  readonly create: { readonly editor: LexionEditor };
  /** The document changed (`transaction` is `null` for `setJSON()` / `setContent()`). */
  readonly update: { readonly editor: LexionEditor; readonly transaction: Transaction | null };
  /** The selection changed (`transaction` is `null` for `setJSON()`). */
  readonly selectionUpdate: {
    readonly editor: LexionEditor;
    readonly transaction: Transaction | null;
  };
  /** Any transaction was dispatched. */
  readonly transaction: { readonly editor: LexionEditor; readonly transaction: Transaction };
  readonly focus: {
    readonly editor: LexionEditor;
    readonly view: EditorView;
    readonly event: DOMEventMap["focus"];
  };
  readonly blur: {
    readonly editor: LexionEditor;
    readonly view: EditorView;
    readonly event: DOMEventMap["blur"];
  };
  /** Right before the editor is destroyed. */
  readonly destroy: { readonly editor: LexionEditor };
  /**
   * Content passed to the editor was invalid (see `invalidContent`). For the `doc` option it
   * is emitted after construction, like `create`.
   */
  readonly contentError: LexionContentErrorEvent;
  /** A `beforePaste` hook threw or rejected; the paste went on without its change. */
  readonly pasteError: LexionPasteErrorEvent;
}

export type LexionEditorEventName = keyof LexionEditorEvents;
export type LexionEditorEventHandler<E extends LexionEditorEventName> = (
  payload: LexionEditorEvents[E]
) => void;

/** Where `focus()` puts the cursor: a position, `"start"`, `"end"` or `"all"`. */
export type FocusPosition = number | "start" | "end" | "all";

/** One attribute added to other node or mark types by `LexionExtension.globalAttributes`. */
export interface LexionGlobalAttribute {
  /** Default value. Defaults to `null`, so the attribute is never required. */
  readonly default?: unknown;
  /** Reads the value from a parsed element. Return `undefined` to keep the default. */
  readonly parseDOM?: (element: HTMLElement) => unknown;
  /**
   * DOM attributes to render for the value, merged into the node or mark output (`class`
   * and `style` are appended to existing values). Return `null` to render nothing. Without
   * it the attribute is kept in JSON but not rendered.
   */
  readonly renderDOM?: (
    value: unknown,
    attrs: Readonly<Record<string, unknown>>
  ) => Readonly<Record<string, string>> | null;
  /**
   * Render as a fallback: never replace what the node or mark (or another attribute)
   * renders. Existing attributes and style properties stay, and repeated classes are
   * dropped. For catch-all attributes such as `HtmlSupport`'s. Default `false`.
   */
  readonly keepExisting?: boolean;
  /**
   * Called after parsing with the parsed value and the DOM attributes the node or mark renders
   * without it (its own attributes and the other global attributes). Return the value minus
   * what is rendered anyway, so it does not come back when those change. Optional.
   */
  readonly prune?: (value: unknown, rendered: Readonly<Record<string, string>>) => unknown;
}

export interface LexionGlobalAttributes {
  /** Node or mark type names to add the attributes to. */
  readonly types: readonly string[];
  readonly attributes: Readonly<Record<string, LexionGlobalAttribute>>;
}

/**
 * Types `editor.storage` entries. Extensions add theirs through declaration merging:
 *
 * ```ts
 * declare module "@lexion-rte/core" {
 *   interface LexionStorage {
 *     characterCount: { limit: number };
 *   }
 * }
 * ```
 */
export interface LexionStorage {}

/** @deprecated Use `LexionExtension` instead. */
export type LexionPlugin = LexionExtension;

/**
 * What caused an editor update:
 * - `transaction`: a ProseMirror transaction was dispatched (user input or a command)
 * - `setJSON`: the document was replaced via `setJSON()` or `setContent()`
 * - `extensions`: an extension was added or removed, which reconfigures the state (the
 *   document, selection, undo history and the state of the remaining plugins are kept)
 */
export type LexionEditorUpdateSource = "transaction" | "setJSON" | "extensions";

export interface LexionEditorUpdateEvent {
  readonly editor: LexionEditor;
  readonly source: LexionEditorUpdateSource;
  /** The dispatched transaction, or `null` when `source` is not `"transaction"`. */
  readonly transaction: Transaction | null;
  readonly previousState: EditorState;
  readonly state: EditorState;
  /** `true` when the document content changed (not just the selection or stored marks). */
  readonly docChanged: boolean;
}

export type LexionEditorUpdateListener = (event: LexionEditorUpdateEvent) => void;

/** `editor.commands`: one method per declared command (`LexionCommands`), running it now. */
export type SingleCommands = {
  readonly [C in keyof LexionCommands & string]: (...args: LexionCommandArgs<C>) => boolean;
};

/**
 * A command chain from `editor.chain()`. Each declared command (`LexionCommands`) adds a step;
 * `command(name, ...args)` adds any registered command. `run()` runs the steps in order, each
 * on the state the previous one produced, and dispatches them as one transaction.
 */
export type ChainedCommands = {
  readonly [C in keyof LexionCommands & string]: (...args: LexionCommandArgs<C>) => ChainedCommands;
} & {
  command: <C extends string>(name: C, ...args: LexionCommandArgs<C>) => ChainedCommands;
  /**
   * Runs the chain. Returns `true` when every step succeeded. Steps that succeed are applied
   * even when another one fails; for an all-or-nothing chain, check
   * `editor.can().chain()…run()` first.
   */
  run: () => boolean;
};

/** `editor.can()`: the declared commands and a chain, checked without changing anything. */
export type CanCommands = SingleCommands & {
  chain: () => ChainedCommands;
};

export interface LexionEditor {
  readonly schema: Schema;
  readonly state: EditorState;
  readonly doc: DocNode;
  readonly isDestroyed: boolean;
  /** Per-editor storage of each extension that defines `storage`, by extension key. */
  readonly storage: LexionStorage & Readonly<Record<string, unknown>>;
  getJSON: () => JSONDocument;
  /**
   * The document as HTML, written by the editor's HTML converter (see
   * `LexionEditorOptions.html`). Throws when the editor has none.
   */
  getHTML: () => string;
  /**
   * Replaces the document. A string is parsed as HTML by the editor's HTML converter (throws
   * when there is none); an object is JSON, as with `setJSON()`. Emits `update` like
   * `setJSON()` (source `"setJSON"`). The undo history starts over.
   */
  setContent: (content: string | JSONDocument, options?: LexionHTMLParseOptions) => void;
  /** The HTML converter used by `getHTML()` and `setContent()`, or `null`. */
  readonly htmlConverter: LexionHTMLConverter | null;
  /** Sets (or with `null` removes) the HTML converter. */
  setHTMLConverter: (converter: LexionHTMLConverter | null) => void;
  getStatusBarItems: () => readonly LexionStatusBarItem[];
  setJSON: (document: JSONDocument) => void;
  /** Replaces the document directly with a parsed ProseMirror node of this editor's schema. */
  setDocument: (document: DocNode) => void;
  dispatchTransaction: (transaction: Transaction) => void;
  execute: <C extends string>(command: C, ...args: LexionCommandArgs<C>) => boolean;
  /**
   * Returns whether `command` could run in the current state, without changing anything.
   * `false` for unknown commands.
   */
  can<C extends string>(command: C, ...args: LexionCommandArgs<C>): boolean;
  /**
   * Dry-run versions of the commands: `editor.can().toggleBold()`, or a whole chain with
   * `editor.can().chain().toggleBold().toggleItalic().run()`.
   */
  can(): CanCommands;
  /** Runs a declared command: `editor.commands.toggleBold()`. Same as `execute()`. */
  readonly commands: SingleCommands;
  /**
   * Registers an event handler; returns a function that removes it. Handlers are removed
   * on `destroy()` (after the `destroy` event).
   */
  on: <E extends LexionEditorEventName>(
    event: E,
    handler: LexionEditorEventHandler<E>
  ) => () => void;
  off: <E extends LexionEditorEventName>(event: E, handler: LexionEditorEventHandler<E>) => void;
  /** The most recently mounted view showing this editor, or `null` when none is mounted. */
  readonly view: EditorView | null;
  /** Whether a mounted view has focus. */
  readonly isFocused: boolean;
  /** Starts a command chain: `editor.chain().setParagraph().toggleBold().run()`. */
  chain: () => ChainedCommands;
  /**
   * Whether the node or mark type `name` (optionally with `attributes`) is active in the
   * selection, e.g. `isActive("strong")` or `isActive("heading", { level: 2 })`.
   */
  isActive: (name: string, attributes?: Readonly<Record<string, unknown>>) => boolean;
  /** Attributes of the node or mark type `name` at the selection, `{}` when it is not there. */
  getAttributes: (name: string) => Record<string, unknown>;
  registerCommand: (name: string, command: CommandHandler) => void;
  unregisterCommand: (name: string) => void;
  use: (extension: LexionExtension) => void;
  removeExtension: (key: string) => void;
  /** @deprecated Use `removeExtension` instead. */
  removePlugin: (key: string) => void;
  subscribe: (listener: LexionEditorUpdateListener) => () => void;
  destroy: () => void;
}
