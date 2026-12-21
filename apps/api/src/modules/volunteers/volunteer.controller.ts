import type { NextFunction, Request, Response } from "express";
import {
  volunteerApprovalStatusSchema,
  type ApiSuccessResponse,
  type UpdateVolunteerProfileInput,
  type VolunteerApprovalInput,
  type VolunteerApprovalStatus,
  type VolunteerProfile,
} from "@adulthood/shared";
import {
  getMyVolunteerProfile,
  listVolunteersForAdmin,
  updateMyVolunteerProfile,
  updateVolunteerApproval,
} from "./volunteer.service.js";

export async function getMyVolunteerProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const profile = await getMyVolunteerProfile(req.user!);
    const payload: ApiSuccessResponse<{ profile: VolunteerProfile }> = {
      success: true,
      data: { profile },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateMyVolunteerProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const profile = await updateMyVolunteerProfile(
      req.user!,
      req.body as UpdateVolunteerProfileInput
    );
    const payload: ApiSuccessResponse<{ profile: VolunteerProfile }> = {
      success: true,
      message: "Volunteer profile saved",
      data: { profile },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listVolunteersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let approvalStatus: VolunteerApprovalStatus | undefined;
    if (typeof req.query.approvalStatus === "string") {
      const parsed = volunteerApprovalStatusSchema.safeParse(
        req.query.approvalStatus
      );
      if (parsed.success) {
        approvalStatus = parsed.data;
      }
    }
    const availableOnly = req.query.availableOnly === "true";

    const volunteers = await listVolunteersForAdmin({
      approvalStatus,
      availableOnly,
    });
    const payload: ApiSuccessResponse<{ volunteers: VolunteerProfile[] }> = {
      success: true,
      data: { volunteers },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateVolunteerApprovalHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const profile = await updateVolunteerApproval(
      String(req.params.userId),
      req.body as VolunteerApprovalInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ profile: VolunteerProfile }> = {
      success: true,
      message: "Volunteer approval status updated",
      data: { profile },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
