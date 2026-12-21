import { AppError } from "./errors.js";

export function sanitizeUploadFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? "document";
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  return cleaned || "document";
}

export function decodeBase64FilePayload(raw: string): Buffer {
  const commaIdx = raw.indexOf(",");
  const base64Part =
    raw.startsWith("data:") && commaIdx !== -1 ? raw.slice(commaIdx + 1) : raw;

  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Part)) {
    throw new AppError(400, "Invalid base64 file content", "INVALID_FILE");
  }
  return Buffer.from(base64Part.replace(/\s+/g, ""), "base64");
}

export function verifyUploadedMagicBytes(
  buffer: Buffer,
  mimeType: string
): boolean {
  if (mimeType === "application/pdf") {
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  }
  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}
