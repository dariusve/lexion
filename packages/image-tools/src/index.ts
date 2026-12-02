import { blobToBytes } from "./bytes.js";
import { checkImageBytes, toDataURL, type ToDataURLOptions } from "./data-url.js";
import { downscaleImage, type DownscaleOptions } from "./downscale.js";

export {
  base64ToBytes,
  blobToBytes,
  bytesToBase64,
  ImageToolsError,
  imageTypes,
  sniffImageType,
  type ImageToolsErrorCode,
  type ImageType
} from "./bytes.js";
export {
  checkImageBytes,
  DEFAULT_MAX_IMAGE_BYTES,
  dataURLToBlob,
  dataURLToBytes,
  toDataURL,
  type ImageInput,
  type ToDataURLOptions
} from "./data-url.js";
export { downscaleImage, type DownscaleOptions } from "./downscale.js";
export { extractRtfImages, type ExtractRtfImagesOptions, type RtfImage } from "./rtf.js";

export interface Base64UploaderOptions extends Omit<ToDataURLOptions, "declaredType"> {
  /**
   * Resize (and re-encode) before encoding; `false` (default) keeps the file as it is.
   * Browsers and Electron only. The size limit applies to the resized image.
   */
  readonly downscale?: DownscaleOptions | false;
}

/**
 * An `upload` function for the starter kit's `Image` that turns pasted, dropped or picked
 * images into base64 `data:` URLs, for apps that store images inside the document:
 *
 * ```ts
 * Image.configure({ allowBase64: true, upload: createBase64Uploader({ maxBytes: 5_000_000 }) })
 * ```
 *
 * Rejects (so the editor drops the placeholder) with an `ImageToolsError` for files that are
 * not supported images, claim a different type, or are too large.
 */
export const createBase64Uploader =
  (options: Base64UploaderOptions = {}) =>
  async (file: Blob): Promise<string> => {
    const { downscale = false, ...limits } = options;
    if (!downscale) {
      return toDataURL(file, limits);
    }
    // Check the original first (type only: the limit applies to the result), so a renamed
    // SVG or HTML file never reaches the image decoder.
    checkImageBytes(await blobToBytes(file), {
      ...limits,
      maxBytes: Number.POSITIVE_INFINITY,
      declaredType: file.type
    });
    return toDataURL(await downscaleImage(file, downscale), { ...limits, declaredType: "" });
  };
