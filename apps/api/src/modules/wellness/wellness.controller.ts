import type { NextFunction, Request, Response } from "express";
import type {
  AdminWellnessMonitoringData,
  ApiSuccessResponse,
  AssignWellnessEscalationInput,
  EvaluateMissedCheckInsInput,
  PersonnelWellnessFollowUpInput,
  SeniorWellnessSummary,
  SubmitWellnessCheckInInput,
  UpdateReminderConfigInput,
  UpdateWellnessEscalationStatusInput,
  WellnessEscalation,
  WellnessEvaluationResultData,
  WellnessReminderConfig,
} from "@adulthood/shared";
import {
  assignWellnessEscalation,
  evaluateMissedCheckIns,
  getAdminWellnessMonitoring,
  getSeniorWellnessSummary,
  listPersonnelWellnessFollowUps,
  submitDailyCheckIn,
  submitPersonnelWellnessFollowUp,
  updateReminderConfig,
  updateWellnessEscalationStatus,
} from "./wellness.service.js";

export async function submitCheckInHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await submitDailyCheckIn(
      req.body as SubmitWellnessCheckInInput,
      req.user!
    );
    const payload: ApiSuccessResponse<SeniorWellnessSummary> = {
      success: true,
      message: "Daily wellness check-in recorded",
      data,
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getMyWellnessHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getSeniorWellnessSummary(req.user!);
    const payload: ApiSuccessResponse<SeniorWellnessSummary> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateMyReminderHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reminderConfig = await updateReminderConfig(
      req.user!.id,
      req.body as UpdateReminderConfigInput
    );
    const payload: ApiSuccessResponse<{
      reminderConfig: WellnessReminderConfig;
    }> = {
      success: true,
      message: "Reminder preferences updated",
      data: { reminderConfig },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function adminUpdateReminderHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reminderConfig = await updateReminderConfig(
      String(req.params.seniorId),
      req.body as UpdateReminderConfigInput
    );
    const payload: ApiSuccessResponse<{
      reminderConfig: WellnessReminderConfig;
    }> = {
      success: true,
      message: "Senior reminder configuration updated",
      data: { reminderConfig },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getAdminMonitoringHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const refDate =
      typeof req.query.referenceDate === "string"
        ? req.query.referenceDate
        : undefined;
    const data = await getAdminWellnessMonitoring(refDate);
    const payload: ApiSuccessResponse<AdminWellnessMonitoringData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function evaluateMissedCheckInsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await evaluateMissedCheckIns(
      req.body as EvaluateMissedCheckInsInput,
      req.user!
    );
    const payload: ApiSuccessResponse<WellnessEvaluationResultData> = {
      success: true,
      message: "Wellness check-in sweep completed",
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assignEscalationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const escalation = await assignWellnessEscalation(
      String(req.params.id),
      req.body as AssignWellnessEscalationInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ escalation: WellnessEscalation }> = {
      success: true,
      message: "Wellness escalation assigned",
      data: { escalation },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateEscalationStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const escalation = await updateWellnessEscalationStatus(
      String(req.params.id),
      req.body as UpdateWellnessEscalationStatusInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ escalation: WellnessEscalation }> = {
      success: true,
      message: "Wellness escalation updated",
      data: { escalation },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listPersonnelFollowUpsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const escalations = await listPersonnelWellnessFollowUps(req.user!);
    const payload: ApiSuccessResponse<{ escalations: WellnessEscalation[] }> = {
      success: true,
      data: { escalations },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function personnelFollowUpHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const escalation = await submitPersonnelWellnessFollowUp(
      String(req.params.id),
      req.body as PersonnelWellnessFollowUpInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ escalation: WellnessEscalation }> = {
      success: true,
      message: "Wellness follow-up recorded",
      data: { escalation },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
