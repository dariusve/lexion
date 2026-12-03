import type { EditorView } from "prosemirror-view";

/**
 * The parts of WebSpellChecker's browser API this package uses. The bundle defines
 * `window.WEBSPELLCHECKER`; see https://docs.webspellchecker.com for the full API.
 */
export interface WProofreaderInstance {
  destroy(): void;
  disable(): void;
  enable(): void;
  isDisabled(): boolean;
  /** Opens the "Proofread in dialog" window. */
  openDialog(): void;
  /** Opens WProofreader's settings window. */
  openSettings(): void;
  /** Applies the first suggestion of every problem found. */
  applyAllSuggestions?(): void;
  setLang?(lang: string): void;
  getLang?(): string;
  getVersion?(): string;
}

export interface WebSpellCheckerGlobal {
  init(
    options: Readonly<Record<string, unknown>> & { readonly container: HTMLElement },
    onSuccess?: (instance: WProofreaderInstance) => void,
    onError?: (error: unknown) => void
  ): unknown;
}

/**
 * Settings of the WebSpellChecker service, shared by every editor on the page: the bundle reads
 * them from `window.WEBSPELLCHECKER_CONFIG` once, when it loads.
 */
export interface WProofreaderServiceOptions {
  /** Your WebSpellChecker service ID (cloud service). */
  readonly serviceId?: string;
  /** Self-hosted server: `"https"`, `"example.com"`, `443`, `"wscservice/api"`. */
  readonly serviceProtocol?: string;
  readonly serviceHost?: string;
  readonly servicePort?: string | number;
  readonly servicePath?: string;
}

export interface WProofreaderOptions extends WProofreaderServiceOptions {
  /** Language, such as `"en_US"`, `"en_GB"`, `"de_DE"` or `"es_ES"`. Default: the service's. */
  readonly lang?: string;
  /** Fix common typos while typing (`Teh` → `The`). WebSpellChecker's default is `true`. */
  readonly autocorrect?: boolean;
  /** Suggest word completions while typing. */
  readonly autocomplete?: boolean;
  /** Check grammar as well as spelling. */
  readonly enableGrammar?: boolean;
  /** Show WProofreader's badge in the corner of the editor. */
  readonly enableBadgeButton?: boolean;
  /** `"default"`, `"gray"` or `"dark"`. */
  readonly theme?: string;
  /**
   * Any other option of `WEBSPELLCHECKER.init()`, passed through as is (for example
   * `{ actionItems: ["addWord", "ignoreAll", "settings"], suggestionsCount: 3 }`).
   */
  readonly initOptions?: Readonly<Record<string, unknown>>;
  /**
   * Any other key of `window.WEBSPELLCHECKER_CONFIG`, set before the bundle loads. `autoSearch`
   * is always `false`: only editors with this extension are checked.
   */
  readonly config?: Readonly<Record<string, unknown>>;
  /**
   * URL of the bundle. Default: the cloud service's. For a self-hosted server, use its own
   * (`https://example.com/wscservice/wscbundle/wscbundle.js`).
   */
  readonly bundleUrl?: string;
  /** Nonce for the `<script>` element, under a Content Security Policy with nonces. */
  readonly nonce?: string;
  /**
   * Loads WebSpellChecker yourself instead of adding a `<script>` (for example from an npm
   * package). It must resolve to the `WEBSPELLCHECKER` object.
   */
  readonly load?: () => Promise<WebSpellCheckerGlobal>;
  /** Start with checking on. Toggle it with the `toggleWProofreader` command. Default `true`. */
  readonly enabled?: boolean;
  /**
   * Disable WProofreader while the view is read-only (its underlines and menus would otherwise
   * stay, since WebSpellChecker does not follow `contenteditable`). Default `true`.
   */
  readonly disableWhenReadOnly?: boolean;
  /** Called with each instance once it is ready, and the view it checks. */
  readonly onReady?: (instance: WProofreaderInstance, view: EditorView) => void;
  /** Called when the bundle cannot be loaded or WProofreader fails to start. Default: `console.error`. */
  readonly onError?: (error: unknown) => void;
}
