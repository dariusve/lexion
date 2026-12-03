import type { InputRule } from "prosemirror-inputrules";
import type { MarkSpec, NodeSpec, Schema } from "prosemirror-model";
import type { Command, Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";

import type { LexionBeforePasteEvent, LexionBeforePasteResult } from "./paste.js";
import type { PasteRule } from "./paste-rules.js";
import type {
  CommandMap,
  LexionEditor,
  LexionEditorEvents,
  LexionExtension,
  LexionGlobalAttributes,
  LexionStatusBarItem,
  PluginLifecycleContext,
  StatusBarContext
} from "./types.js";

/** `Partial` applied recursively to plain objects (arrays and functions are replaced whole). */
export type DeepPartial<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

/** Options type used when an extension declares none. */
export type EmptyOptions = Record<string, never>;

/** Context shared by every hook: the extension name and its resolved options. */
export interface ExtensionHookContext<Options> {
  readonly name: string;
  readonly options: Options;
}

/**
 * A hook receives its context plus `parent`: the same hook of the extension this one was
 * `extend()`ed from, called with the same context (or `undefined` when there is none).
 */
export type ExtensionHook<Context, Result> = (
  context: Context & { readonly parent: (() => Result) | undefined }
) => Result;

export interface SchemaHookContext<Options> extends ExtensionHookContext<Options> {
  readonly schema: Schema;
}

export interface LifecycleHookContext<Options, Storage>
  extends ExtensionHookContext<Options>, PluginLifecycleContext {
  /** This extension's storage in `editor`. */
  readonly storage: Storage;
}

export interface ExtensionConfig<Options = EmptyOptions, Storage = undefined> {
  /** Unique name. It is the extension `key` and, for nodes and marks, the type name. */
  readonly name: string;
  readonly priority?: number;
  readonly addOptions?: (context: {
    readonly name: string;
    readonly parent: (() => Options) | undefined;
  }) => Options;
  readonly addStorage?: ExtensionHook<ExtensionHookContext<Options>, Storage>;
  readonly addGlobalAttributes?: ExtensionHook<
    ExtensionHookContext<Options>,
    readonly LexionGlobalAttributes[]
  >;
  readonly addCommands?: ExtensionHook<SchemaHookContext<Options>, CommandMap>;
  readonly addEditorPlugins?: ExtensionHook<
    LifecycleHookContext<Options, Storage>,
    readonly Plugin[]
  >;
  readonly addStatusBarItems?: ExtensionHook<
    ExtensionHookContext<Options> & StatusBarContext & { readonly storage: Storage },
    readonly LexionStatusBarItem[]
  >;
  readonly onCreate?: ExtensionHook<LifecycleHookContext<Options, Storage>, void>;
  readonly onDestroy?: ExtensionHook<LifecycleHookContext<Options, Storage>, void>;
  /** Child extensions registered with this one (see `LexionExtension.extensions`). */
  readonly addExtensions?: ExtensionHook<ExtensionHookContext<Options>, readonly LexionExtension[]>;
  /** Key bindings: `({ editor }) => ({ "Mod-b": () => editor.commands.toggleBold() })`. */
  readonly addKeyboardShortcuts?: ExtensionHook<
    LifecycleHookContext<Options, Storage>,
    Readonly<Record<string, Command>>
  >;
  readonly addInputRules?: ExtensionHook<
    LifecycleHookContext<Options, Storage>,
    readonly InputRule[]
  >;
  readonly addPasteRules?: ExtensionHook<
    LifecycleHookContext<Options, Storage>,
    readonly PasteRule[]
  >;
  readonly onUpdate?: ExtensionHook<EventHookContext<Options, Storage, "update">, void>;
  readonly onSelectionUpdate?: ExtensionHook<
    EventHookContext<Options, Storage, "selectionUpdate">,
    void
  >;
  readonly onTransaction?: ExtensionHook<EventHookContext<Options, Storage, "transaction">, void>;
  readonly onFocus?: ExtensionHook<EventHookContext<Options, Storage, "focus">, void>;
  readonly onBlur?: ExtensionHook<EventHookContext<Options, Storage, "blur">, void>;
  /** Before clipboard content is pasted; see `LexionBeforePasteHook`. */
  readonly beforePaste?: ExtensionHook<
    LexionBeforePasteEvent & { readonly storage: Storage } & ExtensionHookContext<Options>,
    LexionBeforePasteResult | Promise<LexionBeforePasteResult>
  >;
}

/** Context of the event hooks: the event payload plus name, options and storage. */
export type EventHookContext<
  Options,
  Storage,
  Event extends keyof LexionEditorEvents
> = LexionEditorEvents[Event] & ExtensionHookContext<Options> & { readonly storage: Storage };

export interface NodeConfig<Options = EmptyOptions, Storage = undefined> extends ExtensionConfig<
  Options,
  Storage
> {
  /** The ProseMirror node spec for the node type called `name`. */
  readonly spec: ExtensionHook<ExtensionHookContext<Options>, NodeSpec>;
  /** Node view for this node type, used by every mounted view. */
  readonly addNodeView?: ExtensionHook<LifecycleHookContext<Options, Storage>, NodeViewConstructor>;
}

export interface MarkConfig<Options = EmptyOptions, Storage = undefined> extends ExtensionConfig<
  Options,
  Storage
> {
  /** The ProseMirror mark spec for the mark type called `name`. */
  readonly spec: ExtensionHook<ExtensionHookContext<Options>, MarkSpec>;
}

type AnyConfig = Partial<NodeConfig<unknown, unknown>> & { readonly name?: string };
type HookName = Exclude<keyof AnyConfig, "name" | "priority" | "addOptions">;
type Kind = "extension" | "node" | "mark";

/** Deep-merges plain objects; arrays and other values from `override` replace `base`. */
const mergeOptions = (base: unknown, override: unknown): unknown => {
  const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;

  if (!isPlainObject(base) || !isPlainObject(override)) {
    return override === undefined ? base : override;
  }
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    merged[key] = mergeOptions(base[key], value);
  }
  return merged;
};

/**
 * A `LexionExtension` built from a config. Immutable: `configure()` and `extend()` return
 * new instances, so one definition can be configured differently per editor.
 */
export class LexionExtensionDefinition<
  Options = EmptyOptions,
  Storage = undefined
> implements LexionExtension {
  public readonly key: string;
  public readonly options: Options;
  public readonly priority?: number;
  public readonly nodes?: Readonly<Record<string, NodeSpec>>;
  public readonly marks?: Readonly<Record<string, MarkSpec>>;
  public readonly globalAttributes?: readonly LexionGlobalAttributes[];
  public readonly storage?: () => unknown;
  public readonly extensions?: readonly LexionExtension[];
  public readonly commands?: NonNullable<LexionExtension["commands"]>;
  public readonly editorPlugins?: NonNullable<LexionExtension["editorPlugins"]>;
  public readonly statusBarItems?: NonNullable<LexionExtension["statusBarItems"]>;
  public readonly onCreate?: NonNullable<LexionExtension["onCreate"]>;
  public readonly onDestroy?: NonNullable<LexionExtension["onDestroy"]>;
  public readonly keyboardShortcuts?: NonNullable<LexionExtension["keyboardShortcuts"]>;
  public readonly inputRules?: NonNullable<LexionExtension["inputRules"]>;
  public readonly pasteRules?: NonNullable<LexionExtension["pasteRules"]>;
  public readonly nodeViews?: NonNullable<LexionExtension["nodeViews"]>;
  public readonly onUpdate?: NonNullable<LexionExtension["onUpdate"]>;
  public readonly onSelectionUpdate?: NonNullable<LexionExtension["onSelectionUpdate"]>;
  public readonly onTransaction?: NonNullable<LexionExtension["onTransaction"]>;
  public readonly onFocus?: NonNullable<LexionExtension["onFocus"]>;
  public readonly onBlur?: NonNullable<LexionExtension["onBlur"]>;
  public readonly beforePaste?: NonNullable<LexionExtension["beforePaste"]>;

  /** @internal Use `Extension.create`, `Node.create` or `Mark.create`. */
  public constructor(
    private readonly kind: Kind,
    private readonly config: AnyConfig,
    private readonly parentDefinition: LexionExtensionDefinition<unknown, unknown> | undefined,
    private readonly optionOverrides: unknown
  ) {
    const name = config.name ?? parentDefinition?.key;
    if (!name) {
      throw new Error("Extension config requires a name");
    }
    this.key = name;
    this.options = this.resolveOptions() as Options;

    const priority = config.priority ?? parentDefinition?.priority;
    if (priority !== undefined) {
      this.priority = priority;
    }

    const base = { name, options: this.options };

    if (kind === "node" && this.hasHook("spec")) {
      this.nodes = { [name]: this.callHook("spec", base) as NodeSpec };
    }
    if (kind === "mark" && this.hasHook("spec")) {
      this.marks = { [name]: this.callHook("spec", base) as MarkSpec };
    }
    if (this.hasHook("addGlobalAttributes")) {
      this.globalAttributes = this.callHook(
        "addGlobalAttributes",
        base
      ) as readonly LexionGlobalAttributes[];
    }
    if (this.hasHook("addExtensions")) {
      this.extensions = this.callHook("addExtensions", base) as readonly LexionExtension[];
    }
    if (this.hasHook("addStorage")) {
      this.storage = () => this.callHook("addStorage", base);
    }
    if (this.hasHook("addCommands")) {
      this.commands = ({ schema }) =>
        this.callHook("addCommands", { ...base, schema }) as CommandMap;
    }
    if (this.hasHook("addEditorPlugins")) {
      this.editorPlugins = (context) =>
        this.callHook("addEditorPlugins", {
          ...context,
          ...base,
          storage: this.storageOf(context.editor)
        }) as readonly Plugin[];
    }
    if (this.hasHook("addStatusBarItems")) {
      this.statusBarItems = (context) =>
        this.callHook("addStatusBarItems", {
          ...context,
          ...base,
          storage: this.storageOf(context.editor)
        }) as readonly LexionStatusBarItem[];
    }
    const editorContext = (context: PluginLifecycleContext): object => ({
      ...context,
      ...base,
      storage: this.storageOf(context.editor)
    });
    if (this.hasHook("addKeyboardShortcuts")) {
      this.keyboardShortcuts = (context) =>
        this.callHook("addKeyboardShortcuts", editorContext(context)) as Readonly<
          Record<string, Command>
        >;
    }
    if (this.hasHook("addInputRules")) {
      this.inputRules = (context) =>
        this.callHook("addInputRules", editorContext(context)) as readonly InputRule[];
    }
    if (this.hasHook("addPasteRules")) {
      this.pasteRules = (context) =>
        this.callHook("addPasteRules", editorContext(context)) as readonly PasteRule[];
    }
    if (kind === "node" && this.hasHook("addNodeView")) {
      this.nodeViews = (context) => ({
        [name]: this.callHook("addNodeView", editorContext(context)) as NodeViewConstructor
      });
    }
    for (const hook of [
      "onUpdate",
      "onSelectionUpdate",
      "onTransaction",
      "onFocus",
      "onBlur"
    ] as const) {
      if (this.hasHook(hook)) {
        (this as unknown as Record<string, unknown>)[hook] = (payload: {
          editor: LexionEditor;
        }) => {
          this.callHook(hook, { ...payload, ...base, storage: this.storageOf(payload.editor) });
        };
      }
    }
    if (this.hasHook("beforePaste")) {
      this.beforePaste = (event) =>
        this.callHook("beforePaste", {
          ...event,
          ...base,
          storage: this.storageOf(event.editor)
        }) as LexionBeforePasteResult | Promise<LexionBeforePasteResult>;
    }
    if (this.hasHook("onCreate")) {
      this.onCreate = (context) => {
        this.callHook("onCreate", { ...context, ...base, storage: this.storageOf(context.editor) });
      };
    }
    if (this.hasHook("onDestroy")) {
      this.onDestroy = (context) => {
        this.callHook("onDestroy", {
          ...context,
          ...base,
          storage: this.storageOf(context.editor)
        });
      };
    }
  }

  /** Returns a copy with `options` deep-merged over the current options. */
  public configure(
    options: DeepPartial<Options> = {} as DeepPartial<Options>
  ): LexionExtensionDefinition<Options, Storage> {
    return new LexionExtensionDefinition<Options, Storage>(
      this.kind,
      this.config,
      this.parentDefinition,
      mergeOptions(this.optionOverrides, options)
    );
  }

  /**
   * Returns a new extension based on this one. Hooks it defines replace this one's and can
   * call the original through `context.parent`; hooks it leaves out are inherited.
   */
  public extend<NextOptions = Options, NextStorage = Storage>(
    config: Partial<
      Omit<NodeConfig<NextOptions, NextStorage>, "addOptions" | "addStorage"> & {
        readonly addOptions: (context: {
          readonly name: string;
          readonly parent: (() => Options) | undefined;
        }) => NextOptions;
        readonly addStorage: ExtensionHook<ExtensionHookContext<NextOptions>, NextStorage>;
      }
    > = {}
  ): LexionExtensionDefinition<NextOptions, NextStorage> {
    return new LexionExtensionDefinition<NextOptions, NextStorage>(
      this.kind,
      config as unknown as AnyConfig,
      this as LexionExtensionDefinition<unknown, unknown>,
      undefined
    );
  }

  /** This extension's storage in `editor`. */
  public storageOf(editor: LexionEditor): Storage {
    return editor.storage[this.key] as Storage;
  }

  private resolveOptions(): unknown {
    const parentOptions = this.parentDefinition?.options;
    const own = this.config.addOptions
      ? this.config.addOptions({
          name: this.config.name ?? this.parentDefinition?.key ?? "",
          parent: this.parentDefinition ? () => parentOptions : undefined
        })
      : parentOptions;
    return mergeOptions(own ?? {}, this.optionOverrides);
  }

  private hasHook(hook: HookName): boolean {
    return this.config[hook] !== undefined || (this.parentDefinition?.hasHook(hook) ?? false);
  }

  /** Runs `hook` from the nearest definition that has it, with `parent` bound to the next one. */
  private callHook(hook: HookName, context: object): unknown {
    const own = this.config[hook] as ExtensionHook<object, unknown> | undefined;
    const parent = this.parentDefinition;
    if (!own) {
      return parent?.callHook(hook, context);
    }
    const parentCall =
      parent && parent.hasHook(hook) ? () => parent.callHook(hook, context) : undefined;
    return own({ ...context, parent: parentCall });
  }
}

const createDefinition = <Options, Storage>(
  kind: Kind,
  config: AnyConfig
): LexionExtensionDefinition<Options, Storage> =>
  new LexionExtensionDefinition<Options, Storage>(kind, config, undefined, undefined);

/** Defines a behavior-only extension (commands, plugins, global attributes, storage…). */
export const Extension = {
  create: <Options = EmptyOptions, Storage = undefined>(
    config: ExtensionConfig<Options, Storage>
  ): LexionExtensionDefinition<Options, Storage> =>
    createDefinition<Options, Storage>("extension", config as unknown as AnyConfig)
};

/** Defines an extension that adds the node type `config.name` to the schema. */
export const Node = {
  create: <Options = EmptyOptions, Storage = undefined>(
    config: NodeConfig<Options, Storage>
  ): LexionExtensionDefinition<Options, Storage> =>
    createDefinition<Options, Storage>("node", config as unknown as AnyConfig)
};

/** Defines an extension that adds the mark type `config.name` to the schema. */
export const Mark = {
  create: <Options = EmptyOptions, Storage = undefined>(
    config: MarkConfig<Options, Storage>
  ): LexionExtensionDefinition<Options, Storage> =>
    createDefinition<Options, Storage>("mark", config as unknown as AnyConfig)
};
