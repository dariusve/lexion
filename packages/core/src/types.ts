import type { Node as DocNode, MarkSpec, NodeSpec, Schema } from "prosemirror-model";
import type { Plugin, EditorState, Transaction } from "prosemirror-state";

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
export interface LexionCommands {}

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
  readonly editorPlugins?: (context: PluginFactoryContext) => readonly Plugin[];
  /** @deprecated Use `editorPlugins` instead. */
  readonly prosemirrorPlugins?: (context: PluginFactoryContext) => readonly Plugin[];
  readonly commands?: (context: PluginFactoryContext) => CommandMap;
  readonly statusBarItems?: (context: StatusBarContext) => readonly LexionStatusBarItem[];
  readonly onCreate?: (context: PluginLifecycleContext) => void;
  readonly onDestroy?: (context: PluginLifecycleContext) => void;
}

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
 * - `setJSON`: the document was replaced via `setJSON()`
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
   * even when another one fails (as in Tiptap); for an all-or-nothing chain, check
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
  getStatusBarItems: () => readonly LexionStatusBarItem[];
  setJSON: (document: JSONDocument) => void;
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
