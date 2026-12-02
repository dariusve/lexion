import { cssValueRules, isSafeCssValue, parseStyle } from "@lexion-rte/core";

/** Size attributes kept with the `dimensions` option (`null` when not set). */
export interface ImageDimensions {
  /** HTML `width` / `height` attributes: the intrinsic size in px, digits only. */
  readonly width: string | null;
  readonly height: string | null;
  /** CSS `aspect-ratio` (`"200/100"`, `"2"`, `"auto"`). */
  readonly aspectRatio: string | null;
  /** CSS `width` / `height` after resizing (`"50px"`, `"25%"`); written with `image_resized`. */
  readonly resizedWidth: string | null;
  readonly resizedHeight: string | null;
}

// C0 controls, space, DEL and C1 controls; see `isSafeLinkHref`.
const ignoredUrlCharacters = /[\u0000- \u007f-\u009f]/g;
const schemePattern = /^([a-z][a-z0-9+.-]*):/i;
// Raster formats only: an SVG data URL is left out on purpose.
const base64ImagePattern = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/=]+$/i;

/**
 * Returns `true` when `src` is safe as an image source: a relative URL, an `http:` /
 * `https:` URL, or (with `allowBase64`) a base64 `data:image/png|jpeg|gif|webp|avif|bmp`
 * URL. Case, whitespace and control characters do not get around the check.
 */
export const isSafeImageSrc = (src: unknown, { allowBase64 = false } = {}): boolean => {
  if (typeof src !== "string") {
    return false;
  }
  const normalized = src.replace(ignoredUrlCharacters, "");
  if (normalized.length === 0) {
    return false;
  }
  const scheme = schemePattern.exec(normalized)?.[1]?.toLowerCase();
  if (scheme === undefined) {
    return true;
  }
  if (scheme === "http" || scheme === "https") {
    return true;
  }
  return scheme === "data" && allowBase64 && base64ImagePattern.test(normalized);
};

const pixelsPattern = /^\d{1,5}$/;
const aspectRatioPattern = /^(?:auto|\d{1,6}(?:\.\d{1,4})?(?:\s*\/\s*\d{1,6}(?:\.\d{1,4})?)?)$/i;
const isResizedSize = (value: unknown): value is string =>
  isSafeCssValue(value) &&
  !value.trim().startsWith("-") &&
  (cssValueRules.length(value.trim()) || value.trim().toLowerCase() === "auto");

/** Valid `ImageDimensions` from attributes (anything invalid becomes `null`). */
export const imageDimensionsOf = (attrs: Readonly<Record<string, unknown>>): ImageDimensions => {
  const pixels = (value: unknown): string | null =>
    typeof value === "string" && pixelsPattern.test(value.trim()) ? value.trim() : null;
  const aspectRatio = attrs["aspectRatio"];
  return {
    width: pixels(attrs["width"]),
    height: pixels(attrs["height"]),
    aspectRatio:
      typeof aspectRatio === "string" && aspectRatioPattern.test(aspectRatio.trim())
        ? aspectRatio.trim()
        : null,
    resizedWidth: isResizedSize(attrs["resizedWidth"]) ? attrs["resizedWidth"].trim() : null,
    resizedHeight: isResizedSize(attrs["resizedHeight"]) ? attrs["resizedHeight"].trim() : null
  };
};

/** `ImageDimensions` from an `<img>` (its attributes and `style` text). */
export const readImageDimensions = (dom: HTMLElement): ImageDimensions => {
  const style: Record<string, string> = {};
  for (const [property, value] of parseStyle(dom.getAttribute("style"))) {
    style[property] = value;
  }
  return imageDimensionsOf({
    width: dom.getAttribute("width"),
    height: dom.getAttribute("height"),
    aspectRatio: style["aspect-ratio"],
    resizedWidth: style["width"],
    resizedHeight: style["height"]
  });
};

/** HTML attributes for `ImageDimensions` (`width`, `height`, `style`, `class`). */
export const imageDimensionAttributes = (
  attrs: Readonly<Record<string, unknown>>
): Record<string, string> => {
  const { width, height, aspectRatio, resizedWidth, resizedHeight } = imageDimensionsOf(attrs);
  const style = [
    ...(aspectRatio ? [`aspect-ratio: ${aspectRatio}`] : []),
    ...(resizedWidth ? [`width: ${resizedWidth}`] : []),
    ...(resizedHeight ? [`height: ${resizedHeight}`] : [])
  ].join("; ");
  return {
    ...(resizedWidth || resizedHeight ? { class: "image_resized" } : {}),
    ...(style ? { style } : {}),
    ...(width ? { width } : {}),
    ...(height ? { height } : {})
  };
};
