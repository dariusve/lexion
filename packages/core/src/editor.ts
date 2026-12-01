import type { Node as DocNode, Schema } from "prosemirror-model";
import { EditorState, type Plugin, type Transaction } from "prosemirror-state";

import { resolveBrandingStatusItem } from "./branding.js";
import { combineTransactions, type ChainStep } from "./command-chain.js";
import { LEXION_INIT_META, parseJSONDocument } from "./document.js";
import {
  composeSchema,
  contributesSchemaSpecs,
  flattenExtensions,
  sortExtensionsByPriority
} from "./schema-composition.js";
import {
  getAttributes as getAttributesInState,
  isActive as isActiveInState
} from "./state-helpers.js";
import type {
  CanCommands,
  ChainedCommands,
  CommandHandler,
  CommandMap,
  EditorCommandContext,
  JSONDocument,
  LexionCommandArgs,
  LexionEditor as LexionEditorContract,
  LexionEditorOptions,
  LexionEditorUpdateEvent,
  LexionEditorUpdateListener,
  LexionEditorUpdateSource,
  LexionExtension,
  LexionStorage,
  PluginFactoryContext,
  PluginLifecycleContext,
  SingleCommands,
  StatusBarContext,
  LexionStatusBarItem
} from "./types.js";

/**
 * An object whose properties are command functions made by `forCommand(name)`, plus
 * `fixed` members. `then` and symbol keys stay undefined so it is not mistaken for a promise.
 */
const createCommandProxy = <T extends object>(
  forCommand: (name: string) => (...args: readonly unknown[]) => unknown,
  fixed: Readonly<Record<string, unknown>> = {}
): T =>
  new Proxy(fixed, {
    get: (target, property) => {
      if (typeof property !== "string" || property === "then") {
        return undefined;
      }
      return property in target ? target[property] : forCommand(property);
    }
  }) as T;

export class LexionEditor implements LexionEditorContract {
  private readonly _schema: Schema;
  private _state: EditorState;
  private readonly commandMap: Map<string, CommandHandler>;
  private readonly extensionsByKey: Map<string, LexionExtension>;
  private readonly extensionCommandsByKey: Map<string, readonly string[]>;
  /**
   * Plugin instances per extension, created once. Reusing the same instances on every
   * `reconfigure()` keeps their state (plugins without an explicit key get a new
   * auto-generated key each time they are created, which would reset them).
   */
  private readonly extensionPluginsByKey: Map<string, readonly Plugin[]>;
  private readonly extensionStorage: Record<string, unknown>;
  /** Keys of the nested extensions registered with each extension (all descendants). */
  private readonly descendantKeysByKey: Map<string, readonly string[]>;
  private readonly updateListeners: Set<LexionEditorUpdateListener>;
  private readonly brandingItem: LexionStatusBarItem | null;
  private destroyed: boolean;

  public constructor(options: LexionEditorOptions = {}) {
    const optionsExtensions = options.extensions ?? options.plugins ?? [];
    this._schema = composeSchema(optionsExtensions, options.schema);
    this.commandMap = new Map();
    this.extensionsByKey = new Map();
    this.extensionCommandsByKey = new Map();
    this.extensionPluginsByKey = new Map();
    this.extensionStorage = {};
    this.descendantKeysByKey = new Map();
    this.updateListeners = new Set();
    this.brandingItem = resolveBrandingStatusItem(options.branding);
    this.destroyed = false;

    this.registerCommands(options.commands ?? {});

    for (const extension of flattenExtensions(optionsExtensions)) {
      this.addExtension(extension);
    }

    const initialDoc = options.doc ? this.parseDocument(options.doc) : undefined;
    this._state = this.initializeState(this.createState(initialDoc));
    this.runExtensionOnCreate();
  }

  // `schema` and `isDestroyed` stay readable after `destroy()`; everything that touches
  // editor state or behavior throws on a destroyed instance.
  public get schema(): Schema {
    return this._schema;
  }

  public get isDestroyed(): boolean {
    return this.destroyed;
  }

  public get storage(): LexionStorage & Readonly<Record<string, unknown>> {
    this.assertNotDestroyed();
    return this.extensionStorage as LexionStorage & Readonly<Record<string, unknown>>;
  }

  public get state(): EditorState {
    this.assertNotDestroyed();
    return this._state;
  }

  public get doc(): DocNode {
    this.assertNotDestroyed();
    return this._state.doc;
  }

  public getJSON(): JSONDocument {
    this.assertNotDestroyed();
    return this._state.doc.toJSON() as JSONDocument;
  }

  /**
   * Registers a listener called after every state change: dispatched transactions
   * (including those from `execute()`), `setJSON()`, and extension add/remove.
   * Returns an unsubscribe function. All listeners are removed on `destroy()`.
   */
  public subscribe(listener: LexionEditorUpdateListener): () => void {
    this.assertNotDestroyed();
    this.updateListeners.add(listener);
    return () => {
      this.updateListeners.delete(listener);
    };
  }

  public getStatusBarItems(): readonly LexionStatusBarItem[] {
    this.assertNotDestroyed();
    const context = this.createStatusBarContext();
    const items: LexionStatusBarItem[] = [];

    for (const extension of this.extensionsByKey.values()) {
      items.push(...(extension.statusBarItems?.(context) ?? []));
    }

    if (this.brandingItem) {
      items.push(this.brandingItem);
    }
    return items;
  }

  public setJSON(document: JSONDocument): void {
    this.assertNotDestroyed();
    const nextDocument = this.parseDocument(document);
    const previousState = this._state;
    this._state = this.initializeState(this.createState(nextDocument));
    this.emitUpdate("setJSON", null, previousState, !previousState.doc.eq(this._state.doc));
  }

  public dispatchTransaction(transaction: Transaction): void {
    this.assertNotDestroyed();
    const previousState = this._state;
    this._state = this._state.apply(transaction);
    this.emitUpdate("transaction", transaction, previousState, transaction.docChanged);
  }

  public execute<C extends string>(command: C, ...args: LexionCommandArgs<C>): boolean {
    this.assertNotDestroyed();
    const handler = this.commandMap.get(command);
    if (!handler) {
      throw new Error(`Unknown command: ${command}`);
    }

    const context: EditorCommandContext = {
      editor: this,
      schema: this._schema,
      state: this._state,
      dispatch: (transaction: Transaction): void => {
        this.dispatchTransaction(transaction);
      }
    };

    return handler(context, ...(args as readonly unknown[]));
  }

  /**
   * Returns whether `command` could run in the current state. The handler runs without
   * `dispatch`, so nothing changes. Returns `false` for unknown commands instead of throwing.
   * Without arguments, returns dry-run versions of the commands (`can().toggleBold()`,
   * `can().chain()…run()`).
   */
  public can<C extends string>(command: C, ...args: LexionCommandArgs<C>): boolean;
  public can(): CanCommands;
  public can(command?: string, ...args: readonly unknown[]): boolean | CanCommands {
    this.assertNotDestroyed();
    if (command === undefined) {
      return createCommandProxy<CanCommands>(
        (name) =>
          (...commandArgs: readonly unknown[]) =>
            this.can(name, ...(commandArgs as LexionCommandArgs<string>)),
        { chain: () => this.createChain(true) }
      );
    }

    const handler = this.commandMap.get(command);
    if (!handler) {
      return false;
    }

    const context: EditorCommandContext = {
      editor: this,
      schema: this._schema,
      state: this._state
    };

    return handler(context, ...args);
  }

  public get commands(): SingleCommands {
    this.assertNotDestroyed();
    return createCommandProxy<SingleCommands>(
      (name) =>
        (...args: readonly unknown[]) =>
          this.execute(name, ...(args as LexionCommandArgs<string>))
    );
  }

  public chain(): ChainedCommands {
    this.assertNotDestroyed();
    return this.createChain(false);
  }

  public isActive(name: string, attributes?: Readonly<Record<string, unknown>>): boolean {
    this.assertNotDestroyed();
    return isActiveInState(this._state, name, attributes);
  }

  public getAttributes(name: string): Record<string, unknown> {
    this.assertNotDestroyed();
    return getAttributesInState(this._state, name);
  }

  public registerCommand(name: string, command: CommandHandler): void {
    this.assertNotDestroyed();
    if (this.commandMap.has(name)) {
      throw new Error(`Command already registered: ${name}`);
    }
    this.commandMap.set(name, command);
  }

  public unregisterCommand(name: string): void {
    this.assertNotDestroyed();
    this.commandMap.delete(name);
  }

  public use(extension: LexionExtension): void {
    this.assertNotDestroyed();
    const group = flattenExtensions([extension]);
    for (const member of group) {
      if (member.schema !== undefined || contributesSchemaSpecs(member)) {
        throw new Error(
          `Extension "${member.key}" provides a schema or schema specs ` +
            "(nodes/marks/globalAttributes); such extensions must be passed to the LexionEditor " +
            "constructor because the schema is fixed at construction"
        );
      }
    }

    const previousState = this._state;
    const added: LexionExtension[] = [];
    const created: LexionExtension[] = [];
    try {
      for (const member of group) {
        this.addExtension(member);
        added.push(member);
      }
      this._state = this.reconfigureState();
      const lifecycleContext = this.createPluginLifecycleContext();
      for (const member of group) {
        created.push(member);
        member.onCreate?.(lifecycleContext);
      }
    } catch (error) {
      // Let the extensions that ran `onCreate` (including the one that failed) clean up.
      const lifecycleContext = this.createPluginLifecycleContext();
      for (const member of created.reverse()) {
        try {
          member.onDestroy?.(lifecycleContext);
        } catch {
          // Report the original error.
        }
      }
      for (const member of added) {
        this.forgetExtension(member.key);
      }
      this._state = previousState;
      throw error;
    }
    this.emitUpdate("extensions", null, previousState, !previousState.doc.eq(this._state.doc));
  }

  public removeExtension(key: string): void {
    this.assertNotDestroyed();
    const extension = this.extensionsByKey.get(key);
    if (!extension) {
      return;
    }

    const keys = [key, ...(this.descendantKeysByKey.get(key) ?? [])].filter((member) =>
      this.extensionsByKey.has(member)
    );
    const lifecycleContext = this.createPluginLifecycleContext();
    for (const member of [...keys].reverse()) {
      this.extensionsByKey.get(member)?.onDestroy?.(lifecycleContext);
    }

    for (const member of keys) {
      this.forgetExtension(member);
    }
    const previousState = this._state;
    this._state = this.reconfigureState();
    this.emitUpdate("extensions", null, previousState, !previousState.doc.eq(this._state.doc));
  }

  /** @deprecated Use `removeExtension` instead. */
  public removePlugin(key: string): void {
    this.removeExtension(key);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }

    const lifecycleContext = this.createPluginLifecycleContext();
    for (const extension of [...this.extensionsByKey.values()].reverse()) {
      extension.onDestroy?.(lifecycleContext);
    }

    this.commandMap.clear();
    this.extensionCommandsByKey.clear();
    this.extensionPluginsByKey.clear();
    this.extensionsByKey.clear();
    this.descendantKeysByKey.clear();
    for (const key of Object.keys(this.extensionStorage)) {
      delete this.extensionStorage[key];
      this.descendantKeysByKey.delete(key);
    }
    this.updateListeners.clear();
    this.destroyed = true;
  }

  private createChain(dryRun: boolean): ChainedCommands {
    const queue: Array<{ readonly name: string; readonly args: readonly unknown[] }> = [];
    let ran = false;
    const chain: ChainedCommands = createCommandProxy<ChainedCommands>(
      (name) =>
        (...args: readonly unknown[]) => {
          queue.push({ name, args });
          return chain;
        },
      {
        command: (name: string, ...args: readonly unknown[]) => {
          queue.push({ name, args });
          return chain;
        },
        run: () => {
          if (ran) {
            throw new Error("A command chain can only run once");
          }
          ran = true;
          return this.runChain(queue, dryRun);
        }
      }
    );
    return chain;
  }

  /**
   * Runs `queue` in order, each command on the state the previous ones produced. Unless
   * `dryRun`, the resulting transactions are dispatched as one (see `combineTransactions`).
   */
  private runChain(
    queue: ReadonlyArray<{ readonly name: string; readonly args: readonly unknown[] }>,
    dryRun: boolean
  ): boolean {
    this.assertNotDestroyed();
    const startState = this._state;
    let state = startState;
    const steps: ChainStep[] = [];
    let succeeded = true;

    for (const { name, args } of queue) {
      const handler = this.commandMap.get(name);
      if (!handler) {
        if (dryRun) {
          succeeded = false;
          continue;
        }
        throw new Error(`Unknown command: ${name}`);
      }

      const context: EditorCommandContext = {
        editor: this,
        schema: this._schema,
        state,
        dispatch: (transaction: Transaction): void => {
          const result = state.applyTransaction(transaction);
          steps.push({ transaction, appended: result.transactions.slice(1) });
          state = result.state;
        }
      };
      succeeded = handler(context, ...args) && succeeded;
    }

    if (!dryRun && steps.length > 0) {
      this.dispatchTransaction(combineTransactions(startState, steps, state));
    }
    return succeeded;
  }

  private assertNotDestroyed(): void {
    if (this.destroyed) {
      throw new Error("LexionEditor instance has been destroyed");
    }
  }

  private emitUpdate(
    source: LexionEditorUpdateSource,
    transaction: Transaction | null,
    previousState: EditorState,
    docChanged: boolean
  ): void {
    if (this.updateListeners.size === 0) {
      return;
    }

    const event: LexionEditorUpdateEvent = {
      editor: this,
      source,
      transaction,
      previousState,
      state: this._state,
      docChanged
    };

    // Snapshot so listeners can unsubscribe (or subscribe) while being notified.
    for (const listener of [...this.updateListeners]) {
      listener(event);
    }
  }

  private parseDocument(document: JSONDocument): DocNode {
    return parseJSONDocument(this._schema, document);
  }

  private collectPlugins(): Plugin[] {
    const plugins: Plugin[] = [];
    for (const extension of sortExtensionsByPriority([...this.extensionsByKey.values()])) {
      plugins.push(...(this.extensionPluginsByKey.get(extension.key) ?? []));
    }
    return plugins;
  }

  private createState(document?: DocNode): EditorState {
    const plugins = this.collectPlugins();
    const config = document
      ? {
          schema: this._schema,
          doc: document,
          plugins
        }
      : {
          schema: this._schema,
          plugins
        };

    return EditorState.create(config);
  }

  /** Applies the current plugin set while keeping the document, selection, history and plugin state. */
  private reconfigureState(): EditorState {
    return this.initializeState(this._state.reconfigure({ plugins: this.collectPlugins() }));
  }

  /**
   * Applies the init transaction (see `LEXION_INIT_META`) to a freshly built state, so
   * plugins can normalize the document. It is never added to the undo history.
   */
  private initializeState(state: EditorState): EditorState {
    const transaction = state.tr.setMeta(LEXION_INIT_META, true).setMeta("addToHistory", false);
    return state.apply(transaction);
  }

  private addExtension(extension: LexionExtension): void {
    if (this.extensionsByKey.has(extension.key)) {
      throw new Error(`Extension already registered: ${extension.key}`);
    }

    const extensionCommands = extension.commands?.({ schema: this._schema }) ?? {};
    const commandNames = Object.keys(extensionCommands);

    for (const name of commandNames) {
      if (this.commandMap.has(name)) {
        throw new Error(`Command already registered: ${name}`);
      }
    }

    const pluginContext: PluginFactoryContext = { schema: this._schema };
    const createPlugins = extension.editorPlugins ?? extension.prosemirrorPlugins;
    const plugins = createPlugins?.(pluginContext) ?? [];

    const storage = extension.storage?.();

    this.extensionsByKey.set(extension.key, extension);
    if (extension.extensions?.length) {
      this.descendantKeysByKey.set(
        extension.key,
        flattenExtensions(extension.extensions).map((child) => child.key)
      );
    }
    if (extension.storage) {
      this.extensionStorage[extension.key] = storage;
    }
    this.extensionPluginsByKey.set(extension.key, plugins);

    for (const [name, handler] of Object.entries(extensionCommands)) {
      this.commandMap.set(name, handler);
    }

    this.extensionCommandsByKey.set(extension.key, commandNames);
  }

  /** Drops everything registered for an extension: commands, plugin instances and the entry itself. */
  private forgetExtension(key: string): void {
    for (const commandName of this.extensionCommandsByKey.get(key) ?? []) {
      this.commandMap.delete(commandName);
    }
    this.extensionCommandsByKey.delete(key);
    this.extensionPluginsByKey.delete(key);
    delete this.extensionStorage[key];
    this.descendantKeysByKey.delete(key);
    this.extensionsByKey.delete(key);
  }

  private createPluginLifecycleContext(): PluginLifecycleContext {
    return {
      editor: this,
      schema: this._schema
    };
  }

  private createStatusBarContext(): StatusBarContext {
    return {
      ...this.createPluginLifecycleContext(),
      state: this._state,
      doc: this._state.doc
    };
  }

  private runExtensionOnCreate(): void {
    const lifecycleContext = this.createPluginLifecycleContext();
    for (const extension of this.extensionsByKey.values()) {
      extension.onCreate?.(lifecycleContext);
    }
  }

  private registerCommands(commands: CommandMap): void {
    for (const [name, command] of Object.entries(commands)) {
      this.registerCommand(name, command);
    }
  }
}
