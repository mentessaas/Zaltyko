import { z } from "zod";

import { legalBasisSchema } from "./list";

/** 1.5 MB: a page of a notebook at 1,600 pixels fits several times. */
export const PHOTO_MAX_BYTES = 1_500_000;
/** Longest side, as the browser leaves it. */
export const PHOTO_MAX_SIDE = 1_600;

export const photoInputSchema = z
  .object({
    /** The JPEG in base 64. */
    photo: z.base64().max(Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 4),
    /** She covered phones, addresses and birth dates, and says so. */
    covered: z.literal(true),
    legalBasisConfirmed: legalBasisSchema,
  })
  .strict();

/**
 * The browser redraws the photo before sending it, so what arrives is a plain
 * JPEG. Anything else is refused instead of cleaned: another format, or a JPEG
 * that still carries the segments where phones write the place, the date and a
 * thumbnail of the picture before it was covered.
 */
export function isPlainJpeg(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes.length > PHOTO_MAX_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return false;
    const marker = bytes[offset + 1]!;
    if (marker === 0xda) return endsWithThePicture(bytes, offset);
    // APP1 to APP15 (Exif, XMP, IPTC, maker notes, more pictures) and comments. APP0 is JFIF, and the colour profile
    // that browsers write in APP2 is the only other one that says nothing.
    const isColour = marker === 0xe2 && String.fromCharCode(...bytes.subarray(offset + 4, offset + 16)) === "ICC_PROFILE\0";
    if (((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) && !isColour) return false;
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (length < 2) return false;
    // SOF0 to SOF15, without the tables that share the range: height and width.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const side = (at: number) => (bytes[offset + at]! << 8) | bytes[offset + at + 1]!;
      if (offset + 9 > bytes.length || Math.max(side(5), side(7)) > PHOTO_MAX_SIDE) return false;
    }
    offset += 2 + length;
  }
  return false;
}

/** Inside the picture only its own marks (a stuffed zero, a restart), and nothing after its end: no second photo, no data. */
function endsWithThePicture(bytes: Uint8Array, start: number): boolean {
  let at = start + 2 + ((bytes[start + 2]! << 8) | bytes[start + 3]!);
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) at += 1;
    else if (bytes[at + 1] === 0x00 || (bytes[at + 1]! >= 0xd0 && bytes[at + 1]! <= 0xd7)) at += 2;
    else return bytes[at + 1] === 0xd9 && at + 2 === bytes.length;
  }
  return false;
}
