import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { createRateLimiter } from "../src/middlewares/rateLimit.js";
import { sanitizeValue } from "../src/middlewares/sanitize.js";
import { runDeterministicFallback } from "../src/modules/assistant/fallback.provider.js";
import { detectLanguage } from "../src/modules/assistant/language.util.js";
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  verifyRefreshTokenHash,
} from "../src/utils/tokens.js";

test("detectLanguage identifies Hindi (Devanagari & Romanized) and English", () => {
  assert.equal(detectLanguage("मुझे दवाई की जरूरत है"), "hi");
  assert.equal(detectLanguage("mujhe paani ki shikayat karni hai"), "hi");
  assert.equal(detectLanguage("I need help with my pension"), "en");
  assert.equal(detectLanguage("GRV-20261219-ABC123", "hi"), "hi");
});

test("runDeterministicFallback enforces follow-ups, confirmation, and emergency safety", () => {
  const emergencyTurn = runDeterministicFallback({
    message: "I have severe chest pain, send an ambulance",
    detectedLanguage: "en",
    history: [],
    draft: {},
  });
  assert.equal(emergencyTurn.needsConfirmation, false);
  assert.match(emergencyTurn.reply, /112|108/);

  const hindiTurn1 = runDeterministicFallback({
    message: "मुझे पानी की समस्या की शिकायत करनी है",
    detectedLanguage: "hi",
    history: [],
    draft: {},
  });
  assert.equal(hindiTurn1.intent, "register_grievance");
  assert.equal(hindiTurn1.language, "hi");
  assert.equal(hindiTurn1.draft.category, "utilities");
  assert.equal(hindiTurn1.needsConfirmation, false);
  assert.ok(hindiTurn1.missingFields.includes("location"));

  const hindiTurn2 = runDeterministicFallback({
    message: "सेक्टर 18, ब्लॉक ए",
    detectedLanguage: "hi",
    history: [],
    draft: hindiTurn1.draft,
    pendingMissingField: "location",
  });
  assert.equal(hindiTurn2.needsConfirmation, true);
  assert.equal(hindiTurn2.missingFields.length, 0);
  assert.ok(hindiTurn2.summary);
});

test("JWT access and refresh tokens enforce domain separation and hash verification", () => {
  const accessToken = signAccessToken("user-123", "senior");
  const refreshToken = signRefreshToken("user-123");

  const accessPayload = verifyAccessToken(accessToken);
  assert.equal(accessPayload.sub, "user-123");
  assert.equal(accessPayload.role, "senior");

  const refreshPayload = verifyRefreshToken(refreshToken);
  assert.equal(refreshPayload.sub, "user-123");
  assert.ok(refreshPayload.jti);

  // Cross-token verification must fail
  assert.throws(() => verifyRefreshToken(accessToken));
  assert.throws(() => verifyAccessToken(refreshToken));

  const storedHash = hashRefreshToken(refreshToken);
  assert.equal(verifyRefreshTokenHash(refreshToken, storedHash), true);
  assert.equal(verifyRefreshTokenHash("wrong-token", storedHash), false);
});

test("sanitizeValue strips NoSQL operators, dotted keys, and control characters", () => {
  const payload = {
    email: "senior@example.com\u0000",
    password: { $ne: "" },
    "profile.role": "admin",
    nested: {
      $gt: 0,
      note: "Hello\u0007World",
    },
  };

  const cleaned = sanitizeValue(payload) as Record<string, unknown>;
  assert.equal(cleaned.email, "senior@example.com");
  assert.deepEqual(cleaned.password, {});
  assert.equal("profile.role" in cleaned, false);
  assert.deepEqual(cleaned.nested, { note: "HelloWorld" });
});

test("createRateLimiter blocks requests exceeding max within window", () => {
  const limiter = createRateLimiter({
    windowMs: 60_000,
    max: 2,
    keyPrefix: "unit-test",
  });

  const makeMock = () => {
    let statusCode = 200;
    let body: unknown = null;
    const headers: Record<string, string> = {};
    const req = {
      ip: "127.0.0.1",
      socket: { remoteAddress: "127.0.0.1" },
    } as unknown as Request;
    const res = {
      setHeader(name: string, val: string) {
        headers[name] = val;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    } as unknown as Response;
    return {
      req,
      res,
      getResult: () => ({ statusCode, body, headers }),
    };
  };

  let nextCount = 0;
  for (let i = 0; i < 2; i++) {
    const m = makeMock();
    limiter(m.req, m.res, () => {
      nextCount += 1;
    });
  }
  assert.equal(nextCount, 2);

  const blocked = makeMock();
  limiter(blocked.req, blocked.res, () => {
    nextCount += 1;
  });
  assert.equal(nextCount, 2);
  const result = blocked.getResult();
  assert.equal(result.statusCode, 429);
  assert.ok(result.headers["Retry-After"]);
});
