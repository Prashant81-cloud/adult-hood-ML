import { Router } from "express";
import { changePasswordSchema, loginSchema } from "@adulthood/shared";
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
  socketTokenHandler,
} from "../controllers/auth.controller.js";
import {
  authenticate,
  authenticateAllowPasswordChange,
} from "../middlewares/auth.js";
import { validateBody } from "../middlewares/validate.js";

const authRouter = Router();

authRouter.post("/login", validateBody(loginSchema), loginHandler);
authRouter.post("/refresh", refreshHandler);
authRouter.post("/logout", logoutHandler);
authRouter.get("/me", authenticateAllowPasswordChange, meHandler);
authRouter.get("/socket-token", authenticate, socketTokenHandler);
authRouter.post(
  "/change-password",
  authenticateAllowPasswordChange,
  validateBody(changePasswordSchema),
  changePasswordHandler
);

export default authRouter;
