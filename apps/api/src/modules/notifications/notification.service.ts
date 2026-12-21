import type {
  AppNotification,
  NotificationCategory,
  NotificationListData,
  UserRole,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import { emitAppNotification } from "../../realtime/socket.js";
import { AppError } from "../../utils/errors.js";
import { assertValidObjectId } from "../../utils/mongoose.js";
import { isOptionalNotificationPermitted } from "../privacy/privacy.service.js";
import {
  NotificationModel,
  type NotificationDocument,
} from "./notification.model.js";

function toNotificationDto(doc: NotificationDocument): AppNotification {
  return {
    id: doc._id.toString(),
    recipientId: doc.recipient.toString(),
    category: doc.category,
    title: doc.title,
    message: doc.message,
    linkPath: doc.linkPath,
    entityId: doc.entityId,
    read: doc.read,
    readAt: doc.readAt ? doc.readAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function createNotificationForUser(params: {
  recipientId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  linkPath: string;
  entityId: string;
}): Promise<AppNotification> {
  const isCriticalCategory =
    params.category === "emergency" ||
    params.category === "safety_report" ||
    params.category === "wellness";

  if (!isCriticalCategory) {
    const allowed = await isOptionalNotificationPermitted(params.recipientId);
    if (!allowed) {
      return {
        id: "suppressed-by-consent",
        recipientId: params.recipientId,
        category: params.category,
        title: params.title,
        message: params.message,
        linkPath: params.linkPath,
        entityId: params.entityId,
        read: true,
        readAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
    }
  }

  const doc = await NotificationModel.create({
    recipient: params.recipientId,
    category: params.category,
    title: params.title,
    message: params.message,
    linkPath: params.linkPath,
    entityId: params.entityId,
    read: false,
  });

  const dto = toNotificationDto(doc);
  emitAppNotification(dto);
  return dto;
}

export async function createNotificationsForRole(params: {
  role: UserRole;
  category: NotificationCategory;
  title: string;
  message: string;
  linkPath: string;
  entityId: string;
}): Promise<void> {
  const recipients = await User.find({
    role: params.role,
    status: "active",
  }).select("_id");

  if (recipients.length === 0) return;

  const docs = await NotificationModel.insertMany(
    recipients.map((user) => ({
      recipient: user._id,
      category: params.category,
      title: params.title,
      message: params.message,
      linkPath: params.linkPath,
      entityId: params.entityId,
      read: false,
    }))
  );

  for (const doc of docs) {
    emitAppNotification(toNotificationDto(doc));
  }
}

export async function listUserNotifications(
  userId: string,
  options: { unreadOnly?: boolean; limit?: number } = {}
): Promise<NotificationListData> {
  const limit = Math.min(Math.max(options.limit ?? 30, 1), 100);
  const query: Record<string, unknown> = { recipient: userId };
  if (options.unreadOnly) {
    query.read = false;
  }

  const [docs, unreadCount, total] = await Promise.all([
    NotificationModel.find(query).sort({ createdAt: -1 }).limit(limit),
    NotificationModel.countDocuments({ recipient: userId, read: false }),
    NotificationModel.countDocuments({ recipient: userId }),
  ]);

  return {
    notifications: docs.map(toNotificationDto),
    unreadCount,
    total,
  };
}

export async function markNotificationRead(
  notificationId: string,
  userId: string
): Promise<AppNotification> {
  assertValidObjectId(notificationId, "notification ID");
  const doc = await NotificationModel.findById(notificationId);
  if (!doc) {
    throw new AppError(404, "Notification not found", "NOT_FOUND");
  }
  if (doc.recipient.toString() !== userId) {
    throw new AppError(
      403,
      "You can only update your own notifications",
      "FORBIDDEN"
    );
  }

  if (!doc.read) {
    doc.read = true;
    doc.readAt = new Date();
    await doc.save();
  }

  return toNotificationDto(doc);
}

export async function markAllNotificationsRead(
  userId: string
): Promise<{ updatedCount: number }> {
  const result = await NotificationModel.updateMany(
    { recipient: userId, read: false },
    { $set: { read: true, readAt: new Date() } }
  );
  return { updatedCount: result.modifiedCount };
}
