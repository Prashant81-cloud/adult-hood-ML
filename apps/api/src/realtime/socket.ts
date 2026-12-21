import type http from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import {
  AUTH_COOKIE_NAMES,
  COMMUNITY_SOCKET_EVENTS,
  NOTIFICATION_SOCKET_EVENTS,
  SOCKET_EVENTS,
  WELLNESS_SOCKET_EVENTS,
  type AppNotification,
  type AssistanceServiceRequest,
  type CommunitySocketNotification,
  type Emergency,
  type EmergencySocketNotification,
  type PublicUser,
  type SafetyReport,
  type VolunteerProfile,
  type WellnessEscalation,
  type WellnessSocketNotification,
} from "@adulthood/shared";
import { env } from "../config/env.js";
import { User, toPublicUser } from "../models/User.js";
import { verifyAccessToken, verifySocketToken } from "../utils/tokens.js";

interface SocketData {
  user: PublicUser;
}

let ioInstance: SocketIOServer | null = null;

function parseCookieHeader(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) {
    return cookies;
  }

  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }

  return cookies;
}

function roleRoom(role: PublicUser["role"]): string {
  return `role:${role}`;
}

function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function initSocketServer(httpServer: http.Server): SocketIOServer {
  const allowedOrigins = env.FRONTEND_URL.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => Boolean(origin) && origin !== "*");

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Socket.IO CORS blocked origin: ${origin}`));
      },
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.token === "string"
          ? socket.handshake.auth.token
          : undefined;

      let userId: string;
      if (authToken) {
        const payload = verifySocketToken(authToken);
        userId = payload.sub;
      } else {
        const cookies = parseCookieHeader(socket.handshake.headers.cookie);
        const token = cookies[AUTH_COOKIE_NAMES.ACCESS_TOKEN];

        if (!token) {
          next(new Error("UNAUTHENTICATED"));
          return;
        }

        const payload = verifyAccessToken(token);
        userId = payload.sub;
      }

      const user = await User.findById(userId);
      if (!user || user.status !== "active" || user.mustChangePassword) {
        next(new Error("UNAUTHENTICATED"));
        return;
      }

      (socket.data as SocketData).user = toPublicUser(user);
      next();
    } catch {
      next(new Error("UNAUTHENTICATED"));
    }
  });

  io.on("connection", (socket) => {
    const { user } = socket.data as SocketData;

    void socket.join(roleRoom(user.role));
    void socket.join(userRoom(user.id));

    if (env.NODE_ENV !== "test") {
      console.log(`Socket connected: ${user.id} (${user.role})`);
    }

    socket.on("disconnect", (reason) => {
      if (env.NODE_ENV !== "test") {
        console.log(`Socket disconnected: ${user.id} (${reason})`);
      }
    });
  });

  ioInstance = io;
  return io;
}

function buildNotification(
  emergency: Emergency,
  title: string,
  message: string
): EmergencySocketNotification {
  return {
    title,
    message,
    emergencyId: emergency.id,
    alertCode: emergency.alertCode,
    status: emergency.status,
    createdAt: new Date().toISOString(),
  };
}

export function emitEmergencyCreated(emergency: Emergency): void {
  if (!ioInstance) return;

  const notification = buildNotification(
    emergency,
    `New SOS Alert: ${emergency.alertCode}`,
    `${emergency.senior.name} triggered an emergency assistance request (${emergency.emergencyType}).`
  );

  ioInstance
    .to(roleRoom("admin"))
    .emit(SOCKET_EVENTS.EMERGENCY_CREATED, emergency);
  ioInstance
    .to(roleRoom("admin"))
    .emit(SOCKET_EVENTS.EMERGENCY_NOTIFICATION, notification);
  ioInstance
    .to(userRoom(emergency.senior.id))
    .emit(SOCKET_EVENTS.EMERGENCY_CREATED, emergency);
}

export function emitEmergencyAssigned(
  emergency: Emergency,
  previousPersonnelId?: string | null
): void {
  if (!ioInstance) return;

  const assignedId = emergency.assignedPersonnel?.id;

  ioInstance
    .to(roleRoom("admin"))
    .emit(SOCKET_EVENTS.EMERGENCY_ASSIGNED, emergency);
  ioInstance
    .to(userRoom(emergency.senior.id))
    .emit(SOCKET_EVENTS.EMERGENCY_ASSIGNED, emergency);

  if (assignedId) {
    const personnelNotification = buildNotification(
      emergency,
      `Incoming SOS Assignment: ${emergency.alertCode}`,
      `You have been assigned to assist ${emergency.senior.name}. Please accept or decline.`
    );
    ioInstance
      .to(userRoom(assignedId))
      .emit(SOCKET_EVENTS.EMERGENCY_ASSIGNED, emergency);
    ioInstance
      .to(userRoom(assignedId))
      .emit(SOCKET_EVENTS.EMERGENCY_NOTIFICATION, personnelNotification);
  }

  if (previousPersonnelId && previousPersonnelId !== assignedId) {
    ioInstance
      .to(userRoom(previousPersonnelId))
      .emit(SOCKET_EVENTS.EMERGENCY_UPDATED, emergency);
  }
}

export function emitEmergencyUpdated(
  emergency: Emergency,
  options: {
    previousPersonnelId?: string | null;
    notificationTitle?: string;
    notificationMessage?: string;
  } = {}
): void {
  if (!ioInstance) return;

  const targetRooms = new Set<string>([
    roleRoom("admin"),
    userRoom(emergency.senior.id),
  ]);

  if (emergency.assignedPersonnel?.id) {
    targetRooms.add(userRoom(emergency.assignedPersonnel.id));
  }
  if (options.previousPersonnelId) {
    targetRooms.add(userRoom(options.previousPersonnelId));
  }

  for (const room of targetRooms) {
    ioInstance.to(room).emit(SOCKET_EVENTS.EMERGENCY_UPDATED, emergency);
  }

  if (options.notificationTitle && options.notificationMessage) {
    const notification = buildNotification(
      emergency,
      options.notificationTitle,
      options.notificationMessage
    );
    ioInstance
      .to(roleRoom("admin"))
      .emit(SOCKET_EVENTS.EMERGENCY_NOTIFICATION, notification);
    ioInstance
      .to(userRoom(emergency.senior.id))
      .emit(SOCKET_EVENTS.EMERGENCY_NOTIFICATION, notification);
    if (emergency.assignedPersonnel?.id) {
      ioInstance
        .to(userRoom(emergency.assignedPersonnel.id))
        .emit(SOCKET_EVENTS.EMERGENCY_NOTIFICATION, notification);
    }
  }
}

function buildWellnessNotification(
  escalation: WellnessEscalation,
  title: string,
  message: string
): WellnessSocketNotification {
  return {
    title,
    message,
    escalationId: escalation.id,
    alertCode: escalation.alertCode,
    status: escalation.status,
    createdAt: new Date().toISOString(),
  };
}

export function emitWellnessEscalationCreated(
  escalation: WellnessEscalation
): void {
  if (!ioInstance) return;

  const notification = buildWellnessNotification(
    escalation,
    `Wellness Alert: ${escalation.alertCode}`,
    escalation.reason === "repeated_missed_checkins"
      ? `${escalation.senior.name} missed ${escalation.missedDaysCount} consecutive wellness check-ins.`
      : `${escalation.senior.name} requested wellness follow-up.`
  );

  ioInstance
    .to(roleRoom("admin"))
    .emit(WELLNESS_SOCKET_EVENTS.ESCALATION_CREATED, escalation);
  ioInstance
    .to(roleRoom("admin"))
    .emit(WELLNESS_SOCKET_EVENTS.NOTIFICATION, notification);
}

export function emitWellnessEscalationUpdated(
  escalation: WellnessEscalation,
  options: {
    notifyPersonnel?: boolean;
    notificationTitle?: string;
    notificationMessage?: string;
  } = {}
): void {
  if (!ioInstance) return;

  ioInstance
    .to(roleRoom("admin"))
    .emit(WELLNESS_SOCKET_EVENTS.ESCALATION_UPDATED, escalation);

  if (escalation.assignedPersonnel?.id) {
    ioInstance
      .to(userRoom(escalation.assignedPersonnel.id))
      .emit(WELLNESS_SOCKET_EVENTS.ESCALATION_UPDATED, escalation);

    if (
      options.notifyPersonnel &&
      options.notificationTitle &&
      options.notificationMessage
    ) {
      ioInstance
        .to(userRoom(escalation.assignedPersonnel.id))
        .emit(
          WELLNESS_SOCKET_EVENTS.NOTIFICATION,
          buildWellnessNotification(
            escalation,
            options.notificationTitle,
            options.notificationMessage
          )
        );
    }
  }

  if (options.notificationTitle && options.notificationMessage) {
    ioInstance
      .to(roleRoom("admin"))
      .emit(
        WELLNESS_SOCKET_EVENTS.NOTIFICATION,
        buildWellnessNotification(
          escalation,
          options.notificationTitle,
          options.notificationMessage
        )
      );
  }
}

function buildCommunityNotification(
  entityType: CommunitySocketNotification["entityType"],
  entityId: string,
  title: string,
  message: string
): CommunitySocketNotification {
  return {
    title,
    message,
    entityType,
    entityId,
    createdAt: new Date().toISOString(),
  };
}

export function emitServiceCreated(service: AssistanceServiceRequest): void {
  if (!ioInstance) return;
  ioInstance
    .to(roleRoom("admin"))
    .emit(COMMUNITY_SOCKET_EVENTS.SERVICE_CREATED, service);
  ioInstance
    .to(roleRoom("admin"))
    .emit(
      COMMUNITY_SOCKET_EVENTS.COMMUNITY_NOTIFICATION,
      buildCommunityNotification(
        "service",
        service.id,
        `New Service Request: ${service.requestCode}`,
        `${service.senior.name} requested ${service.title}.`
      )
    );
  ioInstance
    .to(userRoom(service.senior.id))
    .emit(COMMUNITY_SOCKET_EVENTS.SERVICE_CREATED, service);
}

export function emitServiceAssigned(
  service: AssistanceServiceRequest,
  previousAssigneeId?: string | null
): void {
  if (!ioInstance) return;
  ioInstance
    .to(roleRoom("admin"))
    .emit(COMMUNITY_SOCKET_EVENTS.SERVICE_ASSIGNED, service);
  ioInstance
    .to(userRoom(service.senior.id))
    .emit(COMMUNITY_SOCKET_EVENTS.SERVICE_ASSIGNED, service);

  if (service.assignedTo?.id) {
    ioInstance
      .to(userRoom(service.assignedTo.id))
      .emit(COMMUNITY_SOCKET_EVENTS.SERVICE_ASSIGNED, service);
    ioInstance
      .to(userRoom(service.assignedTo.id))
      .emit(
        COMMUNITY_SOCKET_EVENTS.COMMUNITY_NOTIFICATION,
        buildCommunityNotification(
          "service",
          service.id,
          `New Service Assignment: ${service.requestCode}`,
          `You have been assigned to assist ${service.senior.name}.`
        )
      );
  }

  if (previousAssigneeId && previousAssigneeId !== service.assignedTo?.id) {
    ioInstance
      .to(userRoom(previousAssigneeId))
      .emit(COMMUNITY_SOCKET_EVENTS.SERVICE_UPDATED, service);
  }
}

export function emitServiceUpdated(
  service: AssistanceServiceRequest,
  previousAssigneeId?: string | null
): void {
  if (!ioInstance) return;
  const rooms = new Set<string>([
    roleRoom("admin"),
    userRoom(service.senior.id),
  ]);
  if (service.assignedTo?.id) rooms.add(userRoom(service.assignedTo.id));
  if (previousAssigneeId) rooms.add(userRoom(previousAssigneeId));

  for (const room of rooms) {
    ioInstance.to(room).emit(COMMUNITY_SOCKET_EVENTS.SERVICE_UPDATED, service);
  }
}

export function emitVolunteerApprovalUpdated(profile: VolunteerProfile): void {
  if (!ioInstance) return;
  ioInstance
    .to(roleRoom("admin"))
    .emit(COMMUNITY_SOCKET_EVENTS.VOLUNTEER_APPROVAL_UPDATED, profile);
  ioInstance
    .to(userRoom(profile.user.id))
    .emit(COMMUNITY_SOCKET_EVENTS.VOLUNTEER_APPROVAL_UPDATED, profile);
  ioInstance
    .to(userRoom(profile.user.id))
    .emit(
      COMMUNITY_SOCKET_EVENTS.COMMUNITY_NOTIFICATION,
      buildCommunityNotification(
        "volunteer",
        profile.id,
        "Volunteer Status Updated",
        `Your volunteer approval status is now: ${profile.approvalStatus}.`
      )
    );
}

export function emitSafetyReportCreated(report: SafetyReport): void {
  if (!ioInstance) return;
  // Restricted: ONLY notify administrators, NEVER ordinary volunteers or personnel.
  ioInstance
    .to(roleRoom("admin"))
    .emit(COMMUNITY_SOCKET_EVENTS.SAFETY_REPORT_CREATED, report);
  ioInstance
    .to(roleRoom("admin"))
    .emit(
      COMMUNITY_SOCKET_EVENTS.COMMUNITY_NOTIFICATION,
      buildCommunityNotification(
        "safety_report",
        report.id,
        `Confidential Safety Report: ${report.reportCode}`,
        `A confidential ${report.category.replace("_", " ")} report was submitted.`
      )
    );
}

export function emitSafetyReportUpdated(
  adminReport: SafetyReport,
  seniorSafeReport: SafetyReport
): void {
  if (!ioInstance) return;
  ioInstance
    .to(roleRoom("admin"))
    .emit(COMMUNITY_SOCKET_EVENTS.SAFETY_REPORT_UPDATED, adminReport);

  if (adminReport.assignedInvestigator?.id) {
    ioInstance
      .to(userRoom(adminReport.assignedInvestigator.id))
      .emit(COMMUNITY_SOCKET_EVENTS.SAFETY_REPORT_UPDATED, adminReport);
  }

  ioInstance
    .to(userRoom(adminReport.senior.id))
    .emit(COMMUNITY_SOCKET_EVENTS.SAFETY_REPORT_UPDATED, seniorSafeReport);
}

export function emitAppNotification(notification: AppNotification): void {
  if (!ioInstance) return;
  ioInstance
    .to(userRoom(notification.recipientId))
    .emit(NOTIFICATION_SOCKET_EVENTS.NEW, notification);
}
