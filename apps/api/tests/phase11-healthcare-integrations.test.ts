import assert from "node:assert/strict";
import http from "node:http";
import test, { after, before } from "node:test";
import mongoose from "mongoose";
import app from "../src/app.js";
import connectToDB from "../src/config/db.js";
import { AdminAuditLog } from "../src/models/AdminAuditLog.js";
import { User } from "../src/models/User.js";
import {
  HealthcareProviderModel,
  HealthcareRequestModel,
  PrescriptionDocumentModel,
} from "../src/modules/healthcare/healthcare.model.js";
import {
  IdentityDocumentModel,
  SeniorIdentityModel,
} from "../src/modules/identity/identity.model.js";
import {
  IntegrationConfigModel,
  IntegrationLogModel,
} from "../src/modules/integrations/integration.model.js";
import { NotificationModel } from "../src/modules/notifications/notification.model.js";
import { ServiceRequestModel } from "../src/modules/services/service.model.js";
import { VolunteerProfileModel } from "../src/modules/volunteers/volunteer.model.js";
import { initSocketServer } from "../src/realtime/socket.js";
import { hashPassword } from "../src/services/auth.service.js";

let server: http.Server;
let baseUrl = "";
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
const createdProviderIds: string[] = [];
const createdIntegrationIds: string[] = [];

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
      phone: "+91 9833344455",
      locality: "Jaipur",
      ...(params.role === "volunteer"
        ? {
            volunteerSkills: [
              "grocery_assistance",
              "transportation_assistance",
              "hospital_visits",
            ],
            approveVolunteer: Boolean(params.approveVolunteer),
          }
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
  const provObjIds = createdProviderIds.map(
    (id) => new mongoose.Types.ObjectId(id)
  );
  const intObjIds = createdIntegrationIds.map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  await Promise.all([
    PrescriptionDocumentModel.deleteMany({ senior: { $in: userObjIds } }),
    HealthcareRequestModel.deleteMany({ senior: { $in: userObjIds } }),
    ...(provObjIds.length > 0
      ? [HealthcareProviderModel.deleteMany({ _id: { $in: provObjIds } })]
      : []),
    ...(intObjIds.length > 0
      ? [
          IntegrationLogModel.deleteMany({ integration: { $in: intObjIds } }),
          IntegrationConfigModel.deleteMany({ _id: { $in: intObjIds } }),
        ]
      : []),
    IntegrationLogModel.deleteMany({ triggeredBy: { $in: userObjIds } }),
    ServiceRequestModel.deleteMany({ senior: { $in: userObjIds } }),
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

test("Phase 11 Healthcare, Medicine Restrictions, Home Assistance & Extensible Integrations", async () => {
  const stamp = Date.now();
  const adminEmail = `p11.admin.${stamp}@example.com`;
  createdEmails.push(adminEmail);

  const adminUser = await User.create({
    name: "Phase 11 Admin",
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
    name: "Meera Bai",
    email: `p11.seniorA.${stamp}@example.com`,
    role: "senior",
  });
  const seniorB = await provisionAndActivateUser(adminCookie, {
    name: "Kishan Lal",
    email: `p11.seniorB.${stamp}@example.com`,
    role: "senior",
  });
  const personnel = await provisionAndActivateUser(adminCookie, {
    name: "Care Coordinator",
    email: `p11.pers.${stamp}@example.com`,
    role: "personnel",
  });
  const approvedVol = await provisionAndActivateUser(adminCookie, {
    name: "Home Helper Vol",
    email: `p11.vol.${stamp}@example.com`,
    role: "volunteer",
    approveVolunteer: true,
  });

  // 1. Provider Management: starts pending/unverified, never auto-verified
  const forbidProv = await fetch(`${baseUrl}/api/healthcare/providers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      name: "Unauthorized Clinic",
      providerType: "clinic",
      specialty: "General",
      servicesOffered: ["Consult"],
      address: { line1: "1 Main", city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
      phone: "9999999999",
    }),
  });
  assert.equal(forbidProv.status, 403);

  const provRes = await fetch(`${baseUrl}/api/healthcare/providers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      name: `Jaipur Geriatric Clinic ${stamp}`,
      providerType: "clinic",
      specialty: "Geriatric Medicine",
      servicesOffered: ["OPD Consultation", "Home Nursing"],
      address: {
        line1: "45 MI Road",
        city: "Jaipur",
        state: "Rajasthan",
        postalCode: "302001",
      },
      phone: "+91 1412223344",
      coordinates: { lat: 26.9124, lng: 75.7873 },
    }),
  });
  assert.equal(provRes.status, 201);
  const provider = (
    (await provRes.json()) as { data: { provider: { id: string; approvalStatus: string; verificationStatus: string } } }
  ).data.provider;
  createdProviderIds.push(provider.id);
  assert.equal(provider.approvalStatus, "pending");
  assert.equal(provider.verificationStatus, "unverified");

  // Pending provider not visible in senior directory
  const beforeApproveList = await fetch(
    `${baseUrl}/api/healthcare/providers?city=Jaipur`,
    { headers: { Cookie: seniorA.cookie } }
  );
  const beforeApproveIds = (
    (await beforeApproveList.json()) as { data: { providers: Array<{ id: string }> } }
  ).data.providers.map((p) => p.id);
  assert.ok(!beforeApproveIds.includes(provider.id));

  // Admin approves & explicitly verifies provider
  const approveProvRes = await fetch(
    `${baseUrl}/api/healthcare/providers/${provider.id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        approvalStatus: "approved",
        verificationStatus: "verified",
        verificationNote: "Clinic license verified",
      }),
    }
  );
  assert.equal(approveProvRes.status, 200);

  const nearbyList = await fetch(
    `${baseUrl}/api/healthcare/providers?city=Jaipur&lat=26.91&lng=75.78`,
    { headers: { Cookie: seniorA.cookie } }
  );
  assert.equal(nearbyList.status, 200);
  const nearbyProviders = (
    (await nearbyList.json()) as { data: { providers: Array<{ id: string; distanceKm: number | null; verificationStatus: string }> } }
  ).data.providers;
  const foundProv = nearbyProviders.find((p) => p.id === provider.id);
  assert.ok(foundProv);
  assert.equal(foundProv.verificationStatus, "verified");
  assert.equal(typeof foundProv.distanceKm, "number");

  // 2. Appointment / Home Healthcare Assistance Request & Assignment
  const hcReqRes = await fetch(`${baseUrl}/api/healthcare/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      requestKind: "appointment_assistance",
      title: "Geriatric checkup appointment",
      description: "Need help booking morning appointment",
      preferredDateTime: "Friday 10 AM",
      deliveryOrVisitAddress: "12 Bapu Nagar, Jaipur",
      contactPhone: "+91 9833344455",
      preferredProviderId: provider.id,
    }),
  });
  assert.equal(hcReqRes.status, 201);
  const hcReq = (
    (await hcReqRes.json()) as { data: { request: { id: string; requestCode: string } } }
  ).data.request;
  assert.ok(hcReq.requestCode.startsWith("HCR-"));

  // Cannot assign volunteer as clinical/pharmacy coordinator
  const badCoordAssign = await fetch(
    `${baseUrl}/api/healthcare/requests/${hcReq.id}/assign`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        providerId: provider.id,
        coordinatorId: approvedVol.user.id,
      }),
    }
  );
  assert.equal(badCoordAssign.status, 400);

  const assignHcRes = await fetch(
    `${baseUrl}/api/healthcare/requests/${hcReq.id}/assign`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        providerId: provider.id,
        coordinatorId: personnel.user.id,
      }),
    }
  );
  assert.equal(assignHcRes.status, 200);

  const schedRes = await fetch(
    `${baseUrl}/api/healthcare/requests/${hcReq.id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: personnel.cookie },
      body: JSON.stringify({ status: "scheduled", note: "Slot confirmed at 10:15 AM" }),
    }
  );
  assert.equal(schedRes.status, 200);

  // 3. Medicine Delivery Assistance & Prescription Access Restrictions
  const medReqRes = await fetch(`${baseUrl}/api/healthcare/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      requestKind: "medicine_delivery",
      title: "Blood pressure medicine delivery",
      description: "Need authorized pharmacy fulfillment",
      deliveryOrVisitAddress: "12 Bapu Nagar, Jaipur",
      contactPhone: "+91 9833344455",
      medicineDetails: {
        medicineNames: ["Amlodipine 5mg"],
        dosageNotes: "1 tab daily",
        requiresPrescription: true,
      },
    }),
  });
  assert.equal(medReqRes.status, 201);
  const medReq = (
    (await medReqRes.json()) as {
      data: {
        request: {
          id: string;
          requestCode: string;
          medicineDetails: { prescriptionState: string };
          disclaimer: string;
        };
      };
    }
  ).data.request;
  assert.ok(medReq.requestCode.startsWith("MED-"));
  assert.equal(medReq.medicineDetails.prescriptionState, "pending_manual_review");
  assert.ok(medReq.disclaimer.toLowerCase().includes("pharmacist"));

  const rxUploadRes = await fetch(
    `${baseUrl}/api/healthcare/requests/${medReq.id}/prescriptions`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
      body: JSON.stringify({
        title: "Clinic Prescription",
        fileName: "rx.pdf",
        mimeType: "application/pdf",
        contentBase64: SAMPLE_PDF_BASE64,
      }),
    }
  );
  assert.equal(rxUploadRes.status, 201);
  const rxId = (
    (await rxUploadRes.json()) as { data: { request: { prescriptions: Array<{ id: string }> } } }
  ).data.request.prescriptions[0].id;

  // Unauthenticated, seniorB, personnel, and volunteer blocked from prescription access
  const unauthRx = await fetch(
    `${baseUrl}/api/healthcare/requests/${medReq.id}/prescriptions/${rxId}`
  );
  assert.equal(unauthRx.status, 401);

  for (const blockedActor of [seniorB, personnel, approvedVol]) {
    const attempt = await fetch(
      `${baseUrl}/api/healthcare/requests/${medReq.id}/prescriptions/${rxId}`,
      { headers: { Cookie: blockedActor.cookie } }
    );
    assert.equal(
      attempt.status,
      403,
      `${blockedActor.user.role} must NOT access another senior's prescription`
    );
  }

  // Volunteers also blocked from clinical /healthcare/requests queue
  const volHcAttempt = await fetch(`${baseUrl}/api/healthcare/requests`, {
    headers: { Cookie: approvedVol.cookie },
  });
  assert.equal(volHcAttempt.status, 403);

  // Owning senior and admin CAN download prescription
  for (const allowedCookie of [seniorA.cookie, adminCookie]) {
    const okRx = await fetch(
      `${baseUrl}/api/healthcare/requests/${medReq.id}/prescriptions/${rxId}`,
      { headers: { Cookie: allowedCookie } }
    );
    assert.equal(okRx.status, 200);
    assert.equal(okRx.headers.get("content-type"), "application/pdf");
  }

  // 4. Home Assistance via extended Volunteer/Service Infrastructure (grocery_assistance / hospital_visits)
  const homeSvcRes = await fetch(`${baseUrl}/api/services`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: seniorA.cookie },
    body: JSON.stringify({
      serviceType: "grocery_assistance",
      title: "Weekly groceries & fruits",
      description: "Need help carrying groceries from nearby market",
      location: "12 Bapu Nagar, Jaipur",
      preferredSchedule: "Tomorrow 11 AM",
    }),
  });
  assert.equal(homeSvcRes.status, 201);
  const homeSvcId = (
    (await homeSvcRes.json()) as { data: { service: { id: string } } }
  ).data.service.id;

  const assignVolRes = await fetch(
    `${baseUrl}/api/services/${homeSvcId}/assign`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ assigneeId: approvedVol.user.id }),
    }
  );
  assert.equal(assignVolRes.status, 200);

  const volAccept = await fetch(
    `${baseUrl}/api/services/${homeSvcId}/respond`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: approvedVol.cookie },
      body: JSON.stringify({ decision: "accept" }),
    }
  );
  assert.equal(volAccept.status, 200);

  const volComplete = await fetch(
    `${baseUrl}/api/services/${homeSvcId}/progress`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: approvedVol.cookie },
      body: JSON.stringify({
        status: "completed",
        note: "Groceries delivered to senior",
        completionNote: "Delivered and verified with family",
      }),
    }
  );
  assert.equal(volComplete.status, 200);

  // 5. Extensible Integration Architecture, Demo Fallback & Live HTTP Retry / Error Handling
  const nonAdminInt = await fetch(`${baseUrl}/api/integrations`, {
    headers: { Cookie: seniorA.cookie },
  });
  assert.equal(nonAdminInt.status, 403);

  const listIntRes = await fetch(`${baseUrl}/api/integrations`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(listIntRes.status, 200);
  const intList = (
    (await listIntRes.json()) as {
      data: { integrations: Array<{ id: string; mode: string; category: string }> };
    }
  ).data.integrations;
  assert.ok(intList.length >= 7);

  // Create custom test integration & verify demo fallback never fakes real confirmation
  const customIntKey = `test-pharmacy-adapter-${stamp}`;
  const createIntRes = await fetch(`${baseUrl}/api/integrations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      integrationKey: customIntKey,
      name: "Test Authorized Pharmacy Partner",
      category: "pharmacy_delivery",
      description: "Test integration adapter",
      mode: "demo_fallback",
    }),
  });
  assert.equal(createIntRes.status, 201);
  const customIntId = (
    (await createIntRes.json()) as { data: { integration: { id: string } } }
  ).data.integration.id;
  createdIntegrationIds.push(customIntId);

  const demoExecRes = await fetch(
    `${baseUrl}/api/integrations/${customIntId}/execute`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "submit_medicine_order" }),
    }
  );
  assert.equal(demoExecRes.status, 200);
  const demoOutcome = (
    (await demoExecRes.json()) as {
      data: { outcome: { status: string; externalConfirmed: boolean } };
    }
  ).data.outcome;
  assert.equal(demoOutcome.status, "demo_fallback");
  assert.equal(demoOutcome.externalConfirmed, false);

  // Mock external endpoint testing live_http retry + auth + clean error failure
  let mockCalls = 0;
  let forceFailMode = false;
  let receivedAuthHeader = "";

  const mockExtServer = http.createServer((req, res) => {
    mockCalls += 1;
    receivedAuthHeader = req.headers.authorization ?? "";
    if (forceFailMode) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
    if (mockCalls < 3) {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Temporary outage" }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });

  await new Promise<void>((resolve) => {
    mockExtServer.listen(0, "127.0.0.1", () => resolve());
  });
  const extAddr = mockExtServer.address();
  assert.ok(extAddr && typeof extAddr === "object");
  const mockUrl = `http://127.0.0.1:${extAddr.port}/dispatch`;

  try {
    const secretToken = "super-secret-partner-bearer-xyz";
    const switchLiveRes = await fetch(
      `${baseUrl}/api/integrations/${customIntId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          mode: "live_http",
          baseUrl: mockUrl,
          authType: "bearer_token",
          authCredential: secretToken,
          retryPolicy: { maxRetries: 3, backoffMs: 50, timeoutMs: 2000 },
          isEnabled: true,
        }),
      }
    );
    assert.equal(switchLiveRes.status, 200);
    const switchLiveText = await switchLiveRes.text();
    // Never expose stored credentials in responses
    assert.ok(!switchLiveText.includes(secretToken));

    // Retries twice on 503 and succeeds cleanly on attempt 3
    const liveSuccessRes = await fetch(
      `${baseUrl}/api/integrations/${customIntId}/execute`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ action: "submit_medicine_order" }),
      }
    );
    assert.equal(liveSuccessRes.status, 200);
    const liveSuccessData = (
      (await liveSuccessRes.json()) as {
        data: {
          outcome: {
            status: string;
            externalConfirmed: boolean;
            attemptCount: number;
            httpStatus: number;
          };
          integration: { connectionStatus: string };
        };
      }
    ).data;
    assert.equal(liveSuccessData.outcome.status, "success");
    assert.equal(liveSuccessData.outcome.externalConfirmed, true);
    assert.equal(liveSuccessData.outcome.attemptCount, 3);
    assert.equal(liveSuccessData.outcome.httpStatus, 200);
    assert.equal(receivedAuthHeader, `Bearer ${secretToken}`);
    assert.equal(liveSuccessData.integration.connectionStatus, "connected");

    // 401 failure immediately fails cleanly without retrying or faking success
    forceFailMode = true;
    const liveFailRes = await fetch(
      `${baseUrl}/api/integrations/${customIntId}/execute`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ action: "submit_medicine_order" }),
      }
    );
    assert.equal(liveFailRes.status, 200);
    const liveFailData = (
      (await liveFailRes.json()) as {
        data: {
          outcome: { status: string; externalConfirmed: boolean; httpStatus: number };
          integration: { connectionStatus: string };
        };
      }
    ).data;
    assert.equal(liveFailData.outcome.status, "failed");
    assert.equal(liveFailData.outcome.externalConfirmed, false);
    assert.equal(liveFailData.outcome.httpStatus, 401);
    assert.equal(liveFailData.integration.connectionStatus, "error");
  } finally {
    await new Promise<void>((resolve) => {
      mockExtServer.close(() => resolve());
    });
  }
});
