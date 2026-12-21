import assert from "node:assert/strict";
import http from "node:http";
import test, { after, before } from "node:test";
import mongoose from "mongoose";
import { io as ioClient } from "socket.io-client";
import app from "../src/app.js";
import connectToDB from "../src/config/db.js";
import { AdminAuditLog } from "../src/models/AdminAuditLog.js";
import { User } from "../src/models/User.js";
import { VolunteerProfileModel } from "../src/modules/volunteers/volunteer.model.js";
import { initSocketServer } from "../src/realtime/socket.js";
import { bootstrapInitialAdmin } from "../src/scripts/seed-admin.js";

let server: http.Server;
let baseUrl = "";
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
let temporarilySuspendedAdmins: Array<{ id: mongoose.Types.ObjectId; status: string }> =
  [];

function extractCookieHeader(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw
    .map((line) => line.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

async function loginAs(email: string, password: string) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as {
    success: boolean;
    code?: string;
    message?: string;
    data?: { user: { id: string; role: string; mustChangePassword: boolean; email: string } };
  };
  return {
    status: res.status,
    body,
    cookie: extractCookieHeader(res),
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
      AdminAuditLog.deleteMany({
        $or: [{ actorId: { $in: objIds } }, { targetUserId: { $in: objIds } }],
      }),
      VolunteerProfileModel.deleteMany({ user: { $in: objIds } }),
      User.deleteMany({
        $or: [{ _id: { $in: objIds } }, { email: { $in: createdEmails } }],
      }),
    ]);
  }

  // Restore any pre-existing admins if temporarily demoted/inactive during isolated bootstrap check
  for (const prev of temporarilySuspendedAdmins) {
    await User.updateOne({ _id: prev.id }, { $set: { role: "admin", status: prev.status } });
  }
  temporarilySuspendedAdmins = [];

  await mongoose.disconnect();
});

test("Public registration endpoint is completely removed", async () => {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Unauth User",
      email: `unauth.reg.${Date.now()}@example.com`,
      password: "Password123",
      role: "admin",
      preferredLanguage: "en",
    }),
  });
  assert.equal(res.status, 404);
});

test("Initial admin bootstrap creates first admin once, hashes password, and refuses duplicates", async () => {
  const stamp = Date.now();

  // Temporarily re-tag any existing admins only in test so bootstrap-from-empty runs against real DB cleanly
  const existingAdmins = await User.find({ role: "admin" }).select("_id status");
  for (const adminDoc of existingAdmins) {
    temporarilySuspendedAdmins.push({ id: adminDoc._id, status: adminDoc.status });
    await User.updateOne({ _id: adminDoc._id }, { $set: { role: "personnel" } });
  }

  try {
    const adminEmail = `bootstrap.admin.${stamp}@example.com`;
    createdEmails.push(adminEmail);
    const adminPassword = "BootstrapPassword123";

    const firstRun = await bootstrapInitialAdmin({
      INITIAL_ADMIN_NAME: "Root Test Admin",
      INITIAL_ADMIN_EMAIL: adminEmail,
      INITIAL_ADMIN_PASSWORD: adminPassword,
    });
    assert.equal(firstRun.created, true);
    assert.equal(firstRun.reason, "created");
    assert.ok(firstRun.adminId);
    createdUserIds.push(firstRun.adminId);

    const createdDoc = await User.findById(firstRun.adminId).select("+passwordHash");
    assert.ok(createdDoc);
    assert.equal(createdDoc.role, "admin");
    assert.equal(createdDoc.mustChangePassword, false);
    assert.notEqual(createdDoc.passwordHash, adminPassword);
    assert.ok(createdDoc.passwordHash.startsWith("$2"));

    // Second run with completely different credentials must skip and never duplicate/overwrite
    const secondRun = await bootstrapInitialAdmin({
      INITIAL_ADMIN_NAME: "Different Admin",
      INITIAL_ADMIN_EMAIL: `duplicate.admin.${stamp}@example.com`,
      INITIAL_ADMIN_PASSWORD: "AnotherPassword123",
    });
    assert.equal(secondRun.created, false);
    assert.equal(secondRun.reason, "admin_already_exists");
    assert.equal(secondRun.adminId, firstRun.adminId);

    const dupCheck = await User.findOne({
      email: `duplicate.admin.${stamp}@example.com`,
    });
    assert.equal(dupCheck, null);
  } finally {
    // Restore any temporarily re-tagged admins after verifying bootstrap skip
    for (const prev of temporarilySuspendedAdmins) {
      await User.updateOne(
        { _id: prev.id },
        { $set: { role: "admin", status: prev.status } }
      );
    }
    temporarilySuspendedAdmins = [];
  }
});

test("Admin-controlled provisioning, role restrictions, forced first-login password change, reset, last-admin guard, and audit logs", async () => {
  const stamp = Date.now();
  const rootEmail = `prov.root.admin.${stamp}@example.com`;
  const rootPassword = "RootAdminPassword123";
  createdEmails.push(rootEmail);

  // Create isolated suite root admin for provisioning tests
  const { hashPassword } = await import("../src/services/auth.service.js");
  const rootAdmin = await User.create({
    name: "Suite Root Admin",
    email: rootEmail,
    passwordHash: await hashPassword(rootPassword),
    role: "admin",
    status: "active",
    preferredLanguage: "en",
    mustChangePassword: false,
  });
  createdUserIds.push(rootAdmin._id.toString());

  const rootLogin = await loginAs(rootEmail, rootPassword);
  assert.equal(rootLogin.status, 200);
  const adminCookie = rootLogin.cookie;

  // Scenario 1: Unauthenticated user attempts account creation -> rejected (401)
  const unauthCreate = await fetch(`${baseUrl}/api/admin/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Blocked Unauth",
      email: `blocked.unauth.${stamp}@example.com`,
      role: "senior",
      initialPassword: "TempPassword123",
    }),
  });
  assert.equal(unauthCreate.status, 401);

  // Scenario 5, 6, 7, 8: Admin creates senior, personnel, volunteer, and another admin
  const rolesToCreate = [
    { role: "senior", name: "Senior Provisioned", email: `prov.senior.${stamp}@example.com` },
    { role: "personnel", name: "Personnel Provisioned", email: `prov.pers.${stamp}@example.com` },
    { role: "volunteer", name: "Volunteer Provisioned", email: `prov.vol.${stamp}@example.com` },
    { role: "admin", name: "Second Admin Provisioned", email: `prov.admin2.${stamp}@example.com` },
  ] as const;

  const tempPassword = "TempInitPassword123";
  const createdByRole: Record<string, { id: string; email: string }> = {};

  for (const item of rolesToCreate) {
    createdEmails.push(item.email);
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        name: item.name,
        email: item.email,
        role: item.role,
        initialPassword: tempPassword,
        preferredLanguage: "en",
        phone: "+91 9876543210",
        locality: "Sector 14",
        ...(item.role === "volunteer"
          ? {
              volunteerSkills: ["Companionship", "Medicine Delivery"],
              approveVolunteer: true,
            }
          : {}),
      }),
    });
    assert.equal(res.status, 201, `Admin failed creating ${item.role}`);
    const json = (await res.json()) as {
      data: { user: { id: string; email: string; role: string; mustChangePassword: boolean } };
    };
    assert.equal(json.data.user.role, item.role);
    assert.equal(json.data.user.mustChangePassword, true);
    createdUserIds.push(json.data.user.id);
    createdByRole[item.role] = { id: json.data.user.id, email: item.email };
  }

  // Verify volunteer profile was initialized & approved when provisioned
  const volProfile = await VolunteerProfileModel.findOne({
    user: createdByRole.volunteer.id,
  });
  assert.ok(volProfile);
  assert.equal(volProfile.approvalStatus, "approved");

  // Scenario 9 & 10: Newly created senior logs in, must change password, and is blocked from dashboard/features until changed
  const seniorInitialLogin = await loginAs(createdByRole.senior.email, tempPassword);
  assert.equal(seniorInitialLogin.status, 200);
  assert.equal(seniorInitialLogin.body.data?.user.mustChangePassword, true);

  const blockedPortal = await fetch(`${baseUrl}/api/portals/senior`, {
    headers: { Cookie: seniorInitialLogin.cookie },
  });
  assert.equal(blockedPortal.status, 403);
  const blockedPortalJson = (await blockedPortal.json()) as { code?: string };
  assert.equal(blockedPortalJson.code, "PASSWORD_CHANGE_REQUIRED");

  const blockedGrievances = await fetch(`${baseUrl}/api/grievances`, {
    headers: { Cookie: seniorInitialLogin.cookie },
  });
  assert.equal(blockedGrievances.status, 403);

  // Socket.IO connection must also fail while mustChangePassword === true
  await assert.rejects(
    () =>
      new Promise<void>((resolve, reject) => {
        const s = ioClient(baseUrl, {
          extraHeaders: { Cookie: seniorInitialLogin.cookie },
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

  // Complete first-login password change
  const seniorNewPassword = "SeniorChosenPassword123";
  const seniorChangeRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: seniorInitialLogin.cookie,
    },
    body: JSON.stringify({
      currentPassword: tempPassword,
      newPassword: seniorNewPassword,
      confirmPassword: seniorNewPassword,
    }),
  });
  assert.equal(seniorChangeRes.status, 200);
  const seniorChangeJson = (await seniorChangeRes.json()) as {
    data: { user: { mustChangePassword: boolean } };
  };
  assert.equal(seniorChangeJson.data.user.mustChangePassword, false);
  const seniorActiveCookie = extractCookieHeader(seniorChangeRes);

  // Now portal & grievances work
  const allowedPortal = await fetch(`${baseUrl}/api/portals/senior`, {
    headers: { Cookie: seniorActiveCookie },
  });
  assert.equal(allowedPortal.status, 200);

  // Complete password setup for personnel and volunteer so we can test Scenarios 2, 3, 4, 15 cleanly
  const roleCookies: Record<string, string> = { senior: seniorActiveCookie };
  for (const nonAdminRole of ["personnel", "volunteer"] as const) {
    const initLogin = await loginAs(createdByRole[nonAdminRole].email, tempPassword);
    const chosen = `${nonAdminRole}Chosen123`;
    const changeRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: initLogin.cookie,
      },
      body: JSON.stringify({
        currentPassword: tempPassword,
        newPassword: chosen,
        confirmPassword: chosen,
      }),
    });
    assert.equal(changeRes.status, 200);
    roleCookies[nonAdminRole] = extractCookieHeader(changeRes);
  }

  // Scenarios 2, 3, 4, 15: Senior, personnel, volunteer cannot create accounts or bypass authorization via direct API calls
  for (const forbiddenRole of ["senior", "personnel", "volunteer"] as const) {
    const createAttempt = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: roleCookies[forbiddenRole],
      },
      body: JSON.stringify({
        name: "Privilege Escalation",
        email: `escalate.${forbiddenRole}.${stamp}@example.com`,
        role: "admin",
        initialPassword: "Password123",
      }),
    });
    assert.equal(
      createAttempt.status,
      403,
      `${forbiddenRole} should be rejected from creating accounts`
    );

    const resetAttempt = await fetch(
      `${baseUrl}/api/admin/users/${createdByRole.senior.id}/reset-password`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: roleCookies[forbiddenRole],
        },
        body: JSON.stringify({ newPassword: "HijackedPassword123" }),
      }
    );
    assert.equal(resetAttempt.status, 403);

    const auditAttempt = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Cookie: roleCookies[forbiddenRole] },
    });
    assert.equal(auditAttempt.status, 403);
  }

  // Scenario 11: Admin resets a user's password -> enforces password change on next login
  const adminResetTemp = "AdminResetTemp123";
  const resetRes = await fetch(
    `${baseUrl}/api/admin/users/${createdByRole.senior.id}/reset-password`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({ newPassword: adminResetTemp }),
    }
  );
  assert.equal(resetRes.status, 200);
  const resetJson = (await resetRes.json()) as {
    data: { user: { mustChangePassword: boolean } };
  };
  assert.equal(resetJson.data.user.mustChangePassword, true);

  const postResetLogin = await loginAs(createdByRole.senior.email, adminResetTemp);
  assert.equal(postResetLogin.status, 200);
  assert.equal(postResetLogin.body.data?.user.mustChangePassword, true);

  const blockedAfterReset = await fetch(`${baseUrl}/api/portals/senior`, {
    headers: { Cookie: postResetLogin.cookie },
  });
  assert.equal(blockedAfterReset.status, 403);

  // Deactivate & reactivate a non-last user
  const deactivateRes = await fetch(
    `${baseUrl}/api/admin/users/${createdByRole.senior.id}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({ status: "inactive" }),
    }
  );
  assert.equal(deactivateRes.status, 200);

  const inactiveLogin = await loginAs(createdByRole.senior.email, adminResetTemp);
  assert.equal(inactiveLogin.status, 403);

  const reactivateRes = await fetch(
    `${baseUrl}/api/admin/users/${createdByRole.senior.id}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({ status: "active" }),
    }
  );
  assert.equal(reactivateRes.status, 200);

  // Scenario 12: Cannot deactivate or demote the last active administrator
  // First deactivate all other active admins except rootAdmin temporarily
  const otherActiveAdmins = await User.find({
    _id: { $ne: rootAdmin._id },
    role: "admin",
    status: "active",
  }).select("_id status");
  for (const doc of otherActiveAdmins) {
    if (!createdUserIds.includes(doc._id.toString())) {
      temporarilySuspendedAdmins.push({ id: doc._id, status: doc.status });
    }
    await User.updateOne({ _id: doc._id }, { $set: { status: "inactive" } });
  }

  const lastAdminDeactivate = await fetch(
    `${baseUrl}/api/admin/users/${rootAdmin._id.toString()}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({ status: "inactive" }),
    }
  );
  assert.equal(lastAdminDeactivate.status, 400);
  const lastAdminJson = (await lastAdminDeactivate.json()) as { code?: string };
  assert.equal(lastAdminJson.code, "LAST_ACTIVE_ADMIN");

  const lastAdminDemote = await fetch(
    `${baseUrl}/api/admin/users/${rootAdmin._id.toString()}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({ role: "senior" }),
    }
  );
  assert.equal(lastAdminDemote.status, 400);

  // Audit logs contain expected actions and never contain any plaintext password or token
  const auditRes = await fetch(`${baseUrl}/api/admin/audit-logs?limit=50`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(auditRes.status, 200);
  const auditRawText = await auditRes.text();
  assert.ok(!auditRawText.includes(tempPassword));
  assert.ok(!auditRawText.includes(adminResetTemp));
  assert.ok(!auditRawText.includes(seniorNewPassword));
  assert.ok(!auditRawText.includes("passwordHash"));

  const auditParsed = JSON.parse(auditRawText) as {
    data: { logs: Array<{ action: string }> };
  };
  const actions = new Set(auditParsed.data.logs.map((l) => l.action));
  assert.ok(actions.has("account_created"));
  assert.ok(actions.has("admin_created"));
  assert.ok(actions.has("password_changed"));
  assert.ok(actions.has("password_reset"));
  assert.ok(actions.has("account_deactivated"));
  assert.ok(actions.has("account_reactivated"));
});
