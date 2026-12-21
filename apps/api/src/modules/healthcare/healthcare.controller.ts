import type { NextFunction, Request, Response } from "express";
import {
  healthcareProvidersQuerySchema,
  healthcareRequestsQuerySchema,
  type ApiSuccessResponse,
  type AssignHealthcareRequestInput,
  type CreateHealthcareProviderInput,
  type CreateHealthcareRequestInput,
  type HealthcareProviderDetailData,
  type HealthcareProvidersListData,
  type HealthcareRequestDetailData,
  type HealthcareRequestsListData,
  type UpdateHealthcareProviderInput,
  type UpdateHealthcareRequestStatusInput,
  type UploadPrescriptionInput,
} from "@adulthood/shared";
import { AppError } from "../../utils/errors.js";
import {
  assignHealthcareRequest,
  createHealthcareProvider,
  createHealthcareRequest,
  getProtectedPrescriptionFile,
  listHealthcareProviders,
  listHealthcareRequests,
  updateHealthcareProvider,
  updateHealthcareRequestStatus,
  uploadPrescriptionDocument,
} from "./healthcare.service.js";

export async function listHealthcareProvidersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of [
      "providerType",
      "city",
      "search",
      "lat",
      "lng",
      "includeAll",
    ]) {
      const value = req.query[key];
      if (typeof value === "string" && value.trim().length > 0) {
        raw[key] = value.trim();
      }
    }
    const parsed = healthcareProvidersQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "Invalid provider query parameters", "VALIDATION_ERROR");
    }

    const data = await listHealthcareProviders(req.user!, parsed.data);
    const payload: ApiSuccessResponse<HealthcareProvidersListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function createHealthcareProviderHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await createHealthcareProvider(
      req.user!,
      req.body as CreateHealthcareProviderInput
    );
    const payload: ApiSuccessResponse<HealthcareProviderDetailData> = {
      success: true,
      message: "Healthcare provider added (pending approval & verification)",
      data,
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateHealthcareProviderHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateHealthcareProvider(
      req.user!,
      String(req.params.id),
      req.body as UpdateHealthcareProviderInput
    );
    const payload: ApiSuccessResponse<HealthcareProviderDetailData> = {
      success: true,
      message: "Healthcare provider updated",
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function createHealthcareRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await createHealthcareRequest(
      req.user!,
      req.body as CreateHealthcareRequestInput
    );
    const payload: ApiSuccessResponse<HealthcareRequestDetailData> = {
      success: true,
      message: "Healthcare assistance request submitted",
      data,
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listHealthcareRequestsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of ["requestKind", "status"]) {
      const value = req.query[key];
      if (typeof value === "string" && value.trim().length > 0) {
        raw[key] = value.trim();
      }
    }
    const parsed = healthcareRequestsQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "Invalid request query parameters", "VALIDATION_ERROR");
    }

    const data = await listHealthcareRequests(req.user!, parsed.data);
    const payload: ApiSuccessResponse<HealthcareRequestsListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function uploadPrescriptionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await uploadPrescriptionDocument(
      req.user!,
      String(req.params.id),
      req.body as UploadPrescriptionInput
    );
    const payload: ApiSuccessResponse<HealthcareRequestDetailData> = {
      success: true,
      message: "Prescription document attached securely",
      data,
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function downloadPrescriptionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const file = await getProtectedPrescriptionFile(
      req.user!,
      String(req.params.requestId),
      String(req.params.docId)
    );
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Length", String(file.sizeBytes));
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${file.fileName}"`
    );
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(file.buffer);
  } catch (error) {
    next(error);
  }
}

export async function assignHealthcareRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await assignHealthcareRequest(
      req.user!,
      String(req.params.id),
      req.body as AssignHealthcareRequestInput
    );
    const payload: ApiSuccessResponse<HealthcareRequestDetailData> = {
      success: true,
      message: "Healthcare request assignment saved",
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateHealthcareRequestStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateHealthcareRequestStatus(
      req.user!,
      String(req.params.id),
      req.body as UpdateHealthcareRequestStatusInput
    );
    const payload: ApiSuccessResponse<HealthcareRequestDetailData> = {
      success: true,
      message: "Healthcare request status updated",
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
