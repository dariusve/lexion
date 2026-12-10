import type { JSONDocument, LexionEditor } from "@lexion-rte/core";
import {
  createLexionWebEditor,
  type LexionAccessibilityOptions,
  type LexionWebEditor,
  type LexionWebEditorOptions,
  type LexionWebEditorUpdateOptions
} from "@lexion-rte/web";

/** Options for creating a {@link LexionAstroAdapter}. */
export interface LexionAstroAdapterOptions extends LexionAccessibilityOptions {
  readonly editor?: LexionEditor;
  readonly value?: JSONDocument;
  readonly defaultValue?: JSONDocument;
  readonly readOnly?: boolean;
  readonly onChange?: (value: JSONDocument, editor: LexionEditor) => void;
  readonly onReady?: (editor: LexionEditor) => void;
}

/** Options accepted by {@link LexionAstroAdapter.update}. */
export interface LexionAstroAdapterUpdateOptions {
  readonly value?: JSONDocument;
  readonly readOnly?: boolean;
  readonly onChange?: (value: JSONDocument, editor: LexionEditor) => void;
}

const hasOwn = (value: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(value, key);

/**
 * Client-side mounting adapter for using Lexion in Astro scripts.
 */
export class LexionAstroAdapter {
  private readonly initialOptions: LexionAstroAdapterOptions;
  private webEditor: LexionWebEditor | null = null;
  private currentValue: JSONDocument | undefined;
  private currentReadOnly: boolean;
  private currentOnChange: ((value: JSONDocument, editor: LexionEditor) => void) | undefined;

  public constructor(options: LexionAstroAdapterOptions = {}) {
    this.initialOptions = options;
    this.currentValue = options.value;
    this.currentReadOnly = options.readOnly ?? false;
    this.currentOnChange = options.onChange;
  }

  /** Mounts the editor into `element`, replacing any previously mounted instance. */
  public mount(element: HTMLElement): void {
    this.destroy();
    this.webEditor = createLexionWebEditor(this.buildWebEditorOptions(element));
  }

  /** Updates controlled value, read-only state, or change callback. */
  public update(options: LexionAstroAdapterUpdateOptions): void {
    if (options.onChange !== undefined) {
      this.currentOnChange = options.onChange;
    }

    if (options.readOnly !== undefined) {
      this.currentReadOnly = options.readOnly;
    }

    if (options.value !== undefined) {
      this.currentValue = options.value;
    }

    if (!this.webEditor) {
      return;
    }

    const updateOptions: { value?: JSONDocument; readOnly?: boolean } = {
      ...(hasOwn(options, "value") && options.value !== undefined ? { value: options.value } : {}),
      ...(hasOwn(options, "readOnly") && options.readOnly !== undefined
        ? { readOnly: options.readOnly }
        : {})
    };
    if (Object.keys(updateOptions).length > 0) {
      this.webEditor.update(updateOptions as LexionWebEditorUpdateOptions);
    }
  }

  /** Returns the active `LexionEditor` instance, or `null` when unmounted. */
  public get editor(): LexionEditor | null {
    return this.webEditor?.editor ?? null;
  }

  /** Executes a registered editor command; throws if called before `mount()`. */
  public execute(command: string, ...args: readonly unknown[]): boolean {
    if (!this.webEditor) {
      throw new Error("LexionAstroAdapter is not mounted. Call mount(element) before execute().");
    }

    return this.webEditor.execute(command, ...args);
  }

  /** Destroys the mounted web editor instance. */
  public destroy(): void {
    this.webEditor?.destroy();
    this.webEditor = null;
  }

  private buildWebEditorOptions(element: HTMLElement): LexionWebEditorOptions {
    return {
      element,
      readOnly: this.currentReadOnly,
      onChange: (value, editor) => {
        this.currentValue = value;
        this.currentOnChange?.(value, editor);
      },
      ...(this.initialOptions.editor !== undefined ? { editor: this.initialOptions.editor } : {}),
      ...(this.currentValue !== undefined ? { value: this.currentValue } : {}),
      ...(this.initialOptions.defaultValue !== undefined
        ? { defaultValue: this.initialOptions.defaultValue }
        : {}),
      ...(this.initialOptions.onReady !== undefined
        ? { onReady: this.initialOptions.onReady }
        : {}),
      ...(this.initialOptions.ariaLabel !== undefined
        ? { ariaLabel: this.initialOptions.ariaLabel }
        : {}),
      ...(this.initialOptions.ariaLabelledBy !== undefined
        ? { ariaLabelledBy: this.initialOptions.ariaLabelledBy }
        : {})
    };
  }
}

/** Options for {@link mountLexionAstroEditor}. */
export interface LexionAstroMountOptions extends LexionAstroAdapterOptions {
  readonly element: HTMLElement;
}

/** Creates a {@link LexionAstroAdapter} and immediately mounts it into `options.element`. */
export const mountLexionAstroEditor = (options: LexionAstroMountOptions): LexionAstroAdapter => {
  const adapter = new LexionAstroAdapter(options);
  adapter.mount(options.element);
  return adapter;
};
