import type { NextFunction, Request, Response } from "express";
import type {
  ApiSuccessResponse,
  AppNotification,
  NotificationListData,
} from "@adulthood/shared";
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notification.service.js";

export async function listNotificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const unreadOnly = req.query.unreadOnly === "true";
    const parsedLimit =
      typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
    const limit =
      parsedLimit && Number.isFinite(parsedLimit) ? parsedLimit : undefined;

    const data = await listUserNotifications(req.user!.id, {
      unreadOnly,
      limit,
    });
    const payload: ApiSuccessResponse<NotificationListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function markNotificationReadHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const notification = await markNotificationRead(
      String(req.params.id),
      req.user!.id
    );
    const payload: ApiSuccessResponse<{ notification: AppNotification }> = {
      success: true,
      data: { notification },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function markAllNotificationsReadHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await markAllNotificationsRead(req.user!.id);
    const payload: ApiSuccessResponse<{ updatedCount: number }> = {
      success: true,
      message: "All notifications marked as read",
      data: result,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
