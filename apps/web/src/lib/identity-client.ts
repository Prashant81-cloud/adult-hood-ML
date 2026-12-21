import type { SeniorIdentityRecord } from "@adulthood/shared";
import { IDENTITY_VERIFICATION_LABELS } from "@adulthood/shared";

// Use same-origin relative URLs in the browser so Next.js rewrites keep
// HTTP-only auth cookies first-party when web and API are on different hosts.
const API_BASE_URL =
  typeof window !== "undefined"
    ? ""
    : (
        process.env.API_URL ??
        process.env.NEXT_PUBLIC_API_URL ??
        "http://localhost:5000"
      ).replace(/\/+$/, "");

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read file contents"));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

async function openProtectedBinaryDocument(
  endpointPath: string,
  fileName: string,
  fallbackError: string
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${endpointPath}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    const errJson = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(errJson?.message ?? fallbackError);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}

export async function openProtectedIdentityDocument(
  identityId: string,
  docId: string,
  fileName: string
): Promise<void> {
  return openProtectedBinaryDocument(
    `/api/identity/${encodeURIComponent(identityId)}/documents/${encodeURIComponent(docId)}`,
    fileName,
    "Unable to open identity document"
  );
}

export async function openProtectedWelfareDocument(
  requestId: string,
  docId: string,
  fileName: string
): Promise<void> {
  return openProtectedBinaryDocument(
    `/api/welfare/requests/${encodeURIComponent(requestId)}/documents/${encodeURIComponent(docId)}`,
    fileName,
    "Unable to open welfare application document"
  );
}

export async function openProtectedPrescriptionDocument(
  requestId: string,
  docId: string,
  fileName: string
): Promise<void> {
  return openProtectedBinaryDocument(
    `/api/healthcare/requests/${encodeURIComponent(requestId)}/prescriptions/${encodeURIComponent(docId)}`,
    fileName,
    "Unable to open prescription document"
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load card graphic"));
    img.src = src;
  });
}

/**
 * Renders the senior digital identity card onto a crisp PNG canvas for offline download.
 */
export async function downloadDigitalIdentityCardPng(
  identity: SeniorIdentityRecord
): Promise<void> {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas rendering unavailable in this browser");
  }

  // Card background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header band
  ctx.fillStyle = "#0f5132";
  ctx.fillRect(0, 0, canvas.width, 108);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px Arial, sans-serif";
  ctx.fillText("adultHOOD", 36, 52);
  ctx.font = "18px Arial, sans-serif";
  ctx.fillText("DIGITAL SENIOR CITIZEN IDENTITY CARD", 36, 84);

  // Status pill in header
  const statusLabel =
    IDENTITY_VERIFICATION_LABELS[identity.verificationStatus];
  ctx.fillStyle =
    identity.verificationStatus === "verified" ? "#dcfce7" : "#fef3c7";
  ctx.fillRect(640, 30, 284, 48);
  ctx.fillStyle =
    identity.verificationStatus === "verified" ? "#14532d" : "#78350f";
  ctx.font = "bold 18px Arial, sans-serif";
  ctx.fillText(statusLabel, 660, 61);

  // Photo box
  ctx.fillStyle = "#f4f4f5";
  ctx.fillRect(36, 140, 170, 200);
  ctx.strokeStyle = "#d4d4d8";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 140, 170, 200);

  if (identity.photoDataUrl) {
    try {
      const photoImg = await loadImage(identity.photoDataUrl);
      ctx.drawImage(photoImg, 36, 140, 170, 200);
    } catch {
      ctx.fillStyle = "#52525b";
      ctx.font = "bold 48px Arial, sans-serif";
      ctx.fillText(identity.fullName.slice(0, 2).toUpperCase(), 88, 255);
    }
  } else {
    ctx.fillStyle = "#52525b";
    ctx.font = "bold 48px Arial, sans-serif";
    ctx.fillText(identity.fullName.slice(0, 2).toUpperCase(), 88, 255);
  }

  // Identity text details
  ctx.fillStyle = "#52525b";
  ctx.font = "16px Arial, sans-serif";
  ctx.fillText("SENIOR CITIZEN NAME", 236, 166);
  ctx.fillStyle = "#18181b";
  ctx.font = "bold 30px Arial, sans-serif";
  ctx.fillText(identity.fullName, 236, 202);

  ctx.fillStyle = "#52525b";
  ctx.font = "16px Arial, sans-serif";
  ctx.fillText("adultHOOD IDENTITY NUMBER", 236, 250);
  ctx.fillStyle = "#0f5132";
  ctx.font = "bold 26px monospace";
  ctx.fillText(identity.identityNumber, 236, 284);

  ctx.fillStyle = "#52525b";
  ctx.font = "16px Arial, sans-serif";
  ctx.fillText("EMERGENCY CONTACT", 236, 336);
  ctx.fillStyle = "#18181b";
  ctx.font = "20px Arial, sans-serif";
  const emergencyText = identity.emergencyContact
    ? `${identity.emergencyContact.name} (${identity.emergencyContact.relationship}) · ${identity.emergencyContact.phone}`
    : "Not yet configured";
  ctx.fillText(emergencyText.slice(0, 44), 236, 368);

  // QR code panel
  if (identity.qrCodeDataUrl) {
    try {
      const qrImg = await loadImage(identity.qrCodeDataUrl);
      ctx.drawImage(qrImg, 710, 140, 210, 210);
      ctx.fillStyle = "#52525b";
      ctx.font = "14px Arial, sans-serif";
      ctx.fillText("Scan to verify status", 748, 372);
    } catch {
      // Ignore QR image draw failure cleanly
    }
  } else {
    ctx.strokeStyle = "#d4d4d8";
    ctx.strokeRect(710, 140, 210, 210);
    ctx.fillStyle = "#71717a";
    ctx.font = "16px Arial, sans-serif";
    ctx.fillText("QR Token Revoked", 742, 250);
  }

  // Disclaimer footer
  ctx.fillStyle = "#f4f4f5";
  ctx.fillRect(0, 476, canvas.width, 84);
  ctx.fillStyle = "#3f3f46";
  ctx.font = "15px Arial, sans-serif";
  ctx.fillText(
    "Platform Identity Verification Only — Not an official government-issued ID document.",
    36,
    514
  );
  ctx.fillText(
    "Verify authenticity by scanning the QR code on adultHOOD.",
    36,
    540
  );

  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `${identity.identityNumber}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
