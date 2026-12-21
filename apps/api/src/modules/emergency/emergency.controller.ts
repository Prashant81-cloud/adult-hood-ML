import type { NextFunction, Request, Response } from "express";
import type {
  ApiSuccessResponse,
  AssignEmergencyInput,
  CreateEmergencyInput,
  EmergencyAdminStatusInput,
  EmergencyDetailData,
  EmergencyListData,
  EmergencyPersonnelProgressInput,
  EmergencyPersonnelRespondInput,
  EmergencySeniorCancelInput,
} from "@adulthood/shared";
import {
  assignEmergency,
  cancelEmergencyBySenior,
  createEmergency,
  getEmergencyById,
  listEmergencies,
  respondToEmergencyAssignment,
  updateEmergencyAdminStatus,
  updateEmergencyPersonnelStatus,
} from "./emergency.service.js";
import { parseEmergencyFilterQuery } from "./emergency.validation.js";

export async function createEmergencyHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const emergency = await createEmergency(
      req.body as CreateEmergencyInput,
      req.user!
    );
    const payload: ApiSuccessResponse<EmergencyDetailData> = {
      success: true,
      message: "SOS alert triggered",
      data: { emergency },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listEmergenciesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filters = parseEmergencyFilterQuery(
      req.query as Record<string, unknown>
    );
    const data = await listEmergencies(req.user!, filters);
    const payload: ApiSuccessResponse<EmergencyListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getEmergencyByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const emergency = await getEmergencyById(
      String(req.params.id),
      req.user!
    );
    const payload: ApiSuccessResponse<EmergencyDetailData> = {
      success: true,
      data: { emergency },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assignEmergencyHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const emergency = await assignEmergency(
      String(req.params.id),
      req.body as AssignEmergencyInput,
      req.user!
    );
    const payload: ApiSuccessResponse<EmergencyDetailData> = {
      success: true,
      message: "Emergency assigned to personnel",
      data: { emergency },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function respondEmergencyHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const emergency = await respondToEmergencyAssignment(
      String(req.params.id),
      req.body as EmergencyPersonnelRespondInput,
      req.user!
    );
    const payload: ApiSuccessResponse<EmergencyDetailData> = {
      success: true,
      message: "Emergency assignment response recorded",
      data: { emergency },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateEmergencyProgressHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const emergency = await updateEmergencyPersonnelStatus(
      String(req.params.id),
      req.body as EmergencyPersonnelProgressInput,
      req.user!
    );
    const payload: ApiSuccessResponse<EmergencyDetailData> = {
      success: true,
      message: "Emergency status updated",
      data: { emergency },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateEmergencyAdminStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const emergency = await updateEmergencyAdminStatus(
      String(req.params.id),
      req.body as EmergencyAdminStatusInput,
      req.user!
    );
    const payload: ApiSuccessResponse<EmergencyDetailData> = {
      success: true,
      message: "Emergency status updated",
      data: { emergency },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function cancelEmergencySeniorHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const emergency = await cancelEmergencyBySenior(
      String(req.params.id),
      req.body as EmergencySeniorCancelInput,
      req.user!
    );
    const payload: ApiSuccessResponse<EmergencyDetailData> = {
      success: true,
      message: "Emergency alert cancelled",
      data: { emergency },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
