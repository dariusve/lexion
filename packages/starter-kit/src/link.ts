import type { MarkSpec } from "prosemirror-model";

/** Protocols `isSafeLinkHref` accepts by default. Relative URLs and `#fragment` links are always allowed. */
export const defaultAllowedLinkProtocols: readonly string[] = [
  "http:",
  "https:",
  "mailto:",
  "tel:"
];

// C0 controls, space, DEL and C1 controls. Browsers strip leading/trailing ones and remove
// tabs/newlines anywhere in a URL, so `" java\tscript:"` still runs as `javascript:`.
// Removing all of them before reading the scheme is the conservative equivalent.
const ignoredUrlCharacters = /[\u0000-\u0020\u007f-\u009f]/g;
const schemePattern = /^([a-z][a-z0-9+.-]*):/i;

const normalizeProtocol = (protocol: string): string => {
  const lower = protocol.trim().toLowerCase();
  return lower.endsWith(":") ? lower : `${lower}:`;
};

/**
 * Returns `true` when `href` is safe to use as a link target: a relative URL, a `#fragment`,
 * or an absolute URL whose protocol is in `allowedProtocols` (default `http:`, `https:`,
 * `mailto:`, `tel:`). The protocol check ignores case, whitespace and control characters,
 * so `" JaVaScRiPt:..."` is rejected.
 */
export const isSafeLinkHref = (
  href: string,
  allowedProtocols: readonly string[] = defaultAllowedLinkProtocols
): boolean => {
  if (typeof href !== "string") {
    return false;
  }
  const normalized = href.replace(ignoredUrlCharacters, "");
  if (normalized.length === 0) {
    return false;
  }

  const scheme = schemePattern.exec(normalized)?.[1];
  if (scheme === undefined) {
    // No scheme: relative path, protocol-relative `//host`, query or `#fragment`.
    return true;
  }

  const protocol = `${scheme.toLowerCase()}:`;
  return allowedProtocols.some((allowed) => normalizeProtocol(allowed) === protocol);
};

/**
 * Link mark with an href allowlist. Pasted or parsed links with an unsafe href are dropped
 * (the text is kept), and an unsafe href is never written to the DOM.
 */
export const createLinkMarkSpec = (
  allowedProtocols: readonly string[] = defaultAllowedLinkProtocols
): MarkSpec => ({
  attrs: {
    href: { validate: "string" },
    title: { default: null, validate: "string|null" }
  },
  inclusive: false,
  parseDOM: [
    {
      tag: "a[href]",
      getAttrs: (dom) => {
        // Typed structurally: this package does not compile against the DOM lib.
        const element = dom as unknown as { getAttribute: (name: string) => string | null };
        const href = element.getAttribute("href");
        if (href === null || !isSafeLinkHref(href, allowedProtocols)) {
          return false;
        }
        return { href, title: element.getAttribute("title") };
      }
    }
  ],
  toDOM: (mark) => {
    const href = mark.attrs["href"] as unknown;
    const title = mark.attrs["title"] as unknown;
    const attributes: Record<string, string> = {};
    if (typeof href === "string" && isSafeLinkHref(href, allowedProtocols)) {
      attributes["href"] = href;
    }
    if (typeof title === "string") {
      attributes["title"] = title;
    }
    return ["a", attributes, 0];
  }
});

/** The link mark spec with the default protocol allowlist. */
export const linkMarkSpec: MarkSpec = createLinkMarkSpec();

/** URLs recognized in typed and pasted text: `http(s)://…` and `www.…`. */
export const urlPattern = /(?:https?:\/\/|www\.)[^\s<>"]+/;

const trailingPunctuation = /[.,;:!?'")\]}>]+$/;

/**
 * The URL at the start of `text`, without trailing punctuation (`"https://a.dev)."` gives
 * `https://a.dev`). `null` when `text` does not start with one.
 */
export const matchUrl = (text: string): string | null => {
  const match = new RegExp(`^(?:${urlPattern.source})`).exec(text);
  if (!match) {
    return null;
  }
  const url = match[0].replace(trailingPunctuation, "");
  return url.length > 0 && url !== "www." ? url : null;
};

/** The link target for a recognized URL: `www.` URLs get `defaultProtocol`. */
export const urlToHref = (url: string, defaultProtocol = "https"): string =>
  /^www\./i.test(url) ? `${defaultProtocol}://${url}` : url;
