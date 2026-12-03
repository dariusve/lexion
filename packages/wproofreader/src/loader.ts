import type { WebSpellCheckerGlobal } from "./types.js";

/** The cloud service's bundle. */
export const WPROOFREADER_BUNDLE_URL =
  "https://svc.webspellchecker.net/spellcheck31/wscbundle/wscbundle.js";

interface WebSpellCheckerWindow {
  WEBSPELLCHECKER?: WebSpellCheckerGlobal;
  WEBSPELLCHECKER_CONFIG?: Record<string, unknown>;
}

const loading = new Map<string, Promise<WebSpellCheckerGlobal>>();

const browserWindow = (): (Window & WebSpellCheckerWindow) | null =>
  typeof window === "undefined" || typeof document === "undefined"
    ? null
    : (window as Window & WebSpellCheckerWindow);

export interface LoadWebSpellCheckerOptions {
  readonly bundleUrl?: string;
  /** Merged into `window.WEBSPELLCHECKER_CONFIG` (`autoSearch` is forced to `false`). */
  readonly config?: Readonly<Record<string, unknown>>;
  readonly nonce?: string;
}

/**
 * Loads WebSpellChecker's bundle once per URL and resolves to `window.WEBSPELLCHECKER`.
 * Browser only: it rejects during server rendering. A failed load is retried on the next call.
 */
export const loadWebSpellChecker = (
  options: LoadWebSpellCheckerOptions = {}
): Promise<WebSpellCheckerGlobal> => {
  const win = browserWindow();
  if (!win) {
    return Promise.reject(new Error("WProofreader needs a browser"));
  }
  if (win.WEBSPELLCHECKER) {
    return Promise.resolve(win.WEBSPELLCHECKER);
  }
  const url = options.bundleUrl ?? WPROOFREADER_BUNDLE_URL;
  const pending = loading.get(url);
  if (pending) {
    return pending;
  }
  // The bundle reads its configuration once, when it runs; without `autoSearch: false` it
  // would check every editable element on the page.
  win.WEBSPELLCHECKER_CONFIG = {
    ...(win.WEBSPELLCHECKER_CONFIG ?? {}),
    ...(options.config ?? {}),
    autoSearch: false
  };
  const promise = new Promise<WebSpellCheckerGlobal>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    if (options.nonce) {
      script.nonce = options.nonce;
    }
    script.addEventListener("load", () => {
      if (win.WEBSPELLCHECKER) {
        resolve(win.WEBSPELLCHECKER);
      } else {
        reject(new Error(`WProofreader: ${url} did not define WEBSPELLCHECKER`));
      }
    });
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error(`WProofreader: could not load ${url}`));
    });
    document.head.appendChild(script);
  });
  loading.set(url, promise);
  promise.catch(() => loading.delete(url));
  return promise;
};
