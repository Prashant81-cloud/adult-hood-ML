import assert from "node:assert/strict";
import http from "node:http";
import test, { after, before } from "node:test";
import mongoose from "mongoose";
import app from "../src/app.js";
import connectToDB from "../src/config/db.js";
import { AdminAuditLog } from "../src/models/AdminAuditLog.js";
import { User } from "../src/models/User.js";
import {
  IdentityDocumentModel,
  SeniorIdentityModel,
} from "../src/modules/identity/identity.model.js";
import { NotificationModel } from "../src/modules/notifications/notification.model.js";
import { VolunteerProfileModel } from "../src/modules/volunteers/volunteer.model.js";
import { initSocketServer } from "../src/realtime/socket.js";
import { hashPassword } from "../src/services/auth.service.js";

let server: http.Server;
let baseUrl = "";
const createdUserIds: string[] = [];
const createdEmails: string[] = [];

// Minimal valid 1x1 PNG binary
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8Z8AAAAASUVORK5CYII=";
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;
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
  params: { name: string; email: string; role: "senior" | "personnel" | "volunteer" }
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
      phone: "+91 9811122233",
      locality: "Sector 21",
    }),
  });
  assert.equal(createRes.status, 201, `Failed creating ${params.email}`);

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

  if (createdUserIds.length > 0) {
    const objIds = createdUserIds.map((id) => new mongoose.Types.ObjectId(id));
    await Promise.all([
      IdentityDocumentModel.deleteMany({ senior: { $in: objIds } }),
      SeniorIdentityModel.deleteMany({ senior: { $in: objIds } }),
      NotificationModel.deleteMany({ recipient: { $in: objIds } }),
      VolunteerProfileModel.deleteMany({ user: { $in: objIds } }),
      AdminAuditLog.deleteMany({
        $or: [{ actorId: { $in: objIds } }, { targetUserId: { $in: objIds } }],
      }),
      User.deleteMany({
        $or: [{ _id: { $in: objIds } }, { email: { $in: createdEmails } }],
      }),
    ]);
  }

  await mongoose.disconnect();
});

test("Phase 9 Digital Senior Identity lifecycle: creation, QR verification, revocation, document protection, and admin review", async () => {
  const stamp = Date.now();
  const adminEmail = `p9.admin.${stamp}@example.com`;
  createdEmails.push(adminEmail);

  const adminUser = await User.create({
    name: "Phase 9 Admin",
    email: adminEmail,
    passwordHash: await hashPassword("AdminPassword123"),
    role: "admin",
    status: "active",
    preferredLanguage: "en",
    mustChangePassword: false,
  });
  createdUserIds.push(adminUser._id.toString());

  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: adminEmail, password: "AdminPassword123" }),
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = extractCookieHeader(adminLogin);

  // Provision two seniors, one personnel, and one volunteer
  const seniorA = await provisionAndActivateUser(adminCookie, {
    name: "Kamla Devi",
    email: `p9.seniorA.${stamp}@example.com`,
    role: "senior",
  });
  const seniorB = await provisionAndActivateUser(adminCookie, {
    name: "Mohan Lal",
    email: `p9.seniorB.${stamp}@example.com`,
    role: "senior",
  });
  const personnel = await provisionAndActivateUser(adminCookie, {
    name: "Staff Member",
    email: `p9.pers.${stamp}@example.com`,
    role: "personnel",
  });
  const volunteer = await provisionAndActivateUser(adminCookie, {
    name: "Helper Volunteer",
    email: `p9.vol.${stamp}@example.com`,
    role: "volunteer",
  });

  // 1. Unique non-guessable identity numbers + QR code generation for seniors, none for personnel/volunteer
  const idARes = await fetch(`${baseUrl}/api/identity/me`, {
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(idARes.status, 200);
  const idAJson = (await idARes.json()) as { data: { identity: any } };
  const identityA = idAJson.data.identity;

  const idBRes = await fetch(`${baseUrl}/api/identity/me`, {
    headers: { Cookie: seniorB.cookie },
  });
  assert.equal(idBRes.status, 200);
  const identityB = ((await idBRes.json()) as { data: { identity: any } }).data
    .identity;

  assert.match(identityA.identityNumber, /^AHID-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  assert.notEqual(identityA.identityNumber, identityB.identityNumber);
  assert.notEqual(identityA.identityNumber, identityA.id);
  assert.equal(identityA.verificationStatus, "unverified");
  assert.equal(identityA.qrTokenActive, true);
  assert.ok(identityA.qrCodeDataUrl.startsWith("data:image/png;base64,"));
  assert.ok(identityA.qrVerificationPath.startsWith("/verify/"));

  // Non-seniors cannot fetch /api/identity/me
  const persMeRes = await fetch(`${baseUrl}/api/identity/me`, {
    headers: { Cookie: personnel.cookie },
  });
  assert.equal(persMeRes.status, 403);

  // 2. Senior updates permitted profile fields & photo
  const profileUpdateRes = await fetch(`${baseUrl}/api/identity/me/profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      fullName: "Kamla Devi",
      dateOfBirth: "1948-05-14",
      gender: "female",
      address: {
        line1: "Flat 402, Lotus Apartments",
        city: "New Delhi",
        state: "Delhi",
        postalCode: "110001",
      },
      contactInfo: {
        phone: "+91 9811122233",
        email: seniorA.user.email,
      },
      emergencyContact: {
        name: "Rohan Verma",
        relationship: "Son",
        phone: "+91 9899900011",
      },
    }),
  });
  assert.equal(profileUpdateRes.status, 200);

  const photoRes = await fetch(`${baseUrl}/api/identity/me/photo`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({ photoDataUrl: TINY_PNG_DATA_URL }),
  });
  assert.equal(photoRes.status, 200);

  // Reject spoofed document signature
  const badDocRes = await fetch(`${baseUrl}/api/identity/me/documents`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      documentType: "address_proof",
      title: "Fake PDF",
      fileName: "fake.pdf",
      mimeType: "application/pdf",
      contentBase64: Buffer.from("NOT_A_PDF_HEADER").toString("base64"),
    }),
  });
  assert.equal(badDocRes.status, 400);

  // Upload valid PDF supporting document
  const docRes = await fetch(`${baseUrl}/api/identity/me/documents`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      documentType: "address_proof",
      title: "Electricity Bill",
      fileName: "bill.pdf",
      mimeType: "application/pdf",
      contentBase64: SAMPLE_PDF_BASE64,
    }),
  });
  assert.equal(docRes.status, 201);
  const uploadedDocId = (
    (await docRes.json()) as { data: { identity: { documents: Array<{ id: string }> } } }
  ).data.identity.documents[0].id;

  // Submit identity for verification
  const submitRes = await fetch(`${baseUrl}/api/identity/me/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({ note: "Please review my address proof" }),
  });
  assert.equal(submitRes.status, 200);
  const submittedIdentity = (
    (await submitRes.json()) as { data: { identity: { verificationStatus: string } } }
  ).data.identity;
  assert.equal(submittedIdentity.verificationStatus, "pending");

  // 3. Unauthorized access & Document access restrictions
  const unauthDoc = await fetch(
    `${baseUrl}/api/identity/${identityA.id}/documents/${uploadedDocId}`
  );
  assert.equal(unauthDoc.status, 401);

  for (const forbiddenActor of [seniorB, personnel, volunteer]) {
    const docAttempt = await fetch(
      `${baseUrl}/api/identity/${identityA.id}/documents/${uploadedDocId}`,
      { headers: { Cookie: forbiddenActor.cookie } }
    );
    assert.equal(
      docAttempt.status,
      403,
      `${forbiddenActor.user.role} must be blocked from accessing another user's identity document`
    );

    const adminListAttempt = await fetch(`${baseUrl}/api/identity/admin/list`, {
      headers: { Cookie: forbiddenActor.cookie },
    });
    assert.equal(adminListAttempt.status, 403);
  }

  // Senior A cannot approve their own identity
  const selfVerifyAttempt = await fetch(
    `${baseUrl}/api/identity/admin/${identityA.id}/verify`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
      body: JSON.stringify({ status: "verified" }),
    }
  );
  assert.equal(selfVerifyAttempt.status, 403);

  // Owning senior CAN download their own document
  const ownerDocRes = await fetch(
    `${baseUrl}/api/identity/${identityA.id}/documents/${uploadedDocId}`,
    { headers: { Cookie: seniorA.cookie } }
  );
  assert.equal(ownerDocRes.status, 200);
  assert.equal(ownerDocRes.headers.get("content-type"), "application/pdf");

  // 4. Admin document inspection, reject with reason validation, and approve verification
  const adminDocRes = await fetch(
    `${baseUrl}/api/identity/${identityA.id}/documents/${uploadedDocId}`,
    { headers: { Cookie: adminCookie } }
  );
  assert.equal(adminDocRes.status, 200);

  const rejectWithoutReason = await fetch(
    `${baseUrl}/api/identity/admin/${identityA.id}/verify`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ status: "rejected" }),
    }
  );
  assert.equal(rejectWithoutReason.status, 400);

  const rejectWithReason = await fetch(
    `${baseUrl}/api/identity/admin/${identityA.id}/verify`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        status: "rejected",
        reason: "Document date is older than 6 months",
        documentReviews: [
          {
            documentId: uploadedDocId,
            reviewStatus: "rejected",
            reviewNote: "Upload recent statement",
          },
        ],
      }),
    }
  );
  assert.equal(rejectWithReason.status, 200);

  const approveRes = await fetch(
    `${baseUrl}/api/identity/admin/${identityA.id}/verify`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        status: "verified",
        note: "Address and identity details verified on platform",
        documentReviews: [{ documentId: uploadedDocId, reviewStatus: "accepted" }],
      }),
    }
  );
  assert.equal(approveRes.status, 200);
  const approvedIdentity = (
    (await approveRes.json()) as { data: { identity: any } }
  ).data.identity;
  assert.equal(approvedIdentity.verificationStatus, "verified");
  assert.ok(approvedIdentity.verifiedAt);

  // 5. Public QR Verification returns ONLY minimal non-sensitive fields and clearly disclaims government ID
  const rawQrToken = decodeURIComponent(
    identityA.qrVerificationPath.replace("/verify/", "")
  );
  const publicVerifyRes = await fetch(
    `${baseUrl}/api/identity/verify/${encodeURIComponent(rawQrToken)}`
  );
  assert.equal(publicVerifyRes.status, 200);
  const publicVerifyRaw = await publicVerifyRes.text();
  const publicVerifyJson = JSON.parse(publicVerifyRaw) as {
    data: {
      identityNumber: string;
      fullName: string;
      verificationStatus: string;
      isPlatformVerified: boolean;
      verificationDisclaimer: string;
    };
  };
  assert.equal(publicVerifyJson.data.identityNumber, identityA.identityNumber);
  assert.equal(publicVerifyJson.data.fullName, "Kamla Devi");
  assert.equal(publicVerifyJson.data.verificationStatus, "verified");
  assert.equal(publicVerifyJson.data.isPlatformVerified, true);
  assert.ok(
    publicVerifyJson.data.verificationDisclaimer
      .toLowerCase()
      .includes("not an official government")
  );
  // Ensure NO private fields leak in public verification response
  assert.ok(!publicVerifyRaw.includes("1948-05-14"));
  assert.ok(!publicVerifyRaw.includes("Lotus Apartments"));
  assert.ok(!publicVerifyRaw.includes("9811122233"));
  assert.ok(!publicVerifyRaw.includes("Rohan Verma"));
  assert.ok(!publicVerifyRaw.includes("9899900011"));
  assert.ok(!publicVerifyRaw.includes(TINY_PNG_BASE64));
  assert.ok(!publicVerifyRaw.includes(seniorA.user.email));
  assert.ok(!publicVerifyRaw.includes(identityA.id));

  // Non-existent random tokens return uniform 404 (anti-enumeration)
  const fakeVerifyRes = await fetch(
    `${baseUrl}/api/identity/verify/fake_non_existent_token_1234567890`
  );
  assert.equal(fakeVerifyRes.status, 404);
  const fakeVerifyJson = (await fakeVerifyRes.json()) as {
    code: string;
    message: string;
  };

  // 6. Token revocation invalidates QR verification immediately and matches fake-token 404
  const revokeRes = await fetch(`${baseUrl}/api/identity/me/qr/revoke`, {
    method: "POST",
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(revokeRes.status, 200);
  const revokedIdentity = (
    (await revokeRes.json()) as { data: { identity: { qrTokenActive: boolean; qrCodeDataUrl: string | null } } }
  ).data.identity;
  assert.equal(revokedIdentity.qrTokenActive, false);
  assert.equal(revokedIdentity.qrCodeDataUrl, null);

  const postRevokeVerify = await fetch(
    `${baseUrl}/api/identity/verify/${encodeURIComponent(rawQrToken)}`
  );
  assert.equal(postRevokeVerify.status, 404);
  const postRevokeJson = (await postRevokeVerify.json()) as {
    code: string;
    message: string;
  };
  assert.equal(postRevokeJson.code, fakeVerifyJson.code);
  assert.equal(postRevokeJson.message, fakeVerifyJson.message);

  // Rotate QR token -> new token verifies while old token remains revoked
  const rotateRes = await fetch(`${baseUrl}/api/identity/me/qr/rotate`, {
    method: "POST",
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(rotateRes.status, 200);
  const rotatedIdentity = (
    (await rotateRes.json()) as { data: { identity: { qrTokenActive: boolean; qrVerificationPath: string } } }
  ).data.identity;
  assert.equal(rotatedIdentity.qrTokenActive, true);
  const rotatedToken = decodeURIComponent(
    rotatedIdentity.qrVerificationPath.replace("/verify/", "")
  );
  assert.notEqual(rotatedToken, rawQrToken);

  const rotatedVerifyRes = await fetch(
    `${baseUrl}/api/identity/verify/${encodeURIComponent(rotatedToken)}`
  );
  assert.equal(rotatedVerifyRes.status, 200);

  // Core detail change resets verification status cleanly
  const coreEditRes = await fetch(`${baseUrl}/api/identity/me/profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({ fullName: "Kamla Sharma" }),
  });
  assert.equal(coreEditRes.status, 200);
  const postEditIdentity = (
    (await coreEditRes.json()) as { data: { identity: { verificationStatus: string } } }
  ).data.identity;
  assert.equal(postEditIdentity.verificationStatus, "unverified");

  // Audit logs record full trail
  const auditLogs = await AdminAuditLog.find({
    targetUserId: new mongoose.Types.ObjectId(seniorA.user.id),
  }).lean();
  const auditActions = new Set(auditLogs.map((a) => a.action));
  assert.ok(auditActions.has("identity_created"));
  assert.ok(auditActions.has("identity_document_submitted"));
  assert.ok(auditActions.has("identity_submitted_for_verification"));
  assert.ok(auditActions.has("identity_rejected"));
  assert.ok(auditActions.has("identity_verified"));
  assert.ok(auditActions.has("identity_document_accessed"));
  assert.ok(auditActions.has("identity_qr_revoked"));
  assert.ok(auditActions.has("identity_qr_rotated"));
});
