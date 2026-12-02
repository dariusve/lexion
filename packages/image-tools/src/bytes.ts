/** Image types this package recognizes. SVG is never one of them (it can carry script). */
export type ImageType =
  "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/avif" | "image/bmp";

export const imageTypes: readonly ImageType[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp"
];

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length &&
  signature.every((byte, index) => bytes[offset + index] === byte);

const ascii = (text: string): number[] => Array.from(text, (character) => character.charCodeAt(0));

const readUint32BE = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] ?? 0) * 0x1000000 +
  (((bytes[offset + 1] ?? 0) << 16) | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0));

const readUint32LE = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset + 3] ?? 0) * 0x1000000 +
  (((bytes[offset + 2] ?? 0) << 16) | ((bytes[offset + 1] ?? 0) << 8) | (bytes[offset] ?? 0));

/** An ISO BMFF `ftyp` box whose major or compatible brands include `avif` or `avis`. */
const isAvif = (bytes: Uint8Array): boolean => {
  if (!startsWith(bytes, ascii("ftyp"), 4)) {
    return false;
  }
  const boxSize = Math.min(readUint32BE(bytes, 0), bytes.length);
  for (let offset = 8; offset + 4 <= boxSize; offset += 4) {
    // Offset 12 is the minor version, not a brand.
    if (
      offset !== 12 &&
      (startsWith(bytes, ascii("avif"), offset) || startsWith(bytes, ascii("avis"), offset))
    ) {
      return true;
    }
  }
  return false;
};

/** "BM" followed by a known DIB header size, so text starting with "BM" is not a bitmap. */
const isBmp = (bytes: Uint8Array): boolean =>
  startsWith(bytes, ascii("BM")) &&
  [12, 40, 52, 56, 64, 108, 124].includes(readUint32LE(bytes, 14));

/**
 * The image type from the file's first bytes (magic numbers), or `null`. Never trusts a file
 * name or a declared MIME type, and never returns SVG.
 */
export const sniffImageType = (bytes: Uint8Array): ImageType | null => {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a"))) {
    return "image/gif";
  }
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) {
    return "image/webp";
  }
  if (isAvif(bytes)) {
    return "image/avif";
  }
  return isBmp(bytes) ? "image/bmp" : null;
};

interface NodeBuffer {
  from(bytes: Uint8Array): { toString(encoding: "base64"): string };
  from(text: string, encoding: "base64"): Uint8Array;
}

const nodeBuffer = (): NodeBuffer | null =>
  ((globalThis as { Buffer?: NodeBuffer }).Buffer ?? null) as NodeBuffer | null;

/** Bytes per `String.fromCharCode` call: well below engines' argument limits. */
const chunkSize = 0x8000;

/** Base64 of `bytes`, without a call-stack overflow on large images (uses `Buffer` in Node). */
export const bytesToBase64 = (bytes: Uint8Array): string => {
  const buffer = nodeBuffer();
  if (buffer) {
    return buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
};

const base64Pattern = /^[A-Za-z0-9+/]*={0,2}$/;

/** Bytes of a base64 string (whitespace ignored). Throws on anything that is not base64. */
export const base64ToBytes = (base64: string): Uint8Array => {
  const compact = base64.replace(/\s+/g, "");
  if (!base64Pattern.test(compact) || compact.length % 4 === 1) {
    throw new ImageToolsError("invalid-data", "Not valid base64");
  }
  const buffer = nodeBuffer();
  if (buffer) {
    return new Uint8Array(buffer.from(compact, "base64"));
  }
  const binary = atob(compact);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
};

/**
 * The bytes of a `Blob`. Uses `blob.arrayBuffer()`, or `FileReader` where that is missing
 * (older WebKit, jsdom).
 */
export const blobToBytes = async (blob: Blob): Promise<Uint8Array> => {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new ImageToolsError("invalid-data", "Could not read the file"));
    reader.readAsArrayBuffer(blob);
  });
};

export type ImageToolsErrorCode =
  "empty" | "too-large" | "unsupported-type" | "type-mismatch" | "invalid-data" | "unavailable";

/** Why an image was rejected; `code` is stable, `message` is for people. */
export class ImageToolsError extends Error {
  public readonly code: ImageToolsErrorCode;

  public constructor(code: ImageToolsErrorCode, message: string) {
    super(message);
    this.name = "ImageToolsError";
    this.code = code;
  }
}
