import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { Extension } from "@lexion-rte/core";

import { loadWebSpellChecker } from "./loader.js";
import type { WProofreaderInstance, WProofreaderOptions, WebSpellCheckerGlobal } from "./types.js";

export interface WProofreaderPluginState {
  /** Checking is on (the `toggleWProofreader` command turns it off and on). */
  readonly enabled: boolean;
}

type WProofreaderMeta = { readonly enabled: boolean } | { readonly ready: true };

export const wproofreaderPluginKey = new PluginKey<WProofreaderPluginState>("lexion-wproofreader");

declare module "@lexion-rte/core" {
  interface LexionCommands {
    /** Turns checking off and on, or sets it with `enabled`. */
    toggleWProofreader: [enabled?: boolean];
    /** Opens WProofreader's "Proofread in dialog" window for the editor's view. */
    openWProofreaderDialog: [];
    /** Opens WProofreader's settings window for the editor's view. */
    openWProofreaderSettings: [];
  }
}

const instances = new WeakMap<EditorView, WProofreaderInstance>();

/** The WProofreader instance checking `view` (`editor.view`), once it is ready. */
export const getWProofreader = (
  view: EditorView | null | undefined
): WProofreaderInstance | null => (view ? (instances.get(view) ?? null) : null);

/** Whether checking is on in `state` (`false` without the extension). */
export const isWProofreaderEnabled = (state: EditorState): boolean =>
  wproofreaderPluginKey.getState(state)?.enabled ?? false;

const definedEntries = (source: object, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(
    keys
      .map((key) => [key, (source as Record<string, unknown>)[key]] as const)
      .filter(([, value]) => value !== undefined)
  );

const serviceKeys = ["serviceId", "serviceProtocol", "serviceHost", "servicePort", "servicePath"];
const instanceKeys = [
  "lang",
  "autocorrect",
  "autocomplete",
  "enableGrammar",
  "enableBadgeButton",
  "theme"
];

const reportError = (options: WProofreaderOptions, error: unknown): void => {
  if (options.onError) {
    options.onError(error);
  } else {
    console.error(error);
  }
};

/** Runs one WProofreader instance for one mounted view, from mount to destroy. */
class WProofreaderView {
  private instance: WProofreaderInstance | null = null;
  private destroyed = false;
  // A new instance starts enabled.
  private active = true;

  public constructor(
    private readonly view: EditorView,
    private readonly options: WProofreaderOptions
  ) {
    const load =
      options.load ??
      (() =>
        loadWebSpellChecker({
          ...(options.bundleUrl ? { bundleUrl: options.bundleUrl } : {}),
          ...(options.nonce ? { nonce: options.nonce } : {}),
          config: { ...definedEntries(options, serviceKeys), ...(options.config ?? {}) }
        }));
    load().then(
      (wsc) => this.start(wsc),
      (error: unknown) => this.fail(error)
    );
  }

  private start(wsc: WebSpellCheckerGlobal): void {
    if (this.destroyed) {
      return;
    }
    try {
      wsc.init(
        {
          ...definedEntries(this.options, instanceKeys),
          ...(this.options.initOptions ?? {}),
          container: this.view.dom as HTMLElement
        },
        (instance) => this.ready(instance),
        (error) => this.fail(error)
      );
    } catch (error) {
      this.fail(error);
    }
  }

  private ready(instance: WProofreaderInstance): void {
    if (this.destroyed) {
      instance.destroy();
      return;
    }
    this.instance = instance;
    this.active = !instance.isDisabled();
    instances.set(this.view, instance);
    this.sync();
    this.options.onReady?.(instance, this.view);
    // Lets toolbars re-check the commands that need an instance.
    const meta: WProofreaderMeta = { ready: true };
    this.view.dispatch(
      this.view.state.tr.setMeta(wproofreaderPluginKey, meta).setMeta("addToHistory", false)
    );
  }

  private fail(error: unknown): void {
    if (!this.destroyed) {
      reportError(this.options, error);
    }
  }

  /** Enables or disables the instance to match the toggle and the view's read-only mode. */
  private sync(): void {
    const instance = this.instance;
    if (!instance) {
      return;
    }
    const wanted =
      isWProofreaderEnabled(this.view.state) &&
      (this.options.disableWhenReadOnly === false || this.view.editable);
    if (wanted === this.active) {
      return;
    }
    this.active = wanted;
    if (wanted) {
      instance.enable();
    } else {
      instance.disable();
    }
  }

  public update(): void {
    this.sync();
  }

  public destroy(): void {
    this.destroyed = true;
    instances.delete(this.view);
    const instance = this.instance;
    this.instance = null;
    try {
      instance?.destroy();
    } catch (error) {
      reportError(this.options, error);
    }
  }
}

const runOnInstance =
  (method: "openDialog" | "openSettings") =>
  ({
    editor,
    state,
    dispatch
  }: {
    readonly editor: { readonly view: EditorView | null };
    readonly state: EditorState;
    readonly dispatch?: unknown;
  }): boolean => {
    const instance = getWProofreader(editor.view);
    if (!instance || !isWProofreaderEnabled(state) || instance.isDisabled()) {
      return false;
    }
    if (dispatch) {
      instance[method]();
    }
    return true;
  };

/**
 * WebSpellChecker's WProofreader (spelling and grammar checking) on every view of the editor.
 * It loads the bundle once, starts an instance when a view is mounted (in the browser only),
 * destroys it with the view, and disables it while the view is read-only. You need your own
 * WebSpellChecker license.
 *
 * ```ts
 * new LexionEditor({
 *   extensions: [StarterKit, WProofreader.configure({ serviceId: "…", lang: "en_US" })]
 * });
 * ```
 */
export const WProofreader = Extension.create<WProofreaderOptions>({
  name: "wproofreader",
  addOptions: () => ({ enabled: true, disableWhenReadOnly: true }),
  addCommands: () => ({
    toggleWProofreader: ({ state, dispatch }, enabled) => {
      const current = wproofreaderPluginKey.getState(state);
      if (!current) {
        return false;
      }
      const meta: WProofreaderMeta = {
        enabled: typeof enabled === "boolean" ? enabled : !current.enabled
      };
      dispatch?.(state.tr.setMeta(wproofreaderPluginKey, meta).setMeta("addToHistory", false));
      return true;
    },
    openWProofreaderDialog: runOnInstance("openDialog"),
    openWProofreaderSettings: runOnInstance("openSettings")
  }),
  addEditorPlugins: ({ options }) => [
    new Plugin<WProofreaderPluginState>({
      key: wproofreaderPluginKey,
      state: {
        init: () => ({ enabled: options.enabled !== false }),
        apply: (tr, value) => {
          const meta = tr.getMeta(wproofreaderPluginKey) as WProofreaderMeta | undefined;
          return meta && "enabled" in meta && meta.enabled !== value.enabled
            ? { enabled: meta.enabled }
            : value;
        }
      },
      view: (view) => new WProofreaderView(view, options)
    })
  ]
});
