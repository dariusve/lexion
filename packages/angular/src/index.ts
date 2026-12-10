import type { JSONDocument, LexionEditor } from "@lexion-rte/core";
import {
  createLexionWebEditor,
  type LexionAccessibilityOptions,
  type LexionWebEditor,
  type LexionWebEditorOptions,
  type LexionWebEditorUpdateOptions
} from "@lexion-rte/web";

/** Options for creating a {@link LexionAngularAdapter}. */
export interface LexionAngularAdapterOptions extends LexionAccessibilityOptions {
  readonly editor?: LexionEditor;
  readonly value?: JSONDocument;
  readonly defaultValue?: JSONDocument;
  readonly readOnly?: boolean;
  readonly onChange?: (value: JSONDocument, editor: LexionEditor) => void;
  readonly onReady?: (editor: LexionEditor) => void;
}

/** Options accepted by {@link LexionAngularAdapter.update}. */
export interface LexionAngularAdapterUpdateOptions {
  readonly value?: JSONDocument;
  readonly readOnly?: boolean;
  readonly onChange?: (value: JSONDocument, editor: LexionEditor) => void;
}

/** Callback registered by Angular Forms (`ControlValueAccessor.registerOnChange`). */
export type LexionAngularOnChange = (value: JSONDocument) => void;
/** Callback registered by Angular Forms (`ControlValueAccessor.registerOnTouched`). */
export type LexionAngularOnTouched = () => void;

const noopChange: LexionAngularOnChange = () => {};
const noopTouched: LexionAngularOnTouched = () => {};
const hasOwn = (value: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(value, key);

/**
 * Angular lifecycle and `ControlValueAccessor` adapter for mounting a Lexion editor.
 */
export class LexionAngularAdapter {
  private readonly initialOptions: LexionAngularAdapterOptions;
  private webEditor: LexionWebEditor | null = null;
  private host: HTMLElement | null = null;
  private currentValue: JSONDocument | undefined;
  private currentReadOnly: boolean;
  private currentOnChange: ((value: JSONDocument, editor: LexionEditor) => void) | undefined;
  private formOnChange: LexionAngularOnChange;
  private formOnTouched: LexionAngularOnTouched;

  public constructor(options: LexionAngularAdapterOptions = {}) {
    this.initialOptions = options;
    this.currentValue = options.value;
    this.currentReadOnly = options.readOnly ?? false;
    this.currentOnChange = options.onChange;
    this.formOnChange = noopChange;
    this.formOnTouched = noopTouched;
  }

  /** Mounts the underlying web editor into `element` (detaching any previous host). */
  public attach(element: HTMLElement): void {
    if (this.host === element && this.webEditor) {
      return;
    }

    this.detach();

    this.host = element;
    element.addEventListener("focusout", this.handleFocusOut);
    this.webEditor = createLexionWebEditor(this.buildWebEditorOptions(element));
  }

  /** Unmounts the editor and removes host listeners. */
  public detach(): void {
    if (this.host) {
      this.host.removeEventListener("focusout", this.handleFocusOut);
      this.host = null;
    }

    this.webEditor?.destroy();
    this.webEditor = null;
  }

  /** Registers the Angular Forms change callback. */
  public registerOnChange(handler: LexionAngularOnChange): void {
    this.formOnChange = handler;
  }

  /** Registers the Angular Forms touched callback (invoked on `focusout`). */
  public registerOnTouched(handler: LexionAngularOnTouched): void {
    this.formOnTouched = handler;
  }

  /** Manually notifies Angular Forms that the control was touched. */
  public markAsTouched(): void {
    this.formOnTouched();
  }

  /** Sets the editor document from Angular Forms (`ControlValueAccessor.writeValue`). */
  public writeValue(value: JSONDocument): void {
    this.currentValue = value;
    this.webEditor?.update({ value });
  }

  /** Toggles read-only mode from Angular Forms (`ControlValueAccessor.setDisabledState`). */
  public setDisabledState(disabled: boolean): void {
    this.currentReadOnly = disabled;
    this.webEditor?.update({ readOnly: disabled });
  }

  /** Updates controlled value, read-only state, or change callback. */
  public update(options: LexionAngularAdapterUpdateOptions): void {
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

  /** Returns the active `LexionEditor` instance, or `null` when detached. */
  public get editor(): LexionEditor | null {
    return this.webEditor?.editor ?? null;
  }

  /** Detaches and destroys the mounted editor. */
  public destroy(): void {
    this.detach();
  }

  private readonly handleChange = (value: JSONDocument, editor: LexionEditor): void => {
    this.currentValue = value;
    this.currentOnChange?.(value, editor);
    this.formOnChange(value);
  };

  private readonly handleFocusOut = (): void => {
    this.formOnTouched();
  };

  private buildWebEditorOptions(element: HTMLElement): LexionWebEditorOptions {
    return {
      element,
      readOnly: this.currentReadOnly,
      onChange: this.handleChange,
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

/** Creates a {@link LexionAngularAdapter} instance. */
export const createLexionAngularAdapter = (
  options: LexionAngularAdapterOptions = {}
): LexionAngularAdapter => new LexionAngularAdapter(options);
