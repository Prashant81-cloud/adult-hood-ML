import crypto from "node:crypto";
import { env } from "../config/env.js";

const FIELD_ENCRYPTION_PREFIX = "enc:v1:";
const DEFAULT_FIELD_PURPOSE = "adulthood-sensitive-field-v1";

function deriveAesKey(purpose: string): Buffer {
  const rootSecret =
    purpose === DEFAULT_FIELD_PURPOSE && env.DATA_ENCRYPTION_KEY
      ? env.DATA_ENCRYPTION_KEY
      : env.JWT_SECRET;
  return crypto
    .createHash("sha256")
    .update(`${rootSecret}:${purpose}`)
    .digest();
}

export function encryptSecretAtRest(plaintext: string, purpose: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    deriveAesKey(purpose),
    iv
  );
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecretAtRest(
  payload: string,
  purpose: string
): string | null {
  try {
    const [ivPart, tagPart, dataPart] = payload.split(".");
    if (!ivPart || !tagPart || !dataPart) return null;

    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      deriveAesKey(purpose),
      Buffer.from(ivPart, "base64url")
    );
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataPart, "base64url")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * Encrypts sensitive field values with an explicit prefix so legacy plaintext
 * database records remain readable until re-saved.
 */
export function encryptFieldAtRest(plaintext: string): string {
  if (!plaintext) return plaintext;
  if (plaintext.startsWith(FIELD_ENCRYPTION_PREFIX)) return plaintext;
  return `${FIELD_ENCRYPTION_PREFIX}${encryptSecretAtRest(plaintext, DEFAULT_FIELD_PURPOSE)}`;
}

export function decryptFieldAtRest(stored: string): string {
  if (!stored || !stored.startsWith(FIELD_ENCRYPTION_PREFIX)) {
    return stored;
  }
  const decrypted = decryptSecretAtRest(
    stored.slice(FIELD_ENCRYPTION_PREFIX.length),
    DEFAULT_FIELD_PURPOSE
  );
  return decrypted ?? "";
}

export function encryptJsonAtRest(value: unknown): string {
  return encryptFieldAtRest(JSON.stringify(value));
}

export function decryptJsonAtRest<T>(
  stored: string | null | undefined,
  fallback: T
): T {
  if (!stored) return fallback;
  try {
    const plain = decryptFieldAtRest(stored);
    return JSON.parse(plain) as T;
  } catch {
    return fallback;
  }
}
