import { afterEach, describe, expect, test, vi } from "vitest";

import {
  base64ToBytes,
  blobToBytes,
  bytesToBase64,
  checkImageBytes,
  createBase64Uploader,
  DEFAULT_MAX_IMAGE_BYTES,
  dataURLToBlob,
  dataURLToBytes,
  downscaleImage,
  extractRtfImages,
  ImageToolsError,
  sniffImageType,
  toDataURL
} from "@lexion-rte/image-tools";
import { isSafeImageSrc } from "@lexion-rte/starter-kit";

const pngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const png = Uint8Array.from(Buffer.from(pngBase64, "base64"));
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const bytes = (...parts: Array<string | number[]>): Uint8Array<ArrayBuffer> =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? Array.from(part, (c) => c.charCodeAt(0)) : part
    )
  );
const gif = bytes("GIF89a", [1, 0, 1, 0]);
const webp = bytes("RIFF", [0x1a, 0, 0, 0], "WEBPVP8 ");
const avif = bytes([0, 0, 0, 0x1c], "ftyp", "avif", [0, 0, 0, 0], "mif1", "miaf");
const avifCompatible = bytes([0, 0, 0, 0x18], "ftyp", "mif1", [0, 0, 0, 0], "avis");
const heic = bytes([0, 0, 0, 0x18], "ftyp", "heic", "avif", "mif1");
const bmp = bytes("BM", [0x3a, 0, 0, 0, 0, 0, 0, 0, 0x36, 0, 0, 0, 40, 0, 0, 0]);
const svg = bytes('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

const expectCode = async (promise: Promise<unknown> | (() => unknown), code: string) => {
  const run = typeof promise === "function" ? Promise.resolve().then(promise) : promise;
  await expect(run).rejects.toMatchObject({ name: "ImageToolsError", code });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sniffImageType", () => {
  test("detects each format by its magic bytes", () => {
    expect(sniffImageType(png)).toBe("image/png");
    expect(sniffImageType(jpeg)).toBe("image/jpeg");
    expect(sniffImageType(gif)).toBe("image/gif");
    expect(sniffImageType(bytes("GIF87a"))).toBe("image/gif");
    expect(sniffImageType(webp)).toBe("image/webp");
    expect(sniffImageType(avif)).toBe("image/avif");
    expect(sniffImageType(avifCompatible)).toBe("image/avif");
    expect(sniffImageType(bmp)).toBe("image/bmp");
  });

  test("rejects SVG, HTML, text and lookalikes", () => {
    for (const input of [
      svg,
      bytes("<!doctype html><img src=x onerror=alert(1)>"),
      bytes("BM is not a bitmap header"),
      bytes("RIFF", [0, 0, 0, 0], "WAVE"),
      heic,
      png.subarray(0, 4),
      new Uint8Array()
    ]) {
      expect(sniffImageType(input)).toBeNull();
    }
  });
});

describe("base64", () => {
  const sample = new Uint8Array(100_000).map((_, index) => (index * 7919) % 256);

  test("bytesToBase64 matches Buffer byte for byte, with and without Buffer", () => {
    const expected = Buffer.from(sample).toString("base64");
    expect(bytesToBase64(sample)).toBe(expected);
    vi.stubGlobal("Buffer", undefined);
    expect(bytesToBase64(sample)).toBe(expected);
    expect(bytesToBase64(new Uint8Array())).toBe("");
  });

  test("base64ToBytes decodes with and without Buffer, and rejects non-base64", () => {
    const encoded = Buffer.from(sample).toString("base64");
    expect(base64ToBytes(encoded)).toEqual(sample);
    vi.stubGlobal("Buffer", undefined);
    expect(base64ToBytes(`${encoded.slice(0, 40)}\n${encoded.slice(40)}`)).toEqual(sample);
    expect(() => base64ToBytes("not base64!")).toThrow(ImageToolsError);
    expect(() => base64ToBytes("abcde")).toThrow(/base64/);
  });
});

describe("toDataURL", () => {
  test("encodes every input kind with the sniffed type", async () => {
    const url = `data:image/png;base64,${pngBase64}`;
    expect(await toDataURL(png)).toBe(url);
    expect(await toDataURL(png.buffer.slice(png.byteOffset, png.byteOffset + png.length))).toBe(
      url
    );
    expect(await toDataURL(new Blob([png]))).toBe(url);
    expect(await toDataURL(new File([png], "photo.png", { type: "image/png" }))).toBe(url);
    expect(await toDataURL(jpeg, { declaredType: "image/jpg" })).toMatch(
      /^data:image\/jpeg;base64,/
    );
  });

  test("every URL it makes passes isSafeImageSrc with allowBase64", async () => {
    for (const input of [png, jpeg, gif, webp, avif, bmp]) {
      expect(isSafeImageSrc(await toDataURL(input), { allowBase64: true })).toBe(true);
    }
  });

  test("rejects unknown types, mismatches, disallowed types, empty and large input", async () => {
    await expectCode(
      toDataURL(new File([svg], "cat.png", { type: "image/png" })),
      "unsupported-type"
    );
    await expectCode(toDataURL(new File([png], "x.jpg", { type: "image/jpeg" })), "type-mismatch");
    await expectCode(
      toDataURL(new File([svg], "x.svg", { type: "image/svg+xml" })),
      "unsupported-type"
    );
    await expectCode(toDataURL(gif, { allowedTypes: ["image/png"] }), "unsupported-type");
    await expectCode(toDataURL(new Uint8Array()), "empty");
    await expectCode(toDataURL(png, { maxBytes: 10 }), "too-large");
    expect(DEFAULT_MAX_IMAGE_BYTES).toBe(5 * 1024 * 1024);
    // A non-image declared type (e.g. application/octet-stream) is not a mismatch.
    expect(await toDataURL(new Blob([png], { type: "application/octet-stream" }))).toMatch(
      /^data:image\/png/
    );
  });

  test("checkImageBytes returns the type", () => {
    expect(checkImageBytes(png)).toBe("image/png");
    expect(() => checkImageBytes(png, { declaredType: "image/gif; charset=x" })).toThrow(/claims/);
  });
});

describe("data URLs back to bytes", () => {
  test("dataURLToBytes and dataURLToBlob", async () => {
    const url = await toDataURL(png);
    expect(dataURLToBytes(url)).toEqual({ bytes: png, type: "image/png" });
    const blob = dataURLToBlob(url);
    expect(blob.type).toBe("image/png");
    expect(await blobToBytes(blob)).toEqual(png);
    expect(dataURLToBytes(`DATA:IMAGE/PNG;name=x.png;base64,${pngBase64}`).type).toBe("image/png");
  });

  test("rejects non-images, wrong types and broken URLs", async () => {
    await expectCode(() => dataURLToBytes("https://example.com/x.png"), "invalid-data");
    await expectCode(() => dataURLToBytes(`data:image/png,${pngBase64}`), "invalid-data");
    await expectCode(
      () => dataURLToBytes(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`),
      "unsupported-type"
    );
    await expectCode(
      () => dataURLToBytes(`data:text/html;base64,${pngBase64}`),
      "unsupported-type"
    );
    await expectCode(() => dataURLToBytes(`data:image/jpeg;base64,${pngBase64}`), "type-mismatch");
    await expectCode(() => dataURLToBytes("data:image/png;base64,***"), "invalid-data");
    await expectCode(
      () => dataURLToBlob(`data:image/png;base64,${pngBase64}`, { maxBytes: 5 }),
      "too-large"
    );
  });
});

describe("createBase64Uploader", () => {
  test("returns a data URL for images and rejects the rest", async () => {
    const upload = createBase64Uploader({ maxBytes: 1000 });
    expect(await upload(new File([png], "a.png", { type: "image/png" }))).toBe(
      `data:image/png;base64,${pngBase64}`
    );
    await expectCode(upload(new File([svg], "a.png", { type: "image/png" })), "unsupported-type");
    await expectCode(upload(new File([new Uint8Array(2000).fill(1)], "big.png")), "too-large");
  });

  test("downscales first when asked, checking the original type before decoding", async () => {
    const decode = vi.fn(async () => ({ width: 4000, height: 2000, close: vi.fn() }));
    vi.stubGlobal("createImageBitmap", decode);
    const drawImage = vi.fn();
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        public constructor(
          public width: number,
          public height: number
        ) {}
        public getContext() {
          return { drawImage };
        }
        public convertToBlob() {
          return Promise.resolve(new Blob([jpeg], { type: "image/jpeg" }));
        }
      }
    );
    const upload = createBase64Uploader({ maxBytes: 100, downscale: { maxWidth: 2000 } });
    expect(await upload(new File([jpeg], "photo.jpg", { type: "image/jpeg" }))).toMatch(
      /^data:image\/jpeg;base64,/
    );
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2000, 1000);

    await expectCode(
      upload(new File([svg], "photo.jpg", { type: "image/jpeg" })),
      "unsupported-type"
    );
    expect(decode).toHaveBeenCalledTimes(1);
  });
});

describe("downscaleImage", () => {
  const stubBitmap = (width: number, height: number) => {
    const close = vi.fn();
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width, height, close }))
    );
    return close;
  };

  test("returns an image that fits unchanged, unless reencode is set", async () => {
    const close = stubBitmap(100, 50);
    const blob = new Blob([png], { type: "image/png" });
    expect(await downscaleImage(blob, { maxWidth: 200, maxHeight: 200 })).toBe(blob);
    expect(close).toHaveBeenCalled();
  });

  test("uses a DOM canvas and keeps PNG for screenshots", async () => {
    stubBitmap(3000, 3000);
    const toBlob = vi.fn((callback: (blob: Blob | null) => void, type: string, quality: number) => {
      expect([type, quality]).toEqual(["image/png", 0.85]);
      callback(new Blob([png], { type }));
    });
    const drawImage = vi.fn();
    vi.spyOn(document, "createElement").mockReturnValueOnce({
      width: 0,
      height: 0,
      getContext: () => ({ drawImage }),
      toBlob
    } as unknown as HTMLElement);
    vi.stubGlobal("OffscreenCanvas", undefined);
    const result = await downscaleImage(new Blob([gif]), { maxHeight: 1000 });
    expect(result.type).toBe("image/png");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1000, 1000);
  });

  test("reencode with an explicit type and quality", async () => {
    stubBitmap(10, 10);
    const toBlob = vi.fn((callback: (blob: Blob | null) => void, type: string, quality: number) => {
      expect([type, quality]).toEqual(["image/webp", 1]);
      callback(null);
    });
    vi.spyOn(document, "createElement").mockReturnValueOnce({
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob
    } as unknown as HTMLElement);
    vi.stubGlobal("OffscreenCanvas", undefined);
    await expectCode(
      downscaleImage(new Blob([jpeg]), { reencode: true, type: "image/webp", quality: 3 }),
      "invalid-data"
    );
  });

  test("reports what is missing", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    await expectCode(downscaleImage(new Blob([png])), "unavailable");

    stubBitmap(10, 10);
    await expectCode(downscaleImage(new Blob([svg])), "unsupported-type");

    vi.stubGlobal("OffscreenCanvas", undefined);
    vi.spyOn(document, "createElement").mockReturnValueOnce({
      getContext: () => null
    } as unknown as HTMLElement);
    await expectCode(downscaleImage(new Blob([png]), { reencode: true }), "unavailable");

    vi.spyOn(document, "createElement").mockReturnValueOnce({
      getContext: () => ({ drawImage: vi.fn() })
    } as unknown as HTMLElement);
    await expectCode(downscaleImage(new Blob([png]), { reencode: true }), "unavailable");

    vi.stubGlobal("document", undefined);
    await expectCode(downscaleImage(new Blob([png]), { reencode: true }), "unavailable");
  });
});

describe("extractRtfImages", () => {
  const hex = (data: Uint8Array, width = 64): string =>
    Buffer.from(data)
      .toString("hex")
      .replace(new RegExp(`(.{${width}})`, "g"), "$1\r\n");
  const wmf = new Uint8Array([0xd7, 0xcd, 0xc6, 0x9a, 0, 0]);

  // Synthetic RTF shaped like Word's clipboard output: \shppict with the real picture, then
  // \nonshppict with a WMF copy for old readers.
  const wordRtf =
    "{\\rtf1\\ansi\\ansicpg1252{\\fonttbl{\\f0 Calibri;}}{\\*\\generator Word;}" +
    "\\pard Report text \\'e9 {\\*\\shppict{\\pict{\\*\\picprop{\\sp{\\sn shapeType}{\\sv 75}}}" +
    "\\picscalex50\\picscaley100\\piccropl0\\picw26\\pich26\\picwgoal1500\\pichgoal750\\pngblip" +
    `{\\*\\blipuid 0123456789abcdef0123456789abcdef}${hex(png)}}}` +
    `{\\nonshppict{\\pict\\picw26\\pich26\\picwgoal1500\\pichgoal750\\wmetafile8 ${hex(wmf)}}}` +
    ` more {\\pict\\jpegblip ${hex(jpeg, 8)}}` +
    `{\\pict\\emfblip ${hex(wmf)}}` +
    "\\par}";

  test("returns PNG and JPEG pictures in order, skipping duplicates and other formats", () => {
    const images = extractRtfImages(wordRtf);
    expect(images).toEqual([
      { bytes: png, type: "image/png", width: 50, height: 50 },
      { bytes: jpeg, type: "image/jpeg", width: null, height: null }
    ]);
  });

  test("reads \\bin data", () => {
    const binary = String.fromCharCode(...png);
    expect(extractRtfImages(`{\\rtf1{\\pict\\pngblip\\bin${png.length} ${binary}}}`)).toEqual([
      { bytes: png, type: "image/png", width: null, height: null }
    ]);
  });

  test("skips mismatched, oversized and empty pictures", () => {
    expect(extractRtfImages(`{\\rtf1{\\pict\\jpegblip ${hex(png)}}}`)).toEqual([]);
    expect(extractRtfImages(`{\\rtf1{\\pict\\pngblip ${hex(png)}}}`, { maxBytes: 10 })).toEqual([]);
    expect(extractRtfImages("{\\rtf1{\\pict\\pngblip }}")).toEqual([]);
    expect(extractRtfImages(`{\\rtf1{\\pict ${hex(png)}}}`)).toEqual([]);
  });

  test("ignores the contents of unknown \\* destinations", () => {
    expect(extractRtfImages(`{\\rtf1{\\*\\unknowndest{\\pict\\pngblip ${hex(png)}}}}`)).toEqual([]);
  });

  test("never throws on malformed RTF", () => {
    for (const rtf of [
      "",
      "}}}{",
      "{\\pict\\pngblip 89504e",
      `{\\pict\\pngblip ${hex(png)}0}`,
      "{\\rtf1\\",
      "{\\pict\\bin999 x}",
      "\\'",
      "plain text"
    ]) {
      expect(() => extractRtfImages(rtf)).not.toThrow();
    }
    // An odd trailing hex digit is dropped.
    expect(extractRtfImages(`{\\pict\\pngblip ${hex(png)}0}`)).toHaveLength(1);
  });
});
