import assert from "node:assert/strict";
import http from "node:http";
import test, { after, before } from "node:test";
import mongoose from "mongoose";
import { io as ioClient, type Socket } from "socket.io-client";
import app from "../src/app.js";
import connectToDB from "../src/config/db.js";
import { User } from "../src/models/User.js";
import { initSocketServer } from "../src/realtime/socket.js";
import { hashPassword } from "../src/services/auth.service.js";

let server: http.Server;
let baseUrl = "";
let suiteAdminCookie = "";
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
const activeSockets: Socket[] = [];

function extractCookieHeader(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw
    .map((line) => line.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

async function registerTestUser(name: string, email: string, role: string) {
  createdEmails.push(email);
  const initialPassword = "Password123";
  const finalPassword = "Password123New";

  const provisionRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: suiteAdminCookie,
    },
    body: JSON.stringify({
      name,
      email,
      initialPassword,
      role,
      preferredLanguage: role === "senior" ? "hi" : "en",
    }),
  });
  assert.equal(provisionRes.status, 201, `Failed provisioning ${email}`);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: initialPassword }),
  });
  assert.equal(loginRes.status, 200, `Failed initial login for ${email}`);
  const loginCookie = extractCookieHeader(loginRes);

  const changeRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: loginCookie,
    },
    body: JSON.stringify({
      currentPassword: initialPassword,
      newPassword: finalPassword,
      confirmPassword: finalPassword,
    }),
  });
  assert.equal(changeRes.status, 200, `Failed password setup for ${email}`);

  const json = (await changeRes.json()) as {
    data: { user: { id: string; name: string; email: string; role: string } };
  };
  createdUserIds.push(json.data.user.id);
  return {
    user: json.data.user,
    cookie: extractCookieHeader(changeRes) || loginCookie,
  };
}

function connectSocket(cookie: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      extraHeaders: { Cookie: cookie },
      transports: ["websocket", "polling"],
      reconnection: false,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error("Socket connection timeout"));
    }, 5000);
    socket.on("connect", () => {
      clearTimeout(timer);
      activeSockets.push(socket);
      resolve(socket);
    });
    socket.on("connect_error", (err) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(err);
    });
  });
}

function waitForSocketEvent<T = unknown>(
  socket: Socket,
  eventName: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 5000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event: ${eventName}`));
    }, timeoutMs);

    const handler = (payload: T) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        resolve(payload);
      }
    };
    socket.on(eventName, handler);
  });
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

  const suiteAdminEmail = `p8.suite.admin.${Date.now()}@example.com`;
  createdEmails.push(suiteAdminEmail);
  const adminPasswordHash = await hashPassword("SuiteAdmin123");
  const suiteAdmin = await User.create({
    name: "Workflow Suite Admin",
    email: suiteAdminEmail,
    passwordHash: adminPasswordHash,
    role: "admin",
    status: "active",
    preferredLanguage: "en",
    mustChangePassword: false,
  });
  createdUserIds.push(suiteAdmin._id.toString());

  const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: suiteAdminEmail,
      password: "SuiteAdmin123",
    }),
  });
  assert.equal(adminLoginRes.status, 200);
  suiteAdminCookie = extractCookieHeader(adminLoginRes);
});

after(async () => {
  for (const s of activeSockets) {
    s.disconnect();
  }
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });

  if (createdUserIds.length > 0) {
    const objIds = createdUserIds.map((id) => new mongoose.Types.ObjectId(id));
    await Promise.all([
      mongoose.connection
        .collection("grievances")
        .deleteMany({ senior: { $in: objIds } }),
      mongoose.connection
        .collection("emergencies")
        .deleteMany({ senior: { $in: objIds } }),
      mongoose.connection
        .collection("notifications")
        .deleteMany({ recipient: { $in: objIds } }),
      mongoose.connection
        .collection("adminauditlogs")
        .deleteMany({
          $or: [
            { actorId: { $in: objIds } },
            { targetUserId: { $in: objIds } },
          ],
        }),
      mongoose.connection
        .collection("identitydocuments")
        .deleteMany({ senior: { $in: objIds } }),
      mongoose.connection
        .collection("senioridentities")
        .deleteMany({ senior: { $in: objIds } }),
      mongoose.connection
        .collection("users")
        .deleteMany({ email: { $in: createdEmails } }),
    ]);
  }
  await mongoose.disconnect();
});

test("Security headers, malformed JSON handling, and RBAC checks", async () => {
  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("x-frame-options"), "DENY");
  assert.equal(health.headers.get("x-powered-by"), null);

  const badJson = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{invalid-json",
  });
  assert.equal(badJson.status, 400);

  const unauthDash = await fetch(`${baseUrl}/api/admin/dashboard`);
  assert.equal(unauthDash.status, 401);
});

test("Workflow 1: Hindi voice/text grievance -> confirmation -> admin -> personnel -> senior tracking & notifications", async () => {
  const stamp = Date.now();
  const senior = await registerTestUser(
    "Asha Devi",
    `p8.w1.senior.${stamp}@example.com`,
    "senior"
  );
  const admin = await registerTestUser(
    "Admin P8",
    `p8.w1.admin.${stamp}@example.com`,
    "admin"
  );
  const personnel = await registerTestUser(
    "Personnel P8",
    `p8.w1.pers.${stamp}@example.com`,
    "personnel"
  );

  // Senior speaks/types in Hindi -> assistant asks for missing location
  const turn1Res = await fetch(`${baseUrl}/api/assistant/turn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: senior.cookie,
    },
    body: JSON.stringify({
      message: "मुझे पानी की समस्या की शिकायत करनी है",
    }),
  });
  assert.equal(turn1Res.status, 200);
  const turn1 = ((await turn1Res.json()) as any).data;
  assert.equal(turn1.language, "hi");
  assert.equal(turn1.needsConfirmation, false);
  assert.ok(turn1.missingFields.includes("location"));

  // Senior provides location -> assistant summarizes & requests confirmation
  const turn2Res = await fetch(`${baseUrl}/api/assistant/turn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: senior.cookie,
    },
    body: JSON.stringify({
      message: "सेक्टर 18, ब्लॉक ए",
      preferredLanguage: "hi",
      draft: turn1.draft,
      pendingMissingField: turn1.missingFields[0],
    }),
  });
  assert.equal(turn2Res.status, 200);
  const turn2 = ((await turn2Res.json()) as any).data;
  assert.equal(turn2.needsConfirmation, true);

  // Senior confirms -> grievance registered
  const confirmRes = await fetch(`${baseUrl}/api/assistant/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: senior.cookie,
    },
    body: JSON.stringify({
      draft: turn2.draft,
      language: "hi",
    }),
  });
  assert.equal(confirmRes.status, 201);
  const grievance = ((await confirmRes.json()) as any).data.grievance;
  assert.match(grievance.trackingId, /^GRV-\d{8}-[A-F0-9]{6}$/);

  // Admin receives it and verifies dashboard metrics reflect real DB count
  const dashRes = await fetch(`${baseUrl}/api/admin/dashboard?dateRange=today`, {
    headers: { Cookie: admin.cookie },
  });
  assert.equal(dashRes.status, 200);
  const dash = ((await dashRes.json()) as any).data;
  assert.ok(dash.metrics.totalRegisteredSeniors >= 1);
  assert.ok(dash.metrics.pendingGrievances >= 1);

  // Admin assigns personnel -> Personnel receives persisted notification
  const assignRes = await fetch(
    `${baseUrl}/api/grievances/${grievance.id}/assign`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: admin.cookie,
      },
      body: JSON.stringify({
        personnelId: personnel.user.id,
        note: "Please inspect water line",
      }),
    }
  );
  assert.equal(assignRes.status, 200);

  const persNotifsRes = await fetch(`${baseUrl}/api/notifications`, {
    headers: { Cookie: personnel.cookie },
  });
  assert.equal(persNotifsRes.status, 200);
  const persNotifs = ((await persNotifsRes.json()) as any).data;
  assert.ok(persNotifs.unreadCount >= 1);
  const assignedNotif = persNotifs.notifications.find(
    (n: any) => n.entityId === grievance.id
  );
  assert.ok(assignedNotif);

  // Personnel accepts & updates progress -> Senior tracks via assistant in Hindi
  const acceptRes = await fetch(
    `${baseUrl}/api/grievances/${grievance.id}/respond`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: personnel.cookie,
      },
      body: JSON.stringify({ decision: "accept" }),
    }
  );
  assert.equal(acceptRes.status, 200);

  const progRes = await fetch(
    `${baseUrl}/api/grievances/${grievance.id}/progress`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: personnel.cookie,
      },
      body: JSON.stringify({
        status: "in_progress",
        note: "Technician inspecting Sector 18 valve",
      }),
    }
  );
  assert.equal(progRes.status, 200);

  const trackRes = await fetch(`${baseUrl}/api/assistant/turn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: senior.cookie,
    },
    body: JSON.stringify({
      message: `मेरी शिकायत ${grievance.trackingId} की स्थिति बताओ`,
    }),
  });
  assert.equal(trackRes.status, 200);
  const trackData = ((await trackRes.json()) as any).data;
  assert.equal(trackData.intent, "check_status");
  assert.equal(trackData.grievanceStatusResult.status, "in_progress");

  // Senior notifications mark read & mark all read
  const seniorNotifsRes = await fetch(`${baseUrl}/api/notifications`, {
    headers: { Cookie: senior.cookie },
  });
  const seniorNotifs = ((await seniorNotifsRes.json()) as any).data;
  assert.ok(seniorNotifs.unreadCount >= 1);

  const markOneRes = await fetch(
    `${baseUrl}/api/notifications/${seniorNotifs.notifications[0].id}/read`,
    {
      method: "PATCH",
      headers: { Cookie: senior.cookie },
    }
  );
  assert.equal(markOneRes.status, 200);
  assert.equal(((await markOneRes.json()) as any).data.notification.read, true);

  const markAllRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
    method: "PATCH",
    headers: { Cookie: senior.cookie },
  });
  assert.equal(markAllRes.status, 200);
});

test("Workflow 2: Emergency SOS -> real-time admin alert -> personnel assignment -> senior real-time updates", async () => {
  const stamp = Date.now() + 1;
  const senior = await registerTestUser(
    "Ramesh Kumar",
    `p8.w2.senior.${stamp}@example.com`,
    "senior"
  );
  const admin = await registerTestUser(
    "Admin SOS P8",
    `p8.w2.admin.${stamp}@example.com`,
    "admin"
  );
  const personnel = await registerTestUser(
    "Personnel SOS P8",
    `p8.w2.pers.${stamp}@example.com`,
    "personnel"
  );

  const seniorSocket = await connectSocket(senior.cookie);
  const adminSocket = await connectSocket(admin.cookie);
  const persSocket = await connectSocket(personnel.cookie);

  const adminSosEvent = waitForSocketEvent<any>(
    adminSocket,
    "emergency:created",
    (e) => e.senior.id === senior.user.id
  );
  const adminBellNotif = waitForSocketEvent<any>(
    adminSocket,
    "notification:new",
    (n) => n.category === "emergency"
  );

  const sosRes = await fetch(`${baseUrl}/api/emergencies`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: senior.cookie,
    },
    body: JSON.stringify({
      emergencyType: "medical_assistance",
      description: "Need help checking blood pressure",
      location: {
        latitude: 28.6139,
        longitude: 77.209,
        accuracyMeters: 12,
        addressLabel: "Sector 14",
        locationSource: "gps",
        permissionState: "granted",
      },
      confirmed: true,
    }),
  });
  assert.equal(sosRes.status, 201);
  const emergency = ((await sosRes.json()) as any).data.emergency;

  await Promise.all([adminSosEvent, adminBellNotif]);

  const persAssignedEvt = waitForSocketEvent<any>(
    persSocket,
    "emergency:assigned",
    (e) => e.id === emergency.id
  );
  const assignRes = await fetch(
    `${baseUrl}/api/emergencies/${emergency.id}/assign`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: admin.cookie,
      },
      body: JSON.stringify({ personnelId: personnel.user.id }),
    }
  );
  assert.equal(assignRes.status, 200);
  await persAssignedEvt;

  const seniorAcceptedEvt = waitForSocketEvent<any>(
    seniorSocket,
    "emergency:updated",
    (e) => e.id === emergency.id && e.status === "accepted"
  );
  const acceptRes = await fetch(
    `${baseUrl}/api/emergencies/${emergency.id}/respond`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: personnel.cookie,
      },
      body: JSON.stringify({ decision: "accept" }),
    }
  );
  assert.equal(acceptRes.status, 200);
  await seniorAcceptedEvt;

  const seniorRespondingEvt = waitForSocketEvent<any>(
    seniorSocket,
    "emergency:updated",
    (e) => e.id === emergency.id && e.status === "responding"
  );
  const respRes = await fetch(
    `${baseUrl}/api/emergencies/${emergency.id}/progress`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: personnel.cookie,
      },
      body: JSON.stringify({
        status: "responding",
        note: "En route to Sector 14",
      }),
    }
  );
  assert.equal(respRes.status, 200);
  await seniorRespondingEvt;
});
