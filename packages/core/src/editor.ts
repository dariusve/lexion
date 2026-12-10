import type { Node as DocNode, Schema } from "prosemirror-model";
import { inputRules } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import {
  AllSelection,
  EditorState,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type Transaction
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { resolveBrandingStatusItem } from "./branding.js";
import { combineTransactions, type ChainStep } from "./command-chain.js";
import { PasteController, type LexionBeforePasteHook } from "./paste.js";
import { createPasteRulesPlugin } from "./paste-rules.js";
import { LEXION_INIT_META, parseJSONDocument } from "./document.js";
import { repairJSONDocument } from "./repair.js";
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
  FocusPosition,
  JSONDocument,
  LexionCommandArgs,
  LexionEditor as LexionEditorContract,
  LexionContentErrorEvent,
  LexionEditorOptions,
  LexionEditorUpdateEvent,
  LexionEditorUpdateListener,
  LexionEditorUpdateSource,
  LexionEditorEventHandler,
  LexionEditorEventName,
  LexionEditorEvents,
  LexionExtension,
  LexionHTMLConverter,
  LexionHTMLParseOptions,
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
): T => {
  const cache = new Map<string, (...args: readonly unknown[]) => unknown>();
  return new Proxy(fixed, {
    get: (target, property) => {
      if (typeof property !== "string" || property === "then") {
        return undefined;
      }
      if (property in target) {
        return target[property];
      }
      let fn = cache.get(property);
      if (fn === undefined) {
        fn = forCommand(property);
        cache.set(property, fn);
      }
      return fn;
    }
  }) as T;
};

/** The `LexionExtension` hook called for each editor event. */
const extensionEventHooks: Partial<
  Record<
    LexionEditorEventName,
    "onUpdate" | "onSelectionUpdate" | "onTransaction" | "onFocus" | "onBlur"
  >
> = {
  update: "onUpdate",
  selectionUpdate: "onSelectionUpdate",
  transaction: "onTransaction",
  focus: "onFocus",
  blur: "onBlur"
};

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
  private readonly eventHandlers: Map<LexionEditorEventName, Set<(payload: never) => void>>;
  /** Views currently showing this editor, in mount order (tracked by `corePlugin`). */
  private readonly mountedViews: EditorView[];
  private readonly focusedViews: Set<EditorView>;
  /** Internal plugin, always first: tracks mounted views and focus. Created once. */
  private readonly corePlugin: Plugin;
  /** `beforePaste` hooks and `insertContent` as a paste. Its plugin is always last. */
  private readonly pasteController: PasteController;
  private readonly beforePasteOption: LexionBeforePasteHook | undefined;
  private readonly brandingItem: LexionStatusBarItem | null;
  private destroyed: boolean;
  private readonly invalidContent: "throw" | "recover";
  private readonly onContentError: LexionEditorOptions["onContentError"];
  private converter: LexionHTMLConverter | null;
  /** Content errors found during construction, emitted once handlers can be registered. */
  private pendingContentErrors: LexionContentErrorEvent[] | null = [];
  /** Cached priority-sorted extensions with hooks per event; cleared when extensions change. */
  private readonly eventHooksCache = new Map<LexionEditorEventName, readonly LexionExtension[]>();
  private readonly commandsProxy: SingleCommands;
  private readonly canProxy: CanCommands;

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
    this.eventHandlers = new Map();
    this.mountedViews = [];
    this.focusedViews = new Set();
    this.corePlugin = this.createCorePlugin();
    this.brandingItem = resolveBrandingStatusItem(options.branding);
    this.destroyed = false;
    this.invalidContent = options.invalidContent ?? "throw";
    this.onContentError = options.onContentError;
    this.beforePasteOption = options.beforePaste;
    this.converter = options.html ?? null;
    this.commandsProxy = createCommandProxy<SingleCommands>(
      (name) =>
        (...args: readonly unknown[]) =>
          this.execute(name, ...(args as LexionCommandArgs<string>))
    );
    this.canProxy = createCommandProxy<CanCommands>(
      (name) =>
        (...commandArgs: readonly unknown[]) =>
          this.can(name, ...(commandArgs as LexionCommandArgs<string>)),
      { chain: () => this.createChain(true) }
    );
    this.pasteController = new PasteController({
      editor: this,
      state: () => this._state,
      view: () => this.view,
      views: () => this.mountedViews,
      hooks: () => this.beforePasteHooks(),
      dispatch: (transaction) => this.dispatchTransaction(transaction),
      reportError: (error) => this.emit("pasteError", { editor: this, error })
    });

    this.commandMap.set("focus", (context, position) =>
      this.runFocus(context, position as FocusPosition | undefined)
    );
    this.commandMap.set("deleteRange", (context, range) => {
      const { from, to } = (range ?? {}) as { from?: unknown; to?: unknown };
      const size = context.state.doc.content.size;
      if (
        typeof from !== "number" ||
        typeof to !== "number" ||
        from < 0 ||
        to > size ||
        from > to
      ) {
        return false;
      }
      context.dispatch?.(context.state.tr.delete(from, to));
      return true;
    });
    this.commandMap.set("insertContent", (context, content, options) =>
      this.pasteController.insertContent(
        context,
        content,
        (options ?? {}) as Parameters<PasteController["insertContent"]>[2]
      )
    );
    this.registerCommands(options.commands ?? {});

    for (const extension of flattenExtensions(optionsExtensions)) {
      this.addExtension(extension);
    }

    const initialDoc = options.doc ? this.parseDocument(options.doc) : undefined;
    this._state = this.initializeState(this.createState(initialDoc));
    this.runExtensionOnCreate();
    // Deferred so handlers registered right after construction receive it.
    void Promise.resolve().then(() => {
      if (!this.destroyed) {
        this.emit("create", { editor: this });
        for (const event of this.pendingContentErrors ?? []) {
          this.emit("contentError", event);
        }
      }
      this.pendingContentErrors = null;
    });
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

  public get htmlConverter(): LexionHTMLConverter | null {
    return this.converter;
  }

  public setHTMLConverter(converter: LexionHTMLConverter | null): void {
    this.assertNotDestroyed();
    this.converter = converter;
  }

  public getHTML(): string {
    this.assertNotDestroyed();
    return this.requireHTMLConverter().serialize(this._state.doc, this._schema);
  }

  public setContent(content: string | JSONDocument, options?: LexionHTMLParseOptions): void {
    this.assertNotDestroyed();
    if (typeof content !== "string") {
      this.setJSON(content);
      return;
    }
    this.replaceDocument(this.requireHTMLConverter().parse(content, this._schema, options));
  }

  public setJSON(document: JSONDocument): void {
    this.assertNotDestroyed();
    this.replaceDocument(this.parseDocument(document));
  }

  public setDocument(document: DocNode): void {
    this.assertNotDestroyed();
    if (document.type.schema !== this._schema) {
      throw new Error("Document schema does not match editor schema");
    }
    this.replaceDocument(document);
  }

  public dispatchTransaction(transaction: Transaction): void {
    this.assertNotDestroyed();
    const previousState = this._state;
    this._state = this._state.apply(transaction);
    this.pasteController.mapThrough(transaction);
    this.emitUpdate("transaction", transaction, previousState, transaction.docChanged);
    this.emit("transaction", { editor: this, transaction });
    this.emitStateEvents(transaction, previousState, transaction.docChanged);
  }

  public on<E extends LexionEditorEventName>(
    event: E,
    handler: LexionEditorEventHandler<E>
  ): () => void {
    this.assertNotDestroyed();
    let handlers = this.eventHandlers.get(event);
    if (!handlers) {
      handlers = new Set();
      this.eventHandlers.set(event, handlers);
    }
    handlers.add(handler as (payload: never) => void);
    return () => {
      this.off(event, handler);
    };
  }

  public off<E extends LexionEditorEventName>(
    event: E,
    handler: LexionEditorEventHandler<E>
  ): void {
    this.eventHandlers.get(event)?.delete(handler as (payload: never) => void);
  }

  public get view(): EditorView | null {
    this.assertNotDestroyed();
    return this.mountedViews[this.mountedViews.length - 1] ?? null;
  }

  public get isFocused(): boolean {
    this.assertNotDestroyed();
    return this.focusedViews.size > 0;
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
      return this.canProxy;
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
    return this.commandsProxy;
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

    this.emit("destroy", { editor: this });
    this.pasteController.abortAll();
    const lifecycleContext = this.createPluginLifecycleContext();
    for (const extension of [...this.extensionsByKey.values()].reverse()) {
      extension.onDestroy?.(lifecycleContext);
    }

    this.commandMap.clear();
    this.extensionCommandsByKey.clear();
    this.extensionPluginsByKey.clear();
    this.extensionsByKey.clear();
    this.eventHooksCache.clear();
    this.descendantKeysByKey.clear();
    for (const key of Object.keys(this.extensionStorage)) {
      delete this.extensionStorage[key];
    }
    this.updateListeners.clear();
    this.eventHandlers.clear();
    this.mountedViews.length = 0;
    this.focusedViews.clear();
    this.destroyed = true;
  }

  /**
   * The plugins of one extension, in this order: key bindings, `editorPlugins`, input
   * rules, paste rules, node views.
   */
  private createExtensionPlugins(extension: LexionExtension): Plugin[] {
    const pluginContext: PluginFactoryContext = { schema: this._schema };
    const hookContext = this.createPluginLifecycleContext();
    const plugins: Plugin[] = [];

    const shortcuts = extension.keyboardShortcuts?.(hookContext);
    if (shortcuts && Object.keys(shortcuts).length > 0) {
      plugins.push(keymap(shortcuts));
    }
    if (extension.editorPlugins) {
      plugins.push(...extension.editorPlugins(hookContext));
    } else {
      plugins.push(...(extension.prosemirrorPlugins?.(pluginContext) ?? []));
    }
    const rules = extension.inputRules?.(hookContext) ?? [];
    if (rules.length > 0) {
      plugins.push(inputRules({ rules: [...rules] }));
    }
    const pasteRules = extension.pasteRules?.(hookContext) ?? [];
    if (pasteRules.length > 0) {
      plugins.push(createPasteRulesPlugin(pasteRules));
    }
    const nodeViews = extension.nodeViews?.(hookContext);
    if (nodeViews && Object.keys(nodeViews).length > 0) {
      plugins.push(
        new Plugin({
          key: new PluginKey(`lexion-node-views-${extension.key}`),
          props: { nodeViews }
        })
      );
    }
    return plugins;
  }

  private beforePasteHooks(): LexionBeforePasteHook[] {
    const hooks: LexionBeforePasteHook[] = [];
    for (const extension of sortExtensionsByPriority([...this.extensionsByKey.values()])) {
      if (extension.beforePaste) {
        hooks.push(extension.beforePaste);
      }
    }
    if (this.beforePasteOption) {
      hooks.push(this.beforePasteOption);
    }
    return hooks;
  }

  private createCorePlugin(): Plugin {
    return new Plugin({
      key: new PluginKey("lexion-core"),
      view: (view) => {
        this.mountedViews.push(view);
        return {
          destroy: () => {
            const index = this.mountedViews.indexOf(view);
            if (index >= 0) {
              this.mountedViews.splice(index, 1);
            }
            this.focusedViews.delete(view);
          }
        };
      },
      props: {
        handleDOMEvents: {
          focus: (view, event) => {
            this.focusedViews.add(view);
            this.emit("focus", { editor: this, view, event });
            return false;
          },
          blur: (view, event) => {
            this.focusedViews.delete(view);
            this.emit("blur", { editor: this, view, event });
            return false;
          }
        }
      }
    });
  }

  private runFocus(context: EditorCommandContext, position: FocusPosition | undefined): boolean {
    const view = this.mountedViews[this.mountedViews.length - 1];
    if (!view) {
      return false;
    }
    if (!context.dispatch) {
      return true;
    }

    if (position !== undefined) {
      const { doc } = context.state;
      const selection =
        position === "start"
          ? Selection.atStart(doc)
          : position === "end"
            ? Selection.atEnd(doc)
            : position === "all"
              ? new AllSelection(doc)
              : TextSelection.near(doc.resolve(Math.max(0, Math.min(position, doc.content.size))));
      context.dispatch(context.state.tr.setSelection(selection).scrollIntoView());
    }
    view.focus();
    return true;
  }

  /** `selectionUpdate` and `update` events after a state change. */
  private emitStateEvents(
    transaction: Transaction | null,
    previousState: EditorState,
    docChanged: boolean
  ): void {
    if (!previousState.selection.eq(this._state.selection)) {
      this.emit("selectionUpdate", { editor: this, transaction });
    }
    if (docChanged) {
      this.emit("update", { editor: this, transaction });
    }
  }

  /** Calls the matching extension hooks (by priority), then the `on()` handlers. */
  private emit<E extends LexionEditorEventName>(event: E, payload: LexionEditorEvents[E]): void {
    const hookName = extensionEventHooks[event];
    if (hookName) {
      let extensions = this.eventHooksCache.get(event);
      if (extensions === undefined) {
        extensions = sortExtensionsByPriority(
          [...this.extensionsByKey.values()].filter((ext) => ext[hookName] !== undefined)
        );
        this.eventHooksCache.set(event, extensions);
      }
      for (const extension of extensions) {
        (extension[hookName] as (payload: LexionEditorEvents[E]) => void)(payload);
      }
    }
    const handlers = this.eventHandlers.get(event);
    if (handlers && handlers.size > 0) {
      for (const handler of [...handlers]) {
        (handler as LexionEditorEventHandler<E>)(payload);
      }
    }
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

  private requireHTMLConverter(): LexionHTMLConverter {
    if (!this.converter) {
      throw new Error(
        "This editor has no HTML converter. Mount it with @lexion-rte/web (or a framework " +
          "adapter), or pass `html` (serverHTMLConverter from @lexion-rte/tools/server) " +
          "to the LexionEditor constructor."
      );
    }
    return this.converter;
  }

  private replaceDocument(nextDocument: DocNode): void {
    this.pasteController.abortAll();
    const previousState = this._state;
    this._state = this.initializeState(this.createState(nextDocument));
    const docChanged = !previousState.doc.eq(this._state.doc);
    this.emitUpdate("setJSON", null, previousState, docChanged);
    this.emitStateEvents(null, previousState, docChanged);
  }

  private parseDocument(document: JSONDocument): DocNode {
    try {
      return parseJSONDocument(this._schema, document);
    } catch (error) {
      const recover = this.invalidContent === "recover";
      const repaired = recover ? repairJSONDocument(this._schema, document) : null;
      const event: LexionContentErrorEvent = {
        editor: this,
        error: error instanceof Error ? error : new Error(String(error)),
        content: document,
        problems: repaired?.problems ?? [],
        recovered: recover
      };
      this.onContentError?.(event);
      if (this.pendingContentErrors) {
        this.pendingContentErrors.push(event);
      } else {
        this.emit("contentError", event);
      }
      if (!repaired) {
        throw error;
      }
      return repaired.doc;
    }
  }

  private collectPlugins(): Plugin[] {
    const plugins: Plugin[] = [this.corePlugin];
    for (const extension of sortExtensionsByPriority([...this.extensionsByKey.values()])) {
      plugins.push(...(this.extensionPluginsByKey.get(extension.key) ?? []));
    }
    // Last, so extensions' own paste handlers (file uploads…) run first.
    plugins.push(this.pasteController.plugin);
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

    // Storage first, so hooks creating plugins can read it.
    if (extension.storage) {
      this.extensionStorage[extension.key] = extension.storage();
    }
    let plugins: Plugin[];
    try {
      plugins = this.createExtensionPlugins(extension);
    } catch (error) {
      delete this.extensionStorage[extension.key];
      throw error;
    }

    this.extensionsByKey.set(extension.key, extension);
    this.eventHooksCache.clear();
    if (extension.extensions?.length) {
      this.descendantKeysByKey.set(
        extension.key,
        flattenExtensions(extension.extensions).map((child) => child.key)
      );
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
    this.eventHooksCache.clear();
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
