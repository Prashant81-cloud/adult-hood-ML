import { Router } from "express";
import {
  updateVolunteerProfileSchema,
  volunteerApprovalSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  getMyVolunteerProfileHandler,
  listVolunteersHandler,
  updateMyVolunteerProfileHandler,
  updateVolunteerApprovalHandler,
} from "./volunteer.controller.js";

const volunteerRouter = Router();

volunteerRouter.use(authenticate);

volunteerRouter.get(
  "/me",
  authorizeRoles("volunteer"),
  getMyVolunteerProfileHandler
);
volunteerRouter.put(
  "/me",
  authorizeRoles("volunteer"),
  validateBody(updateVolunteerProfileSchema),
  updateMyVolunteerProfileHandler
);

volunteerRouter.get("/", authorizeRoles("admin"), listVolunteersHandler);
volunteerRouter.patch(
  "/:userId/approval",
  authorizeRoles("admin"),
  validateBody(volunteerApprovalSchema),
  updateVolunteerApprovalHandler
);

export default volunteerRouter;
