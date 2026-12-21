import crypto from "node:crypto";
import QRCode from "qrcode";
import { env } from "../../config/env.js";
import {
  decryptSecretAtRest,
  encryptSecretAtRest,
} from "../../utils/secrets.js";

// Unambiguous characters (no 0/O/1/I) for senior-friendly visual legibility.
const IDENTITY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const QR_ENCRYPTION_PURPOSE = "adulthood-qr-token-encryption-v1";

/** Generate a cryptographically random, non-guessable AHID-XXXX-XXXX-XXXX identifier. */
export function generateIdentityNumber(): string {
  const segment = (length: number): string => {
    let out = "";
    for (let i = 0; i < length; i += 1) {
      out += IDENTITY_ALPHABET[crypto.randomInt(IDENTITY_ALPHABET.length)];
    }
    return out;
  };
  return `AHID-${segment(4)}-${segment(4)}-${segment(4)}`;
}

/** Generate a high-entropy random verification token (192 bits). */
export function generateQrVerificationToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/** Compute irreversible lookup digest for a QR verification token. */
export function hashQrVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/** Encrypt QR token at rest using AES-256-GCM so raw database backups do not expose live tokens. */
export function encryptQrVerificationToken(rawToken: string): string {
  return encryptSecretAtRest(rawToken, QR_ENCRYPTION_PURPOSE);
}

/** Decrypt stored QR token for authorized card rendering. */
export function decryptQrVerificationToken(payload: string): string | null {
  return decryptSecretAtRest(payload, QR_ENCRYPTION_PURPOSE);
}

export function buildQrVerificationPath(rawToken: string): string {
  return `/verify/${encodeURIComponent(rawToken)}`;
}

export function buildQrVerificationUrl(rawToken: string): string {
  const frontendOrigin =
    env.FRONTEND_URL.split(",")
      .map((s) => s.trim())
      .filter(Boolean)[0] ?? "http://localhost:3000";
  return `${frontendOrigin.replace(/\/+$/, "")}${buildQrVerificationPath(rawToken)}`;
}

export async function generateQrCodeDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: "M",
    width: 240,
    margin: 2,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}
