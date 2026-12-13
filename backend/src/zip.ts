import { inflateRawSync } from "node:zlib";

export interface ZipCodeFile {
  path: string;
  content: string;
}

const supportedExtensions = /\.(?:[jt]sx?|c(?:pp)?|h(?:pp)?|cs|java|py|go|rs|php|rb|swift|kt|kts|vue|svelte|html|css|json|ya?ml)$/i;
const sensitiveNames = /(^|\/)(?:\.env(?:\..*)?|\.git(?:\/|$)|node_modules(?:\/|$)|dist(?:\/|$)|build(?:\/|$))/i;

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    let mask = 0;
    for (let bit = 0; bit < 8; bit++) {
      mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function extractCodeFromZip(rawZip: Buffer): ZipCodeFile[] {
  if (rawZip.length < 22) throw new Error("Invalid ZIP archive.");
  let centralOffset = -1;
  for (let i = rawZip.length - 22; i >= Math.max(0, rawZip.length - 65557); i--) {
    if (rawZip.readUInt32LE(i) === 0x06054b50) {
      centralOffset = rawZip.readUInt32LE(i + 16);
      break;
    }
  }
  if (centralOffset < 0) throw new Error("Invalid ZIP: central directory not found.");

  const files: ZipCodeFile[] = [];
  let offset = centralOffset;
  let entries = 0;
  while (offset + 46 <= rawZip.length && rawZip.readUInt32LE(offset) === 0x02014b50) {
    entries++;
    if (entries > 500) throw new Error("ZIP archive has too many entries.");
    const method = rawZip.readUInt16LE(offset + 10);
    const compressedSize = rawZip.readUInt32LE(offset + 20);
    const crc = rawZip.readUInt32LE(offset + 16);
    const fileNameLength = rawZip.readUInt16LE(offset + 28);
    const extraLength = rawZip.readUInt16LE(offset + 30);
    const commentLength = rawZip.readUInt16LE(offset + 32);
    const localHeaderOffset = rawZip.readUInt32LE(offset + 42);
    const name = rawZip.subarray(offset + 46, offset + 46 + fileNameLength).toString("utf8").replace(/\\/g, "/");

    const localNameLength = rawZip.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = rawZip.readUInt16LE(localHeaderOffset + 28);
    const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = rawZip.subarray(dataOffset, dataOffset + compressedSize);

    if (name && !name.endsWith("/") && supportedExtensions.test(name) && !sensitiveNames.test(name) &&
        !name.includes("../") && !name.startsWith("/") && !name.includes(":/")) {
      let content: Buffer;
      if (method === 0) content = compressed;
      else if (method === 8) content = inflateRawSync(compressed);
      else throw new Error("Unsupported ZIP compression method.");
      if (crc32(content) !== crc) throw new Error("ZIP archive contains corrupted file data.");
      if (content.length <= 500_000) files.push({ path: name, content: content.toString("utf8") });
    }
    offset = offset + 46 + fileNameLength + extraLength + commentLength;
  }
  return files;
}
