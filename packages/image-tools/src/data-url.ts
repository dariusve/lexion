import {
  base64ToBytes,
  blobToBytes,
  bytesToBase64,
  ImageToolsError,
  imageTypes,
  sniffImageType,
  type ImageType
} from "./bytes.js";

/** Default `maxBytes`: 5 MB per image. */
export const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ImageInput = Blob | ArrayBuffer | Uint8Array;

export interface ToDataURLOptions {
  /** Largest image accepted, in bytes. Default `DEFAULT_MAX_IMAGE_BYTES` (5 MB). */
  readonly maxBytes?: number;
  /** Types accepted. Default every `ImageType`. */
  readonly allowedTypes?: readonly ImageType[];
  /**
   * The MIME type the bytes claim to be (a `Blob`'s `type` is used when this is left out).
   * When set to an image type, it must match the sniffed type.
   */
  readonly declaredType?: string;
}

const readBytes = async (input: ImageInput): Promise<Uint8Array> => {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  return blobToBytes(input);
};

const normalizeType = (type: string): string => {
  const lower = type.split(";")[0]?.trim().toLowerCase() ?? "";
  return lower === "image/jpg" || lower === "image/pjpeg" ? "image/jpeg" : lower;
};

/**
 * Checks bytes and returns their sniffed type. Rejects empty or oversized input, unknown
 * types (SVG and HTML included, whatever they are called), types not in `allowedTypes`, and
 * a declared image type that differs from the sniffed one.
 */
export const checkImageBytes = (
  bytes: Uint8Array,
  options: Omit<ToDataURLOptions, "declaredType"> & {
    readonly declaredType?: string | undefined;
  } = {}
): ImageType => {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  if (bytes.length === 0) {
    throw new ImageToolsError("empty", "The image is empty");
  }
  if (bytes.length > maxBytes) {
    throw new ImageToolsError(
      "too-large",
      `The image is ${bytes.length} bytes; the limit is ${maxBytes}`
    );
  }
  const type = sniffImageType(bytes);
  if (!type || !(options.allowedTypes ?? imageTypes).includes(type)) {
    throw new ImageToolsError(
      "unsupported-type",
      type ? `Images of type ${type} are not allowed` : "Not a supported image"
    );
  }
  const declared = normalizeType(options.declaredType ?? "");
  if (declared.startsWith("image/") && declared !== type) {
    throw new ImageToolsError("type-mismatch", `The image claims to be ${declared} but is ${type}`);
  }
  return type;
};

/**
 * A `data:image/…;base64,…` URL for an image (`Blob`, `File`, `ArrayBuffer` or `Uint8Array`),
 * after the checks of `checkImageBytes`. The type in the URL is always the sniffed one.
 * Throws an `ImageToolsError`.
 */
export const toDataURL = async (
  input: ImageInput,
  options: ToDataURLOptions = {}
): Promise<string> => {
  const bytes = await readBytes(input);
  const type = checkImageBytes(bytes, {
    ...options,
    declaredType: options.declaredType ?? (input instanceof Blob ? input.type : undefined)
  });
  return `data:${type};base64,${bytesToBase64(bytes)}`;
};

const dataURLPattern = /^data:([^;,]+)((?:;[^;,]+)*?);base64,(.*)$/is;

/**
 * The bytes and sniffed type of a base64 image `data:` URL. The URL's type must be an image
 * type matching the bytes (same rules as `toDataURL`, including `maxBytes`). Throws an
 * `ImageToolsError`.
 */
export const dataURLToBytes = (
  url: string,
  options: Omit<ToDataURLOptions, "declaredType"> = {}
): { readonly bytes: Uint8Array; readonly type: ImageType } => {
  const match = dataURLPattern.exec(url.trim());
  if (!match?.[1] || match[3] === undefined) {
    throw new ImageToolsError("invalid-data", "Not a base64 data: URL");
  }
  const declared = normalizeType(match[1]);
  if (!declared.startsWith("image/")) {
    throw new ImageToolsError("unsupported-type", `Not an image: ${declared}`);
  }
  const bytes = base64ToBytes(match[3]);
  return { bytes, type: checkImageBytes(bytes, { ...options, declaredType: declared }) };
};

/** A `Blob` from a base64 image `data:` URL (for example to send it to `upload`). */
export const dataURLToBlob = (
  url: string,
  options: Omit<ToDataURLOptions, "declaredType"> = {}
): Blob => {
  const { bytes, type } = dataURLToBytes(url, options);
  return new Blob([bytes as BlobPart], { type });
};
