import { Router } from "express";
import {
  adminCreateUserSchema,
  adminResetPasswordSchema,
  adminUpdateUserSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  createAdminUserHandler,
  listAdminAuditLogsHandler,
  listAdminUsersHandler,
  resetUserPasswordHandler,
  updateAdminUserHandler,
} from "./admin-users.controller.js";
import { getAdminDashboardHandler } from "./admin.controller.js";

const adminRouter = Router();

adminRouter.use(authenticate, authorizeRoles("admin"));

adminRouter.get("/dashboard", getAdminDashboardHandler);
adminRouter.get("/users", listAdminUsersHandler);
adminRouter.post(
  "/users",
  validateBody(adminCreateUserSchema),
  createAdminUserHandler
);
adminRouter.patch(
  "/users/:id",
  validateBody(adminUpdateUserSchema),
  updateAdminUserHandler
);
adminRouter.post(
  "/users/:id/reset-password",
  validateBody(adminResetPasswordSchema),
  resetUserPasswordHandler
);
adminRouter.get("/audit-logs", listAdminAuditLogsHandler);

export default adminRouter;
