![Lexion Logo](../../assets/images/logo.png)

This package is part of the Lexion framework-agnostic rich text editor.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror, designed to provide a shared core, reusable extensions, and framework-specific adapters.

# @lexion-rte/image-tools

Safe base64 images for Lexion: turns image bytes into `data:image/…;base64,…` URLs after checking what they really are, with size limits, optional downscaling, an `upload` function for the starter kit's `Image`, and extraction of pictures from RTF (Word's clipboard). No dependencies; runs in browsers, Electron and Node 18+ (except `downscaleImage`, which needs a canvas).

Uploading images to a server and storing their URLs is still the better default: base64 makes documents about a third larger than the images themselves. Use this package when documents must carry their images.

## Install

```bash
pnpm add @lexion-rte/image-tools
```

## Base64 images in the editor

```ts
import { Image, StarterKit } from "@lexion-rte/starter-kit";
import { createBase64Uploader } from "@lexion-rte/image-tools";

const upload = createBase64Uploader({
  maxBytes: 5 * 1024 * 1024,
  downscale: { maxWidth: 2000, maxHeight: 2000, quality: 0.85 }
});

new LexionEditor({
  extensions: [StarterKit.configure({ image: { allowBase64: true, upload } })]
});
```

Pasted, dropped and picked images become `data:` URLs. Files that are not supported images (an SVG or HTML file renamed to `.png` included), that claim a different image type than their bytes, or that are too large are rejected with an `ImageToolsError`, so the editor drops the placeholder and calls `onUploadError`. The editor still checks every URL with `isSafeImageSrc`, so this package is never the only gate.

Suggested limits when every image is stored in the document: `maxBytes` 5 MB, downscale to a 2000 px longest side, JPEG quality 0.85 for photos (screenshots stay PNG).

## API

| Function | What it does | Runs in |
| --- | --- | --- |
| `sniffImageType(bytes)` | `image/png`, `jpeg`, `gif`, `webp`, `avif` or `bmp` from the first bytes, else `null`. Never trusts a file name or MIME type; never returns SVG. | All |
| `checkImageBytes(bytes, options?)` | The sniffed type, or throws: empty, over `maxBytes`, unknown or not in `allowedTypes`, or a declared image type that differs. | All |
| `toDataURL(input, options?)` | `Blob`, `File`, `ArrayBuffer` or `Uint8Array` to `data:image/…;base64,…` after `checkImageBytes`. A `Blob`'s `type` is the declared type; the URL always uses the sniffed type. | All |
| `dataURLToBytes(url, options?)`, `dataURLToBlob(url, options?)` | The reverse, with the same checks, e.g. to send a base64 image to `upload`. | All |
| `bytesToBase64(bytes)`, `base64ToBytes(text)`, `blobToBytes(blob)` | Chunked encoding (no call-stack overflow on large images; `Buffer` in Node), strict decoding, and a `Blob`'s bytes. | All |
| `downscaleImage(blob, options?)` | Fits the image in `maxWidth` × `maxHeight` and re-encodes it with `createImageBitmap` and a canvas: `type` (default: JPEG and WebP stay, everything else becomes PNG), `quality` (`0.85`), `reencode` (re-encode even when it fits, which strips metadata such as EXIF GPS). | Browser, Electron |
| `createBase64Uploader(options?)` | `(file) => Promise<string>` for `Image` `upload`: `maxBytes`, `allowedTypes`, `downscale`. With `downscale`, the original's type is checked before decoding and the limit applies to the result. | All (downscale: browser) |
| `extractRtfImages(rtf, options?)` | PNG and JPEG `\pict` pictures (`\pngblip`, `\jpegblip`, hex or `\bin`) in document order, with their display size in px; skips `\nonshppict` duplicates, WMF/EMF, pictures whose bytes do not match, and pictures over `maxBytes`. Never throws. | All |

Defaults: `maxBytes` is `DEFAULT_MAX_IMAGE_BYTES` (5 MB). Errors are `ImageToolsError` with a `code`: `empty`, `too-large`, `unsupported-type`, `type-mismatch`, `invalid-data`, `unavailable`.
