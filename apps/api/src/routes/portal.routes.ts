import { Router, type Request, type Response } from "express";
import {
  USER_ROLES,
  type ApiSuccessResponse,
  type PortalVerificationData,
  type UserRole,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../middlewares/auth.js";

const portalRouter = Router();

portalRouter.use(authenticate);

function createPortalHandler(portal: UserRole) {
  return (req: Request, res: Response): void => {
    const payload: ApiSuccessResponse<PortalVerificationData> = {
      success: true,
      data: {
        portal,
        user: req.user!,
      },
    };
    res.status(200).json(payload);
  };
}

for (const role of USER_ROLES) {
  portalRouter.get(`/${role}`, authorizeRoles(role), createPortalHandler(role));
}

export default portalRouter;
