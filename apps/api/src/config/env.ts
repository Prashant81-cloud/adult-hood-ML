import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const envCandidates = [
  path.resolve(__dirname, "../../.env"),
  path.resolve(__dirname, "../../../../.env"),
  path.resolve(process.cwd(), ".env"),
];

const seenPaths = new Set<string>();
for (const envPath of envCandidates) {
  if (!seenPaths.has(envPath) && fs.existsSync(envPath)) {
    seenPaths.add(envPath);
    dotenv.config({ path: envPath });
  }
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().default(5000),

  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

  FRONTEND_URL: z.string().url().default("http://localhost:3000"),

  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),

  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 characters")
    .optional(),

  JWT_ACCESS_EXPIRES_IN: z.string().min(2).default("15m"),

  JWT_REFRESH_EXPIRES_IN: z.string().min(2).default("7d"),

  DATA_ENCRYPTION_KEY: z
    .string()
    .min(32, "DATA_ENCRYPTION_KEY must be at least 32 characters")
    .optional(),

  ENFORCE_HTTPS: z.coerce.boolean().default(false),

  LLM_PROVIDER: z
    .enum(["auto", "gemini", "openai", "fallback"])
    .default("auto"),

  LLM_API_KEY: z.string().min(1).optional(),

  LLM_MODEL: z.string().min(1).optional(),

  BHASHINI_API_KEY: z.string().min(1).optional(),

  BHASHINI_API_URL: z
    .string()
    .url()
    .default("https://dhruva-api.bhashini.gov.in/services/inference/pipeline"),

  BHASHINI_TTS_GENDER: z.enum(["female", "male"]).default("female"),
});

export const env = envSchema.parse(process.env);
