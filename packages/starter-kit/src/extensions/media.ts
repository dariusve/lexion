import { Plugin, PluginKey } from "prosemirror-state";
import { Node, type CommandHandler } from "@lexion-rte/core";

import {
  getNodeType,
  withHTMLAttributes,
  type HTMLAttributesOptions
} from "../extension-helpers.js";
import { isSafeImageSrc } from "./image-helpers.js";

/**
 * A video host: turns a page or embed URL into the embed URL to use, or `null` when the URL
 * is not one of its videos.
 */
export interface VideoProvider {
  readonly name: string;
  readonly embedUrl: (url: URL, options: { readonly privacy: boolean }) => string | null;
}

const youtubeId = /^[A-Za-z0-9_-]{11}$/;
const youtubeHosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com"
]);

/** Seconds from `t` / `start` (`90`, `90s`, `1m30s`, `1h2m3s`), or `null`. */
const startSeconds = (value: string | null): number | null => {
  if (!value) {
    return null;
  }
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!match || value === "") {
    return null;
  }
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
};

/**
 * YouTube: `watch?v=`, `youtu.be/`, `/embed/`, `/shorts/` and `/live/` URLs, with a start
 * time from `t` or `start`. Embeds use `www.youtube-nocookie.com` when `privacy` is on.
 */
export const youtubeProvider: VideoProvider = {
  name: "youtube",
  embedUrl: (url, { privacy }) => {
    const host = url.hostname.toLowerCase();
    if (!youtubeHosts.has(host)) {
      return null;
    }
    const path = url.pathname.split("/").filter(Boolean);
    const id =
      host === "youtu.be"
        ? path[0]
        : path[0] === "watch"
          ? url.searchParams.get("v")
          : ["embed", "shorts", "live", "v"].includes(path[0] ?? "")
            ? path[1]
            : null;
    if (!id || !youtubeId.test(id)) {
      return null;
    }
    const start = startSeconds(url.searchParams.get("start") ?? url.searchParams.get("t"));
    const base = privacy ? "https://www.youtube-nocookie.com" : "https://www.youtube.com";
    return `${base}/embed/${id}${start ? `?start=${start}` : ""}`;
  }
};

/**
 * Vimeo: `vimeo.com/<id>` (also unlisted `vimeo.com/<id>/<hash>`) and
 * `player.vimeo.com/video/<id>` URLs. Embeds add `dnt=1` (no tracking) when `privacy` is on.
 */
export const vimeoProvider: VideoProvider = {
  name: "vimeo",
  embedUrl: (url, { privacy }) => {
    const host = url.hostname.toLowerCase();
    const path = url.pathname.split("/").filter(Boolean);
    let id: string | undefined;
    let hash = url.searchParams.get("h") ?? undefined;
    if (host === "player.vimeo.com" && path[0] === "video") {
      id = path[1];
    } else if (host === "vimeo.com" || host === "www.vimeo.com") {
      id = path[0];
      hash ??= path[1];
    }
    if (!id || !/^\d{1,12}$/.test(id) || (hash !== undefined && !/^[a-f0-9]{1,32}$/i.test(hash))) {
      return null;
    }
    const params = new URLSearchParams();
    if (hash) {
      params.set("h", hash);
    }
    if (privacy) {
      params.set("dnt", "1");
    }
    const query = params.toString();
    return `https://player.vimeo.com/video/${id}${query ? `?${query}` : ""}`;
  }
};

export const defaultVideoProviders: readonly VideoProvider[] = [youtubeProvider, vimeoProvider];

/**
 * The embed URL for a video page or embed URL, using the first provider that knows it, or
 * `null`: only `https:` (or `http:`) URLs of the allowed providers are embedded.
 */
export const getVideoEmbedUrl = (
  src: unknown,
  { providers = defaultVideoProviders, privacy = true } = {} as {
    readonly providers?: readonly VideoProvider[];
    readonly privacy?: boolean;
  }
): string | null => {
  if (typeof src !== "string") {
    return null;
  }
  let url: URL;
  try {
    url = new URL(src.trim().startsWith("//") ? `https:${src.trim()}` : src.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }
  for (const provider of providers) {
    const embed = provider.embedUrl(url, { privacy });
    if (embed) {
      return embed;
    }
  }
  return null;
};

export interface VideoOptions extends HTMLAttributesOptions {
  /** Hosts whose videos may be embedded. Default `defaultVideoProviders` (YouTube, Vimeo). */
  readonly providers: readonly VideoProvider[];
  /** Privacy-enhanced embeds (no-cookie YouTube, Vimeo `dnt=1`). Default `true`. */
  readonly privacy: boolean;
  /** Turn a pasted video link (the whole paste) into an embed. Default `false`. */
  readonly embedPastedLinks: boolean;
}

export interface AudioOptions extends HTMLAttributesOptions {}

declare module "@lexion-rte/core" {
  interface LexionCommands {
    setVideo: [attrs: { readonly src: string; readonly title?: string }];
    setAudio: [attrs: { readonly src: string; readonly title?: string }];
  }
}

const iframeAllow =
  "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen";

/** Inserts a block node of type `name` with `attrs` at the selection. */
const insertBlock = (
  context: Parameters<CommandHandler>[0],
  name: string,
  attrs: Record<string, string | null>
): boolean => {
  const node = getNodeType(name, context.state.schema).create(attrs);
  context.dispatch?.(context.state.tr.replaceSelectionWith(node).scrollIntoView());
  return true;
};

/** `attrs[key]` of a command argument that should be an object. */
const field = (attrs: unknown, key: string): unknown =>
  typeof attrs === "object" && attrs !== null ? (attrs as Record<string, unknown>)[key] : undefined;

const titleOf = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/**
 * Embedded video from an allowed host (YouTube and Vimeo by default) as
 * `<div data-type="video"><iframe src="…"></iframe></div>`. Every `src` is checked and
 * rewritten to the provider's embed URL, also when parsing HTML: iframes from other hosts
 * are dropped. In the editor the first click selects the video and the next ones reach the
 * player. Command: `setVideo({ src, title? })`, with a page URL (`youtu.be/…`) or an embed
 * URL. Not part of `StarterKit`.
 */
export const Video = Node.create<VideoOptions>({
  name: "video",
  addOptions: () => ({
    providers: defaultVideoProviders,
    privacy: true,
    embedPastedLinks: false,
    HTMLAttributes: {}
  }),
  spec: ({ options }) => {
    const embed = (src: unknown) => getVideoEmbedUrl(src, options);
    const fromIframe = (iframe: Element | null) => {
      const src = embed(iframe?.getAttribute("src"));
      return src ? { src, title: titleOf(iframe?.getAttribute("title")) } : false;
    };
    return withHTMLAttributes(
      {
        group: "block",
        atom: true,
        draggable: true,
        attrs: { src: { default: null }, title: { default: null } },
        parseDOM: [
          {
            tag: 'div[data-type="video"]',
            getAttrs: (element) => fromIframe(element.querySelector("iframe"))
          },
          { tag: "iframe[src]", getAttrs: (element) => fromIframe(element) }
        ],
        toDOM: (node) => {
          const src = embed(node.attrs["src"]);
          return [
            "div",
            { "data-type": "video", class: "lexion-video" },
            [
              "iframe",
              {
                ...(src ? { src } : {}),
                title: titleOf(node.attrs["title"]) ?? "Video",
                allow: iframeAllow,
                allowfullscreen: "true",
                referrerpolicy: "strict-origin-when-cross-origin",
                loading: "lazy",
                frameborder: "0"
              }
            ]
          ];
        }
      },
      options.HTMLAttributes
    );
  },
  addCommands: ({ options }) => ({
    setVideo: (context, attrs) => {
      const src = getVideoEmbedUrl(field(attrs, "src"), options);
      if (!src) {
        return false;
      }
      return insertBlock(context, "video", { src, title: titleOf(field(attrs, "title")) });
    }
  }),
  addEditorPlugins: ({ options, name }) =>
    options.embedPastedLinks
      ? [
          new Plugin({
            key: new PluginKey("lexion-video-paste"),
            props: {
              handlePaste: (view, event) => {
                const text = event.clipboardData?.getData("text/plain").trim() ?? "";
                if (!text || /\s/.test(text) || event.clipboardData?.getData("text/html")) {
                  return false;
                }
                const src = getVideoEmbedUrl(text, options);
                if (!src) {
                  return false;
                }
                const node = getNodeType(name, view.state.schema).create({ src });
                view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView());
                return true;
              }
            }
          })
        ]
      : []
});

/** `src` for audio: a relative or `http(s):` URL. */
const audioSrc = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" && isSafeImageSrc(value.trim())
    ? value.trim()
    : null;

/**
 * Audio player (`<audio controls src="…">`). `src` must be a relative or `http(s):` URL;
 * `<audio>` with another `src` is dropped. A `<source>` child is read when the element has
 * no `src`. Command: `setAudio({ src, title? })`. Not part of `StarterKit`.
 */
export const Audio = Node.create<AudioOptions>({
  name: "audio",
  addOptions: () => ({ HTMLAttributes: {} }),
  spec: ({ options }) =>
    withHTMLAttributes(
      {
        group: "block",
        atom: true,
        draggable: true,
        attrs: { src: { default: null }, title: { default: null } },
        parseDOM: [
          {
            tag: "audio",
            getAttrs: (element) => {
              const src = audioSrc(
                element.getAttribute("src") ??
                  element.querySelector("source[src]")?.getAttribute("src")
              );
              return src ? { src, title: titleOf(element.getAttribute("title")) } : false;
            }
          }
        ],
        toDOM: (node) => {
          const src = audioSrc(node.attrs["src"]);
          const title = titleOf(node.attrs["title"]);
          return [
            "audio",
            {
              ...(src ? { src } : {}),
              ...(title ? { title } : {}),
              controls: "",
              preload: "metadata",
              class: "lexion-audio"
            }
          ];
        }
      },
      options.HTMLAttributes
    ),
  addCommands: () => ({
    setAudio: (context, attrs) => {
      const src = audioSrc(field(attrs, "src"));
      if (!src) {
        return false;
      }
      return insertBlock(context, "audio", { src, title: titleOf(field(attrs, "title")) });
    }
  })
});
