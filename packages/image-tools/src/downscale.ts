import { blobToBytes, ImageToolsError, sniffImageType, type ImageType } from "./bytes.js";

export interface DownscaleOptions {
  /** Longest width in px. Default no limit. */
  readonly maxWidth?: number;
  /** Longest height in px. Default no limit. */
  readonly maxHeight?: number;
  /**
   * Output type. Default: JPEG stays JPEG, WebP stays WebP, everything else becomes PNG (so
   * screenshots stay sharp).
   */
  readonly type?: "image/png" | "image/jpeg" | "image/webp";
  /** Quality for JPEG and WebP, 0–1. Default `0.85`. */
  readonly quality?: number;
  /**
   * Re-encode even when the image already fits, to strip metadata such as EXIF GPS
   * positions. Default `false` (an image that fits is returned unchanged).
   */
  readonly reencode?: boolean;
}

interface Canvas2D {
  drawImage(image: unknown, x: number, y: number, width: number, height: number): void;
}

interface AnyCanvas {
  width: number;
  height: number;
  getContext(type: "2d"): Canvas2D | null;
  convertToBlob?: (options: { type: string; quality: number }) => Promise<Blob>;
  toBlob?: (callback: (blob: Blob | null) => void, type: string, quality: number) => void;
}

interface Bitmap {
  readonly width: number;
  readonly height: number;
  close?: () => void;
}

const createCanvas = (width: number, height: number): AnyCanvas => {
  const globals = globalThis as {
    OffscreenCanvas?: new (width: number, height: number) => AnyCanvas;
    document?: { createElement(tag: "canvas"): AnyCanvas };
  };
  if (globals.OffscreenCanvas) {
    return new globals.OffscreenCanvas(width, height);
  }
  if (globals.document) {
    const canvas = globals.document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  throw new ImageToolsError("unavailable", "No canvas is available to resize images");
};

const canvasToBlob = (canvas: AnyCanvas, type: string, quality: number): Promise<Blob> => {
  if (canvas.convertToBlob) {
    return canvas.convertToBlob({ type, quality });
  }
  return new Promise((resolve, reject) => {
    if (!canvas.toBlob) {
      reject(new ImageToolsError("unavailable", "The canvas cannot encode images"));
      return;
    }
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new ImageToolsError("invalid-data", "Could not encode the image")),
      type,
      quality
    );
  });
};

const outputType = (input: ImageType | null, wanted: DownscaleOptions["type"]): string =>
  wanted ?? (input === "image/jpeg" || input === "image/webp" ? input : "image/png");

const limit = (value: number | undefined): number =>
  typeof value === "number" && value > 0 ? value : Number.POSITIVE_INFINITY;

/**
 * Resizes an image to fit `maxWidth` × `maxHeight` (keeping its aspect ratio) and re-encodes
 * it with `createImageBitmap` and a canvas. Browsers and Electron only. An image that already
 * fits is returned as is, unless `reencode` is set. Throws an `ImageToolsError` with code
 * `unavailable` where there is no `createImageBitmap` or canvas.
 */
export const downscaleImage = async (blob: Blob, options: DownscaleOptions = {}): Promise<Blob> => {
  const decode = (globalThis as { createImageBitmap?: (blob: Blob) => Promise<Bitmap> })
    .createImageBitmap;
  if (!decode) {
    throw new ImageToolsError("unavailable", "createImageBitmap is not available");
  }
  const inputType = sniffImageType(await blobToBytes(blob.slice(0, 64)));
  if (!inputType) {
    throw new ImageToolsError("unsupported-type", "Not a supported image");
  }
  const bitmap = await decode(blob);
  try {
    const scale = Math.min(
      1,
      limit(options.maxWidth) / bitmap.width,
      limit(options.maxHeight) / bitmap.height
    );
    if (scale === 1 && !options.reencode) {
      return blob;
    }
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new ImageToolsError("unavailable", "No 2D canvas context");
    }
    context.drawImage(bitmap, 0, 0, width, height);
    return await canvasToBlob(
      canvas,
      outputType(inputType, options.type),
      Math.min(1, Math.max(0, options.quality ?? 0.85))
    );
  } finally {
    bitmap.close?.();
  }
};
