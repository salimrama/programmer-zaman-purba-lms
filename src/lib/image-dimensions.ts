export const MAX_CERTIFICATE_TEMPLATE_BYTES = 5 * 1024 * 1024;
export const MAX_CERTIFICATE_TEMPLATE_DIMENSION = 4096;

export type SupportedImageMime = "image/png" | "image/jpeg";

export interface ImageDimensions {
  width: number;
  height: number;
  mimeType: SupportedImageMime;
}

export function detectSupportedImageMime(
  data: Uint8Array,
): SupportedImageMime | null {
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    data.length >= 3 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff
  ) {
    return "image/jpeg";
  }
  return null;
}

function parsePngDimensions(data: Uint8Array): ImageDimensions | null {
  if (detectSupportedImageMime(data) !== "image/png" || data.length < 24) {
    return null;
  }
  const chunkType = Buffer.from(data.subarray(12, 16)).toString("ascii");
  if (chunkType !== "IHDR") {
    return null;
  }
  const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const width = view.readUInt32BE(16);
  const height = view.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { width, height, mimeType: "image/png" };
}

function parseJpegDimensions(data: Uint8Array): ImageDimensions | null {
  if (detectSupportedImageMime(data) !== "image/jpeg") {
    return null;
  }
  const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  let offset = 2;
  while (offset + 1 < view.length) {
    if (view[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < view.length && view[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= view.length) {
      break;
    }
    const marker = view[offset];
    offset += 1;
    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd9)
    ) {
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      break;
    }
    if (offset + 2 > view.length) {
      break;
    }
    const segmentLength = view.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > view.length) {
      break;
    }
    const isStartOfFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isStartOfFrame) {
      if (segmentLength < 7) {
        return null;
      }
      const height = view.readUInt16BE(offset + 3);
      const width = view.readUInt16BE(offset + 5);
      if (width <= 0 || height <= 0) {
        return null;
      }
      return { width, height, mimeType: "image/jpeg" };
    }
    offset += segmentLength;
  }
  return null;
}

export function parseImageDimensions(data: Uint8Array): ImageDimensions | null {
  const mimeType = detectSupportedImageMime(data);
  if (mimeType === "image/png") {
    return parsePngDimensions(data);
  }
  if (mimeType === "image/jpeg") {
    return parseJpegDimensions(data);
  }
  return null;
}
