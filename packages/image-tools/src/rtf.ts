import { sniffImageType } from "./bytes.js";
import { DEFAULT_MAX_IMAGE_BYTES } from "./data-url.js";

/** A PNG or JPEG picture found in RTF. */
export interface RtfImage {
  readonly bytes: Uint8Array;
  readonly type: "image/png" | "image/jpeg";
  /** Display size in CSS px (`\picwgoal` × `\picscalex`), when the RTF gives one. */
  readonly width: number | null;
  readonly height: number | null;
}

export interface ExtractRtfImagesOptions {
  /** Pictures larger than this, in bytes, are skipped. Default 5 MB. */
  readonly maxBytes?: number;
}

interface Picture {
  type: "image/png" | "image/jpeg" | null;
  hex: string[];
  binary: number[];
  goalWidth: number | null;
  goalHeight: number | null;
  scaleX: number;
  scaleY: number;
}

interface Group {
  /** Inside `\nonshppict` (a duplicate for old readers) or another ignored destination. */
  readonly skip: boolean;
  picture: Picture | null;
  ignoreNext: boolean;
}

const twipsToPx = (twips: number | null, scale: number): number | null =>
  twips && twips > 0 ? Math.round(((twips * scale) / 100 / 15) * 100) / 100 : null;

const hexToBytes = (hex: string): Uint8Array => {
  const bytes = new Uint8Array(hex.length >> 1);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
};

const isHexDigit = (code: number): boolean =>
  (code >= 48 && code <= 57) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);

/**
 * PNG and JPEG pictures (`\pict` with `\pngblip` / `\jpegblip`) in RTF, such as Word puts on
 * the clipboard, in document order. `\nonshppict` copies (duplicates for old readers) are
 * skipped, and so are WMF/EMF/other formats, pictures whose bytes do not match their declared
 * format, and pictures over `maxBytes`. Never throws on malformed RTF.
 */
export const extractRtfImages = (
  rtf: string,
  options: ExtractRtfImagesOptions = {}
): RtfImage[] => {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const images: RtfImage[] = [];
  const stack: Group[] = [{ skip: false, picture: null, ignoreNext: false }];
  const current = (): Group => stack[stack.length - 1] as Group;

  const finish = (picture: Picture): void => {
    const hex = picture.hex.join("");
    const bytes =
      picture.binary.length > 0
        ? new Uint8Array(picture.binary)
        : hexToBytes(hex.length % 2 === 0 ? hex : hex.slice(0, -1));
    if (!picture.type || bytes.length === 0 || bytes.length > maxBytes) {
      return;
    }
    if (sniffImageType(bytes) !== picture.type) {
      return;
    }
    images.push({
      bytes,
      type: picture.type,
      width: twipsToPx(picture.goalWidth, picture.scaleX),
      height: twipsToPx(picture.goalHeight, picture.scaleY)
    });
  };

  let index = 0;
  while (index < rtf.length) {
    const character = rtf[index] as string;
    if (character === "{") {
      stack.push({ skip: current().skip, picture: null, ignoreNext: false });
      index += 1;
      continue;
    }
    if (character === "}") {
      const group = stack.length > 1 ? stack.pop() : undefined;
      if (group?.picture && !group.skip) {
        finish(group.picture);
      }
      index += 1;
      continue;
    }
    if (character === "\\") {
      const word = /^\\([a-zA-Z]{1,32})(-?\d{1,10})? ?/.exec(rtf.slice(index, index + 45));
      if (!word) {
        // Control symbol: `\'hh` (a hex-escaped character), `\*`, `\\`, `\{`…
        const next = rtf[index + 1];
        if (next === "*") {
          current().ignoreNext = true;
        }
        index += next === "'" ? 4 : 2;
        continue;
      }
      index += word[0].length;
      const name = word[1] as string;
      const parameter = word[2] === undefined ? null : Number(word[2]);
      const group = current();
      const ignored = group.ignoreNext;
      group.ignoreNext = false;
      if (name === "nonshppict") {
        stack[stack.length - 1] = { ...group, skip: true };
        continue;
      }
      if (name === "pict" && !group.skip) {
        group.picture = {
          type: null,
          hex: [],
          binary: [],
          goalWidth: null,
          goalHeight: null,
          scaleX: 100,
          scaleY: 100
        };
        continue;
      }
      if (ignored && !group.picture && name !== "shppict") {
        // An unknown `{\*\destination …}`: its text is not content.
        stack[stack.length - 1] = { ...group, skip: true };
        continue;
      }
      const picture = group.picture;
      if (!picture) {
        continue;
      }
      if (name === "pngblip") {
        picture.type = "image/png";
      } else if (name === "jpegblip") {
        picture.type = "image/jpeg";
      } else if (name === "picwgoal") {
        picture.goalWidth = parameter;
      } else if (name === "pichgoal") {
        picture.goalHeight = parameter;
      } else if (name === "picscalex" && parameter !== null && parameter > 0) {
        picture.scaleX = parameter;
      } else if (name === "picscaley" && parameter !== null && parameter > 0) {
        picture.scaleY = parameter;
      } else if (name === "bin" && parameter !== null && parameter > 0) {
        for (let offset = 0; offset < parameter && index + offset < rtf.length; offset += 1) {
          picture.binary.push(rtf.charCodeAt(index + offset) & 0xff);
        }
        index += parameter;
      }
      continue;
    }
    const picture = current().picture;
    if (picture && !current().skip) {
      // Hex data runs until the next control word or group.
      let end = index;
      while (end < rtf.length && rtf[end] !== "\\" && rtf[end] !== "{" && rtf[end] !== "}") {
        end += 1;
      }
      let run = "";
      for (let position = index; position < end; position += 1) {
        if (isHexDigit(rtf.charCodeAt(position))) {
          run += rtf[position];
        }
      }
      picture.hex.push(run);
      index = end;
      continue;
    }
    index += 1;
  }
  return images;
};
