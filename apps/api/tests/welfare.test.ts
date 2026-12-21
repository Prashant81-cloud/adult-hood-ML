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
import {
  WelfareAssistanceRequestModel,
  WelfareDocumentModel,
  WelfareSchemeModel,
} from "../src/modules/welfare/welfare.model.js";
import { initSocketServer } from "../src/realtime/socket.js";
import { hashPassword } from "../src/services/auth.service.js";

let server: http.Server;
let baseUrl = "";
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
const createdSchemeIds: string[] = [];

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
  params: {
    name: string;
    email: string;
    role: "senior" | "personnel" | "volunteer";
    approveVolunteer?: boolean;
  }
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
      phone: "+91 9822233344",
      locality: "Jaipur",
      ...(params.role === "volunteer"
        ? { approveVolunteer: Boolean(params.approveVolunteer) }
        : {}),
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

  const userObjIds = createdUserIds.map((id) => new mongoose.Types.ObjectId(id));
  const schemeObjIds = createdSchemeIds.map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  await Promise.all([
    WelfareDocumentModel.deleteMany({ senior: { $in: userObjIds } }),
    WelfareAssistanceRequestModel.deleteMany({ senior: { $in: userObjIds } }),
    ...(schemeObjIds.length > 0
      ? [WelfareSchemeModel.deleteMany({ _id: { $in: schemeObjIds } })]
      : []),
    IdentityDocumentModel.deleteMany({ senior: { $in: userObjIds } }),
    SeniorIdentityModel.deleteMany({ senior: { $in: userObjIds } }),
    NotificationModel.deleteMany({ recipient: { $in: userObjIds } }),
    VolunteerProfileModel.deleteMany({ user: { $in: userObjIds } }),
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

  await mongoose.disconnect();
});

test("Phase 10 Government Pension & Welfare lifecycle: schemes, discovery, consent guidance, requests, documents, assignment, and RBAC", async () => {
  const stamp = Date.now();
  const adminEmail = `p10.admin.${stamp}@example.com`;
  createdEmails.push(adminEmail);

  const adminUser = await User.create({
    name: "Phase 10 Admin",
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

  const seniorA = await provisionAndActivateUser(adminCookie, {
    name: "Gopal Singh",
    email: `p10.seniorA.${stamp}@example.com`,
    role: "senior",
  });
  const seniorB = await provisionAndActivateUser(adminCookie, {
    name: "Sita Devi",
    email: `p10.seniorB.${stamp}@example.com`,
    role: "senior",
  });
  const personnel = await provisionAndActivateUser(adminCookie, {
    name: "Welfare Coordinator",
    email: `p10.pers.${stamp}@example.com`,
    role: "personnel",
  });
  const unapprovedVol = await provisionAndActivateUser(adminCookie, {
    name: "Unapproved Vol",
    email: `p10.vol.pending.${stamp}@example.com`,
    role: "volunteer",
    approveVolunteer: false,
  });
  const approvedVol = await provisionAndActivateUser(adminCookie, {
    name: "Approved Vol",
    email: `p10.vol.ok.${stamp}@example.com`,
    role: "volunteer",
    approveVolunteer: true,
  });

  // Update Senior A identity profile with age 68 and Rajasthan / Jaipur for consent-gated guidance
  const idProfileRes = await fetch(`${baseUrl}/api/identity/me/profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      dateOfBirth: "1957-03-10",
      address: {
        line1: "22 Civil Lines",
        city: "Jaipur",
        state: "Rajasthan",
        postalCode: "302006",
      },
    }),
  });
  assert.equal(idProfileRes.status, 200);

  // 1. Official scheme directory discovery & filtering (without vs with consent)
  const dirRes = await fetch(
    `${baseUrl}/api/welfare/schemes?category=old_age_pension&state=Rajasthan&district=Jaipur&search=Vridhjan`,
    { headers: { Cookie: seniorA.cookie } }
  );
  assert.equal(dirRes.status, 200);
  const dirJson = (await dirRes.json()) as {
    data: { schemes: Array<{ id: string; name: string; officialUrl: string; eligibilityGuidance?: { consentUsed: boolean; indicativeStatus: string } }> };
  };
  assert.ok(dirJson.data.schemes.length >= 1);
  const rajPension = dirJson.data.schemes.find((s) =>
    s.name.includes("Vridhjan")
  );
  assert.ok(rajPension);
  assert.ok(rajPension.officialUrl.includes("ssp.rajasthan.gov.in"));
  assert.equal(rajPension.eligibilityGuidance?.consentUsed, false);
  assert.equal(
    rajPension.eligibilityGuidance?.indicativeStatus,
    "consent_not_granted"
  );

  // With explicit consent
  const consentRes = await fetch(
    `${baseUrl}/api/welfare/schemes?category=old_age_pension&useProfileConsent=true`,
    { headers: { Cookie: seniorA.cookie } }
  );
  assert.equal(consentRes.status, 200);
  const consentJson = (await consentRes.json()) as {
    data: { schemes: Array<{ name: string; eligibilityGuidance?: { consentUsed: boolean; indicativeStatus: string } }> };
  };
  const rajConsented = consentJson.data.schemes.find((s) =>
    s.name.includes("Vridhjan")
  );
  assert.equal(rajConsented?.eligibilityGuidance?.consentUsed, true);
  assert.equal(rajConsented?.eligibilityGuidance?.indicativeStatus, "may_apply");

  // 2. Admin creates & edits custom scheme; non-admins rejected
  const forbidSchemeCreate = await fetch(`${baseUrl}/api/welfare/schemes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      name: "Unauthorized Scheme",
      category: "other_welfare",
      description: "Should not be allowed for non-admin user.",
      governmentDepartment: "None",
      eligibilityCriteria: ["None"],
      benefits: ["None"],
      requiredDocuments: ["Aadhaar"],
      applicationProcedure: ["None"],
      officialUrl: "https://example.gov.in",
      sourcePortalName: "Portal",
      geographicAvailability: { level: "central", state: "All India", districts: [] },
      lastVerifiedDate: "2026-12-19",
      isActive: true,
    }),
  });
  assert.equal(forbidSchemeCreate.status, 403);

  const createSchemeRes = await fetch(`${baseUrl}/api/welfare/schemes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      name: `Rajasthan Test Senior Relief ${stamp}`,
      category: "financial_assistance",
      description: "Test scheme configured by administrator with source portal reference.",
      governmentDepartment: "Social Justice & Empowerment Department, Rajasthan",
      eligibilityCriteria: ["Resident senior of Rajasthan aged 60+"],
      minimumAge: 60,
      benefits: ["Guidance for official assistance portal"],
      requiredDocuments: ["Jan Aadhaar Card", "Age Proof"],
      applicationProcedure: ["Apply via official portal with e-Mitra"],
      officialUrl: "https://sje.rajasthan.gov.in/",
      sourcePortalName: "SJED Rajasthan",
      geographicAvailability: {
        level: "state",
        state: "Rajasthan",
        districts: ["Jaipur"],
      },
      lastVerifiedDate: "2026-12-19",
      isActive: true,
    }),
  });
  assert.equal(createSchemeRes.status, 201);
  const customSchemeId = (
    (await createSchemeRes.json()) as { data: { scheme: { id: string } } }
  ).data.scheme.id;
  createdSchemeIds.push(customSchemeId);

  // Deactivate & ensure hidden from seniors
  const deactivateSchemeRes = await fetch(
    `${baseUrl}/api/welfare/schemes/${customSchemeId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ isActive: false }),
    }
  );
  assert.equal(deactivateSchemeRes.status, 200);

  const hiddenCheck = await fetch(
    `${baseUrl}/api/welfare/schemes/${customSchemeId}`,
    { headers: { Cookie: seniorA.cookie } }
  );
  assert.equal(hiddenCheck.status, 404);

  // Reactivate custom scheme
  const reactivateSchemeRes = await fetch(
    `${baseUrl}/api/welfare/schemes/${customSchemeId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ isActive: true }),
    }
  );
  assert.equal(reactivateSchemeRes.status, 200);

  // 3. Senior creates application assistance request & uploads protected document
  const reqRes = await fetch(`${baseUrl}/api/welfare/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      schemeId: rajPension.id,
      applicantNotes: "Need help preparing RajSSP pension form",
      consentProfileGuidance: true,
    }),
  });
  assert.equal(reqRes.status, 201);
  const createdReq = (
    (await reqRes.json()) as { data: { request: { id: string; requestCode: string; status: string; seniorIdentityNumber: string } } }
  ).data.request;
  assert.ok(createdReq.requestCode.startsWith("WLF-"));
  assert.ok(createdReq.seniorIdentityNumber?.startsWith("AHID-"));
  assert.equal(createdReq.status, "requested");

  const uploadRes = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/documents`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
      body: JSON.stringify({
        documentType: "pension_document",
        title: "Bank Passbook Front Page",
        fileName: "passbook.pdf",
        mimeType: "application/pdf",
        contentBase64: SAMPLE_PDF_BASE64,
      }),
    }
  );
  assert.equal(uploadRes.status, 201);
  const uploadedDocId = (
    (await uploadRes.json()) as { data: { request: { documents: Array<{ id: string }> } } }
  ).data.request.documents[0].id;

  // 4. Document & Request Access Restrictions
  const unauthDoc = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/documents/${uploadedDocId}`
  );
  assert.equal(unauthDoc.status, 401);

  for (const unauthorizedActor of [seniorB, personnel, unapprovedVol, approvedVol]) {
    const docAttempt = await fetch(
      `${baseUrl}/api/welfare/requests/${createdReq.id}/documents/${uploadedDocId}`,
      { headers: { Cookie: unauthorizedActor.cookie } }
    );
    assert.equal(
      docAttempt.status,
      403,
      `Unassigned ${unauthorizedActor.user.role} must be denied access to document`
    );

    const reqDetailAttempt = await fetch(
      `${baseUrl}/api/welfare/requests/${createdReq.id}`,
      { headers: { Cookie: unauthorizedActor.cookie } }
    );
    assert.equal(reqDetailAttempt.status, 403);
  }

  // 5. Assignment validation (reject unapproved volunteer; allow approved volunteer or personnel)
  const badAssign = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/assign`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ helperId: unapprovedVol.user.id }),
    }
  );
  assert.equal(badAssign.status, 400);

  const assignRes = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/assign`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ helperId: approvedVol.user.id }),
    }
  );
  assert.equal(assignRes.status, 200);

  // Assigned helper CAN now read request & download protected document
  const helperDocRes = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/documents/${uploadedDocId}`,
    { headers: { Cookie: approvedVol.cookie } }
  );
  assert.equal(helperDocRes.status, 200);
  assert.equal(helperDocRes.headers.get("content-type"), "application/pdf");

  // Assigned helper updates status to documents_pending and adds internal note
  const helperStatusRes = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: approvedVol.cookie },
      body: JSON.stringify({
        status: "documents_pending",
        note: "Please upload income declaration",
        internalNote: "Secret coordination note: verify Jan Aadhaar linkage",
      }),
    }
  );
  assert.equal(helperStatusRes.status, 200);

  // Verify internalNotes are NOT exposed to the senior citizen!
  const seniorViewRes = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}`,
    { headers: { Cookie: seniorA.cookie } }
  );
  assert.equal(seniorViewRes.status, 200);
  const seniorViewText = await seniorViewRes.text();
  assert.ok(!seniorViewText.includes("Secret coordination note"));

  // Senior cannot set status to completed, only submitted_by_user
  const seniorForbidComplete = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
      body: JSON.stringify({ status: "completed" }),
    }
  );
  assert.equal(seniorForbidComplete.status, 403);

  const seniorSubmittedRes = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
      body: JSON.stringify({
        status: "submitted_by_user",
        note: "Submitted at e-Mitra / RajSSP",
      }),
    }
  );
  assert.equal(seniorSubmittedRes.status, 200);

  // Admin marks completed and verifies statistics
  const adminCompleteRes = await fetch(
    `${baseUrl}/api/welfare/requests/${createdReq.id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ status: "completed", note: "Assistance finalized" }),
    }
  );
  assert.equal(adminCompleteRes.status, 200);

  const adminListRes = await fetch(`${baseUrl}/api/welfare/requests`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(adminListRes.status, 200);
  const adminListJson = (await adminListRes.json()) as {
    data: {
      statistics?: { totalRequests: number; completedCount: number; activeSchemes: number };
    };
  };
  assert.ok((adminListJson.data.statistics?.totalRequests ?? 0) >= 1);
  assert.ok((adminListJson.data.statistics?.completedCount ?? 0) >= 1);
  assert.ok((adminListJson.data.statistics?.activeSchemes ?? 0) >= 6);
});
