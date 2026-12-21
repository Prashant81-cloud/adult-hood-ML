import { Router } from "express";
import { authenticate } from "../../middlewares/auth.js";
import {
  listNotificationsHandler,
  markAllNotificationsReadHandler,
  markNotificationReadHandler,
} from "./notification.controller.js";

const notificationRouter = Router();

notificationRouter.use(authenticate);

notificationRouter.get("/", listNotificationsHandler);
notificationRouter.patch("/read-all", markAllNotificationsReadHandler);
notificationRouter.patch("/:id/read", markNotificationReadHandler);

export default notificationRouter;
