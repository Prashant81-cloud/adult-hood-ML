import assert from "node:assert/strict";
import http from "node:http";
import test, { after, before } from "node:test";
import mongoose from "mongoose";
import { io as ioClient } from "socket.io-client";
import app from "../src/app.js";
import connectToDB from "../src/config/db.js";
import { AdminAuditLog } from "../src/models/AdminAuditLog.js";
import { User } from "../src/models/User.js";
import { Emergency } from "../src/modules/emergency/emergency.model.js";
import {
  HealthcareRequestModel,
  PrescriptionDocumentModel,
} from "../src/modules/healthcare/healthcare.model.js";
import {
  IdentityDocumentModel,
  SeniorIdentityModel,
} from "../src/modules/identity/identity.model.js";
import { NotificationModel } from "../src/modules/notifications/notification.model.js";
import {
  DataSubjectRequestModel,
  UserConsentRecordModel,
} from "../src/modules/privacy/privacy.model.js";
import { SafetyReportModel } from "../src/modules/reports/report.model.js";
import { initSocketServer } from "../src/realtime/socket.js";
import { hashPassword } from "../src/services/auth.service.js";

let server: http.Server;
let baseUrl = "";
const createdUserIds: string[] = [];
const createdEmails: string[] = [];

const SAMPLE_PDF_BASE64 = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
  "utf8"
).toString("base64");

function extractCookieHeader(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw
    .map((line) => line.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

async function provisionAndActivateUser(
  adminCookie: string,
  params: { name: string; email: string; role: "senior" | "personnel" }
) {
  createdEmails.push(params.email);
  const tempPassword = "TempPassword123";
  const finalPassword = "FinalPassword123";

  const createRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      name: params.name,
      email: params.email,
      role: params.role,
      initialPassword: tempPassword,
      preferredLanguage: "en",
      phone: "+91 9844455566",
      locality: "Jaipur",
    }),
  });
  assert.equal(createRes.status, 201);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: params.email, password: tempPassword }),
  });
  assert.equal(loginRes.status, 200);
  const initCookie = extractCookieHeader(loginRes);

  const changeRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: initCookie },
    body: JSON.stringify({
      currentPassword: tempPassword,
      newPassword: finalPassword,
      confirmPassword: finalPassword,
    }),
  });
  assert.equal(changeRes.status, 200);
  const json = (await changeRes.json()) as {
    data: { user: { id: string; email: string; role: string } };
  };
  createdUserIds.push(json.data.user.id);
  return {
    user: json.data.user,
    cookie: extractCookieHeader(changeRes) || initCookie,
  };
}

before(async () => {
  await connectToDB();
  server = http.createServer(app);
  initSocketServer(server);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });

  const userObjIds = createdUserIds.map((id) => new mongoose.Types.ObjectId(id));
  if (userObjIds.length > 0) {
    await Promise.all([
      DataSubjectRequestModel.deleteMany({ user: { $in: userObjIds } }),
      UserConsentRecordModel.deleteMany({ user: { $in: userObjIds } }),
      SafetyReportModel.deleteMany({ senior: { $in: userObjIds } }),
      Emergency.deleteMany({ senior: { $in: userObjIds } }),
      PrescriptionDocumentModel.deleteMany({ senior: { $in: userObjIds } }),
      HealthcareRequestModel.deleteMany({ senior: { $in: userObjIds } }),
      IdentityDocumentModel.deleteMany({ senior: { $in: userObjIds } }),
      SeniorIdentityModel.deleteMany({ senior: { $in: userObjIds } }),
      NotificationModel.deleteMany({ recipient: { $in: userObjIds } }),
      AdminAuditLog.deleteMany({
        $or: [
          { actorId: { $in: userObjIds } },
          { targetUserId: { $in: userObjIds } },
        ],
      }),
      User.deleteMany({
        $or: [{ _id: { $in: userObjIds } }, { email: { $in: createdEmails } }],
      }),
    ]);
  }
  await mongoose.disconnect();
});

test("Phase 12 Security & Privacy: consent enforcement, encryption at rest, NoSQL/CORS/cookie hardening, DSAR, retention & legal holds", async () => {
  const stamp = Date.now();
  const adminEmail = `p12.admin.${stamp}@example.com`;
  createdEmails.push(adminEmail);

  const adminUser = await User.create({
    name: "Phase 12 Admin",
    email: adminEmail,
    passwordHash: await hashPassword("AdminPassword123"),
    role: "admin",
    status: "active",
    preferredLanguage: "en",
    mustChangePassword: false,
  });
  createdUserIds.push(adminUser._id.toString());

  // Failed login attempt audit log check
  const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: adminEmail, password: "WrongPassword999" }),
  });
  assert.equal(badLoginRes.status, 401);

  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: adminEmail, password: "AdminPassword123" }),
  });
  assert.equal(adminLogin.status, 200);

  // Cookie security & HTTP security header checks
  const setCookies = adminLogin.headers.getSetCookie?.() ?? [];
  assert.ok(setCookies.length >= 2);
  for (const cookieStr of setCookies) {
    assert.ok(cookieStr.includes("HttpOnly"));
    assert.ok(cookieStr.includes("SameSite=Lax"));
  }
  assert.equal(adminLogin.headers.get("x-content-type-options"), "nosniff");
  assert.equal(adminLogin.headers.get("x-frame-options"), "DENY");
  assert.equal(
    adminLogin.headers.get("cross-origin-resource-policy"),
    "same-site"
  );
  assert.ok(adminLogin.headers.get("content-security-policy")?.includes("default-src 'none'"));

  const adminCookie = extractCookieHeader(adminLogin);

  // Verify login_failed & login_success audit entries (no plaintext passwords!)
  const authAudit = await AdminAuditLog.find({
    targetUserId: adminUser._id,
    action: { $in: ["login_failed", "login_success"] },
  }).lean();
  assert.ok(authAudit.some((a) => a.action === "login_failed"));
  assert.ok(authAudit.some((a) => a.action === "login_success"));
  assert.ok(!JSON.stringify(authAudit).includes("WrongPassword999"));
  assert.ok(!JSON.stringify(authAudit).includes("AdminPassword123"));

  // Disallowed CORS origin check
  const corsBlockedRes = await fetch(`${baseUrl}/health`, {
    headers: { Origin: "https://evil-attacker.example.com" },
  });
  assert.equal(corsBlockedRes.status, 403);

  // Unauthenticated Socket.IO rejection
  await assert.rejects(
    () =>
      new Promise<void>((resolve, reject) => {
        const s = ioClient(baseUrl, {
          transports: ["websocket", "polling"],
          reconnection: false,
        });
        s.on("connect", () => {
          s.disconnect();
          resolve();
        });
        s.on("connect_error", (err) => {
          s.disconnect();
          reject(err);
        });
      })
  );

  const seniorA = await provisionAndActivateUser(adminCookie, {
    name: "Radha Devi",
    email: `p12.seniorA.${stamp}@example.com`,
    role: "senior",
  });
  const seniorB = await provisionAndActivateUser(adminCookie, {
    name: "Bhim Sen",
    email: `p12.seniorB.${stamp}@example.com`,
    role: "senior",
  });

  // NoSQL query injection attempt blocked cleanly
  const nosqlQueryAttempt = await fetch(
    `${baseUrl}/api/grievances?status[$ne]=closed`,
    { headers: { Cookie: seniorA.cookie } }
  );
  assert.equal(nosqlQueryAttempt.status, 400);

  // 1. Consent granularity, legal representative validation & withdrawal enforcement
  const badRepConsent = await fetch(`${baseUrl}/api/privacy/consents`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      capacity: "legal_representative",
      decisions: [{ category: "terms_and_conditions", granted: true }],
    }),
  });
  assert.equal(badRepConsent.status, 400);

  // Grant only Terms & Privacy Policy -> optional AI / healthcare / document_storage remain false
  const coreOnlyConsent = await fetch(`${baseUrl}/api/privacy/consents`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      version: "2026-12-v1",
      capacity: "self",
      decisions: [
        { category: "terms_and_conditions", granted: true },
        { category: "privacy_policy", granted: true },
      ],
    }),
  });
  assert.equal(coreOnlyConsent.status, 200);
  const coreOnlyState = (
    (await coreOnlyConsent.json()) as {
      data: { consents: { preferences: Array<{ category: string; granted: boolean }> } };
    }
  ).data.consents;
  const aiPref = coreOnlyState.preferences.find(
    (p) => p.category === "ai_assistant_processing"
  );
  assert.equal(aiPref?.granted, false);

  // Optional endpoints must enforce CONSENT_REQUIRED (403)
  const blockedAi = await fetch(`${baseUrl}/api/assistant/turn`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({ message: "I have a water supply issue" }),
  });
  assert.equal(blockedAi.status, 403);
  const blockedAiJson = (await blockedAi.json()) as { code?: string };
  assert.equal(blockedAiJson.code, "CONSENT_REQUIRED");

  const blockedHc = await fetch(`${baseUrl}/api/healthcare/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      requestKind: "appointment_assistance",
      title: "Eye checkup",
      description: "Need OPD appointment",
      deliveryOrVisitAddress: "Jaipur",
      contactPhone: "+91 9844455566",
    }),
  });
  assert.equal(blockedHc.status, 403);

  // Grant AI, document_storage, emergency_contact_sharing, healthcare -> verify works -> then withdraw AI!
  const grantOptionalRes = await fetch(`${baseUrl}/api/privacy/consents`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      version: "2026-12-v1",
      capacity: "legal_representative",
      representativeName: "Vikram Sharma",
      representativeRelationship: "Son & Guardian",
      representativeAuthorityBasis: "Registered Power of Attorney",
      decisions: [
        { category: "ai_assistant_processing", granted: true },
        { category: "document_storage", granted: true },
        { category: "emergency_contact_sharing", granted: true },
        { category: "healthcare_info_processing", granted: true },
        { category: "location_access", granted: true },
      ],
    }),
  });
  assert.equal(grantOptionalRes.status, 200);

  const allowedAi = await fetch(`${baseUrl}/api/assistant/turn`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({ message: "I have a water supply issue" }),
  });
  assert.equal(allowedAi.status, 200);

  // Withdraw AI consent -> immediately blocked again
  const withdrawAiRes = await fetch(`${baseUrl}/api/privacy/consents`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      decisions: [{ category: "ai_assistant_processing", granted: false }],
    }),
  });
  assert.equal(withdrawAiRes.status, 200);

  const postWithdrawAi = await fetch(`${baseUrl}/api/assistant/turn`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({ message: "Help with grievance" }),
  });
  assert.equal(postWithdrawAi.status, 403);

  // 2. Field-level Encryption at Rest verification across Identity, Documents, Reports, and Emergency Location
  const idProfileRes = await fetch(`${baseUrl}/api/identity/me/profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      dateOfBirth: "1945-08-15",
      address: {
        line1: "77 Shanti Path",
        city: "Jaipur",
        state: "Rajasthan",
        postalCode: "302004",
      },
      emergencyContact: {
        name: "Vikram Sharma",
        relationship: "Son",
        phone: "+91 9811100022",
      },
    }),
  });
  assert.equal(idProfileRes.status, 200);

  const idDocRes = await fetch(`${baseUrl}/api/identity/me/documents`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      documentType: "address_proof",
      title: "Water Bill",
      fileName: "water.pdf",
      mimeType: "application/pdf",
      contentBase64: SAMPLE_PDF_BASE64,
    }),
  });
  assert.equal(idDocRes.status, 201);
  const idDocId = (
    (await idDocRes.json()) as { data: { identity: { documents: Array<{ id: string }> } } }
  ).data.identity.documents[0].id;

  const rawIdentityInDb = await SeniorIdentityModel.findOne({
    senior: seniorA.user.id,
  }).lean();
  assert.ok(rawIdentityInDb?.sensitiveProfileEncrypted?.startsWith("enc:v1:"));
  assert.equal(rawIdentityInDb?.dateOfBirth, null);
  assert.equal(rawIdentityInDb?.address, null);
  assert.equal(rawIdentityInDb?.emergencyContact, null);

  const rawIdDocInDb = await IdentityDocumentModel.findById(idDocId)
    .select("+contentBase64")
    .lean();
  assert.ok(rawIdDocInDb?.contentBase64.startsWith("enc:v1:"));

  const reportRes = await fetch(`${baseUrl}/api/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      category: "financial_fraud",
      subject: "Unauthorized pension deduction claim",
      description: "Someone requested OTP and attempted unauthorized transfer",
      incidentLocation: "77 Shanti Path, Jaipur",
      suspectedParty: "Unknown caller",
      confidential: true,
    }),
  });
  assert.equal(reportRes.status, 201);
  const reportId = (
    (await reportRes.json()) as { data: { report: { id: string } } }
  ).data.report.id;

  const rawReportInDb = await SafetyReportModel.findById(reportId).lean();
  assert.ok(rawReportInDb?.description.startsWith("enc:v1:"));
  assert.ok(rawReportInDb?.incidentLocation.startsWith("enc:v1:"));
  assert.ok(rawReportInDb?.suspectedParty.startsWith("enc:v1:"));

  const decryptedReportRes = await fetch(`${baseUrl}/api/reports/${reportId}`, {
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(decryptedReportRes.status, 200);
  const decryptedReport = (
    (await decryptedReportRes.json()) as {
      data: { report: { description: string; incidentLocation: string } };
    }
  ).data.report;
  assert.equal(
    decryptedReport.description,
    "Someone requested OTP and attempted unauthorized transfer"
  );
  assert.equal(decryptedReport.incidentLocation, "77 Shanti Path, Jaipur");

  // IDOR check: seniorB cannot read seniorA's report
  const idorReport = await fetch(`${baseUrl}/api/reports/${reportId}`, {
    headers: { Cookie: seniorB.cookie },
  });
  assert.equal(idorReport.status, 403);

  const sosRes = await fetch(`${baseUrl}/api/emergencies`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      emergencyType: "medical_assistance",
      description: "Need urgent assistance",
      confirmed: true,
      location: {
        latitude: 26.9124,
        longitude: 75.7873,
        accuracyMeters: 12,
        addressLabel: "77 Shanti Path Secret Address",
        locationSource: "gps",
        permissionState: "granted",
      },
    }),
  });
  assert.equal(sosRes.status, 201);
  const sosId = (
    (await sosRes.json()) as { data: { emergency: { id: string } } }
  ).data.emergency.id;

  const rawSosInDb = await Emergency.findById(sosId).lean();
  assert.ok(rawSosInDb?.locationEncrypted?.startsWith("enc:v1:"));
  assert.equal(rawSosInDb?.location.latitude, null);
  assert.equal(rawSosInDb?.location.addressLabel, "");

  // 3. DSAR Export, Document Deletion, Legal Hold on Deletion & Retention Cleanup
  const exportRes = await fetch(`${baseUrl}/api/privacy/export`, {
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(exportRes.status, 200);
  const exportRaw = await exportRes.text();
  assert.ok(exportRaw.includes("77 Shanti Path"));
  assert.ok(!exportRaw.includes("passwordHash"));
  assert.ok(!exportRaw.includes("refreshTokenHash"));

  // Delete own non-locked identity document
  const delDocRes = await fetch(
    `${baseUrl}/api/privacy/documents/identity/${idDocId}`,
    {
      method: "DELETE",
      headers: { Cookie: seniorA.cookie },
    }
  );
  assert.equal(delDocRes.status, 200);

  // Senior A has an open SOS + open safety report -> deletion paused under legal/safety hold!
  const holdDeleteRes = await fetch(`${baseUrl}/api/privacy/delete-account`, {
    method: "POST",
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(holdDeleteRes.status, 200);
  const holdJson = (await holdDeleteRes.json()) as {
    data: { outcome: string; holdReasons: string[] };
  };
  assert.equal(holdJson.data.outcome, "retained_under_legal_hold");
  assert.ok(holdJson.data.holdReasons.length >= 2);

  // Senior B has no open holds -> deletion deactivates account while preserving audit history
  const cleanDeleteRes = await fetch(`${baseUrl}/api/privacy/delete-account`, {
    method: "POST",
    headers: { Cookie: seniorB.cookie },
  });
  assert.equal(cleanDeleteRes.status, 200);
  const cleanDeleteJson = (await cleanDeleteRes.json()) as {
    data: { outcome: string };
  };
  assert.equal(
    cleanDeleteJson.data.outcome,
    "account_deactivated_and_anonymized"
  );

  const seniorBInDb = await User.findById(seniorB.user.id).lean();
  assert.equal(seniorBInDb?.status, "inactive");

  // Non-admin blocked from retention administration; admin retention preserves audit & safety logs
  const forbidRetention = await fetch(`${baseUrl}/api/privacy/admin/overview`, {
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(forbidRetention.status, 403);

  const runCleanupRes = await fetch(
    `${baseUrl}/api/privacy/admin/retention/run`,
    { method: "POST", headers: { Cookie: adminCookie } }
  );
  assert.equal(runCleanupRes.status, 200);
  const cleanupData = (
    (await runCleanupRes.json()) as {
      data: { auditLogsPreserved: number; safetyReportsPreserved: number };
    }
  ).data;
  assert.ok(cleanupData.auditLogsPreserved >= 1);
  assert.ok(cleanupData.safetyReportsPreserved >= 1);
});
