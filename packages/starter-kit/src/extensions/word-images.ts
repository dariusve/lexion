import { extractRtfImages, toDataURL, type RtfImage } from "@lexion-rte/image-tools";

import { isSafeImageSrc } from "./image-helpers.js";

export interface WordImagesOptions {
  /** Uploads each image and resolves to its URL. Takes precedence over `allowBase64`. */
  readonly upload?: ((file: File) => Promise<string>) | null;
  /** Without `upload`, embed the images as base64 `data:` URLs. Default `false`. */
  readonly allowBase64?: boolean;
  /** Images larger than this, in bytes, are dropped. Default 5 MB (image-tools' default). */
  readonly maxBytes?: number;
  /** Called for each image whose upload failed or gave an unsafe URL; the image is dropped. */
  readonly onUploadError?: ((error: unknown, file: File) => void) | null;
}

// Comments are matched only to be skipped: Word repeats each image as VML inside
// `<!--[if gte vml 1]>…<![endif]-->`, and those must not count.
const tagOrCommentPattern = /<!--[\s\S]*?-->|<img\b[^>]*>/gi;
const localSrcPattern = /(\ssrc\s*=\s*)(?:"file:[^"]*"|'file:[^']*'|file:[^\s>]+)/i;

const escapeAttribute = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/** Whether `html` has `<img>` tags pointing at local files, as Word desktop writes them. */
export const hasLocalImages = (html: string): boolean => {
  for (const match of html.matchAll(tagOrCommentPattern)) {
    if (!match[0].startsWith("<!--") && localSrcPattern.test(match[0])) {
      return true;
    }
  }
  return false;
};

const imageFile = (image: RtfImage, index: number): File | null =>
  typeof File === "undefined"
    ? null
    : new File([image.bytes as BlobPart], `word-image-${index + 1}.${image.type.slice(6)}`, {
        type: image.type
      });

/** The URL an image gets: uploaded, or a `data:` URL; `null` drops it. */
const sourceFor = async (
  image: RtfImage,
  index: number,
  options: WordImagesOptions
): Promise<string | null> => {
  if (options.upload) {
    const file = imageFile(image, index);
    if (!file) {
      return null;
    }
    try {
      const src = await options.upload(file);
      if (isSafeImageSrc(src, { allowBase64: options.allowBase64 === true })) {
        return src;
      }
      options.onUploadError?.(new Error(`Unsafe image URL: ${String(src)}`), file);
    } catch (error) {
      options.onUploadError?.(error ?? new Error("Image upload failed"), file);
    }
    return null;
  }
  if (options.allowBase64) {
    try {
      return await toDataURL(image.bytes, {
        ...(options.maxBytes !== undefined ? { maxBytes: options.maxBytes } : {})
      });
    } catch {
      return null;
    }
  }
  return null;
};

/**
 * Word desktop pastes images as `<img src="file:///…/clip_image001.png">`, which a browser
 * cannot read, and puts the pictures themselves in the clipboard's `text/rtf`. This gives
 * those `<img>` tags their picture back, in document order: uploaded with `upload`, else as
 * `data:` URLs with `allowBase64`.
 *
 * When the RTF has a different number of PNG / JPEG pictures than the HTML has local images
 * (WMF or EMF pictures, for example), nothing is matched, as in CKEditor 5. Local images left
 * without a picture are removed.
 */
export const replaceWordImages = async (
  html: string,
  rtf: string,
  options: WordImagesOptions = {}
): Promise<string> => {
  const tags: { readonly index: number; readonly tag: string }[] = [];
  for (const match of html.matchAll(tagOrCommentPattern)) {
    if (!match[0].startsWith("<!--") && localSrcPattern.test(match[0])) {
      tags.push({ index: match.index, tag: match[0] });
    }
  }
  if (tags.length === 0) {
    return html;
  }
  const canStore = Boolean(options.upload) || options.allowBase64 === true;
  const images = canStore
    ? extractRtfImages(rtf, {
        ...(options.maxBytes !== undefined ? { maxBytes: options.maxBytes } : {})
      })
    : [];
  const sources =
    images.length === tags.length
      ? await Promise.all(images.map((image, index) => sourceFor(image, index, options)))
      : [];

  let result = "";
  let last = 0;
  tags.forEach(({ index, tag }, position) => {
    const src = sources[position] ?? null;
    result += html.slice(last, index);
    result +=
      src === null
        ? ""
        : tag.replace(
            localSrcPattern,
            (_match, prefix: string) => `${prefix}"${escapeAttribute(src)}"`
          );
    last = index + tag.length;
  });
  return result + html.slice(last);
};
