# @lexion-rte/image-tools

## 0.1.0

### Minor Changes

- 700e9d2: New package `@lexion-rte/image-tools`: safe base64 images for Lexion, with no dependencies (browsers, Electron, Node 18+). `sniffImageType` (magic bytes; never SVG), `toDataURL` / `dataURLToBytes` / `dataURLToBlob` with size limits (`maxBytes`, default 5 MB), allowed types and a check that the declared type matches the bytes, chunked `bytesToBase64`, `downscaleImage` (canvas resize and re-encode, browser and Electron), `createBase64Uploader` (an `upload` function for `Image` with `allowBase64`), and `extractRtfImages` (PNG/JPEG pictures from Word's RTF, skipping `\nonshppict` duplicates and WMF/EMF). Errors are `ImageToolsError` with a stable `code`.
