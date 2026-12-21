import type { NextFunction, Request, Response } from "express";
import type {
  AdminStatusUpdateInput,
  ApiSuccessResponse,
  AssignGrievanceInput,
  CreateGrievanceInput,
  GrievanceDetailData,
  GrievanceListData,
  PersonnelListData,
  PersonnelProgressInput,
  PersonnelResponseInput,
} from "@adulthood/shared";
import {
  assignGrievance,
  createGrievance,
  getGrievanceById,
  getGrievanceByTrackingId,
  listActivePersonnel,
  listGrievances,
  respondToAssignment,
  updateAdminGrievanceStatus,
  updatePersonnelProgress,
} from "./grievance.service.js";
import { parseGrievanceFilterQuery } from "./grievance.validation.js";

export async function createGrievanceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const grievance = await createGrievance(
      req.body as CreateGrievanceInput,
      req.user!
    );
    const payload: ApiSuccessResponse<GrievanceDetailData> = {
      success: true,
      message: "Grievance submitted successfully",
      data: { grievance },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listGrievancesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filters = parseGrievanceFilterQuery(
      req.query as Record<string, unknown>
    );
    const data = await listGrievances(req.user!, filters);
    const payload: ApiSuccessResponse<GrievanceListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getGrievanceByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const grievance = await getGrievanceById(
      String(req.params.id),
      req.user!
    );
    const payload: ApiSuccessResponse<GrievanceDetailData> = {
      success: true,
      data: { grievance },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function trackGrievanceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const grievance = await getGrievanceByTrackingId(
      String(req.params.trackingId),
      req.user!
    );
    const payload: ApiSuccessResponse<GrievanceDetailData> = {
      success: true,
      data: { grievance },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listPersonnelHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const personnel = await listActivePersonnel();
    const payload: ApiSuccessResponse<PersonnelListData> = {
      success: true,
      data: { personnel },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assignGrievanceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const grievance = await assignGrievance(
      String(req.params.id),
      req.body as AssignGrievanceInput,
      req.user!
    );
    const payload: ApiSuccessResponse<GrievanceDetailData> = {
      success: true,
      message: "Grievance assigned successfully",
      data: { grievance },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function respondAssignmentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const grievance = await respondToAssignment(
      String(req.params.id),
      req.body as PersonnelResponseInput,
      req.user!
    );
    const payload: ApiSuccessResponse<GrievanceDetailData> = {
      success: true,
      message: "Assignment response recorded",
      data: { grievance },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateProgressHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const grievance = await updatePersonnelProgress(
      String(req.params.id),
      req.body as PersonnelProgressInput,
      req.user!
    );
    const payload: ApiSuccessResponse<GrievanceDetailData> = {
      success: true,
      message: "Progress updated",
      data: { grievance },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateAdminStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const grievance = await updateAdminGrievanceStatus(
      String(req.params.id),
      req.body as AdminStatusUpdateInput,
      req.user!
    );
    const payload: ApiSuccessResponse<GrievanceDetailData> = {
      success: true,
      message: "Grievance status updated",
      data: { grievance },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
