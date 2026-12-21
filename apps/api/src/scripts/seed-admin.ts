import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { z } from "zod";
import { strongPasswordSchema } from "@adulthood/shared";
import { AdminAuditLog } from "../models/AdminAuditLog.js";
import { User } from "../models/User.js";
import { hashPassword } from "../services/auth.service.js";
import { AppError } from "../utils/errors.js";

const bootstrapEnvSchema = z.object({
  INITIAL_ADMIN_NAME: z
    .string()
    .trim()
    .min(2, "INITIAL_ADMIN_NAME must be at least 2 characters")
    .max(100, "INITIAL_ADMIN_NAME must be at most 100 characters"),
  INITIAL_ADMIN_EMAIL: z
    .string()
    .trim()
    .toLowerCase()
    .email("INITIAL_ADMIN_EMAIL must be a valid email address"),
  INITIAL_ADMIN_PASSWORD: strongPasswordSchema,
});

export interface BootstrapAdminResult {
  created: boolean;
  reason: "created" | "admin_already_exists";
  adminId?: string;
}

/**
 * Creates the initial administrator account once if no administrator exists yet.
 * Never overwrites an existing administrator and never logs plaintext credentials.
 */
export async function bootstrapInitialAdmin(
  envSource: Record<string, string | undefined> = process.env
): Promise<BootstrapAdminResult> {
  const existingAdmin = await User.findOne({ role: "admin" }).select("_id");
  if (existingAdmin) {
    return {
      created: false,
      reason: "admin_already_exists",
      adminId: existingAdmin._id.toString(),
    };
  }

  const parsed = bootstrapEnvSchema.safeParse({
    INITIAL_ADMIN_NAME: envSource.INITIAL_ADMIN_NAME,
    INITIAL_ADMIN_EMAIL: envSource.INITIAL_ADMIN_EMAIL,
    INITIAL_ADMIN_PASSWORD: envSource.INITIAL_ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    const fieldMessages = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new AppError(
      400,
      `Invalid initial admin bootstrap configuration (${fieldMessages})`,
      "INVALID_BOOTSTRAP_CONFIG"
    );
  }

  const {
    INITIAL_ADMIN_NAME: name,
    INITIAL_ADMIN_EMAIL: email,
    INITIAL_ADMIN_PASSWORD: password,
  } = parsed.data;

  const existingByEmail = await User.findOne({ email }).select("_id role");
  if (existingByEmail) {
    throw new AppError(
      409,
      "Cannot bootstrap initial administrator: an account with INITIAL_ADMIN_EMAIL already exists.",
      "BOOTSTRAP_EMAIL_CONFLICT"
    );
  }

  const passwordHash = await hashPassword(password);
  const admin = await User.create({
    name,
    email,
    passwordHash,
    role: "admin",
    status: "active",
    preferredLanguage: "en",
    mustChangePassword: false,
  });

  await AdminAuditLog.create({
    actorId: admin._id,
    targetUserId: admin._id,
    action: "admin_created",
    details: { source: "bootstrap_cli" },
  });

  return {
    created: true,
    reason: "created",
    adminId: admin._id.toString(),
  };
}

async function runCli(): Promise<void> {
  const { env } = await import("../config/env.js");
  await mongoose.connect(env.MONGODB_URI);

  try {
    const result = await bootstrapInitialAdmin(process.env);
    if (result.created) {
      console.log("Initial administrator account created successfully.");
    } else {
      console.log(
        "Bootstrap skipped: an administrator account already exists."
      );
    }
  } finally {
    await mongoose.disconnect();
  }
}

const isEntrypoint =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  runCli().catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : "Failed to bootstrap initial admin";
    console.error(`Bootstrap failed: ${message}`);
    process.exitCode = 1;
  });
}
