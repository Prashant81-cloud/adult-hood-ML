import type { NextFunction, Request, Response } from "express";
import {
  welfareRequestsQuerySchema,
  welfareSchemesQuerySchema,
  type AddWelfareInternalNoteInput,
  type ApiSuccessResponse,
  type AssignWelfareHelperInput,
  type CreateWelfareRequestInput,
  type CreateWelfareSchemeInput,
  type UpdateWelfareRequestStatusInput,
  type UpdateWelfareSchemeInput,
  type UploadWelfareDocumentInput,
  type WelfareHelpersListData,
  type WelfareRequestDetailData,
  type WelfareRequestsListData,
  type WelfareSchemeDetailData,
  type WelfareSchemesListData,
} from "@adulthood/shared";
import { AppError } from "../../utils/errors.js";
import {
  addWelfareInternalNote,
  assignWelfareHelper,
  createWelfareRequest,
  createWelfareScheme,
  getProtectedWelfareDocumentFile,
  getWelfareRequestById,
  getWelfareSchemeById,
  listAssignableWelfareHelpers,
  listWelfareRequests,
  listWelfareSchemes,
  updateWelfareRequestStatus,
  updateWelfareScheme,
  uploadWelfareDocument,
} from "./welfare.service.js";

export async function listWelfareSchemesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of [
      "category",
      "search",
      "state",
      "district",
      "includeInactive",
      "useProfileConsent",
    ]) {
      const value = req.query[key];
      if (typeof value === "string" && value.trim().length > 0) {
        raw[key] = value.trim();
      }
    }

    const parsed = welfareSchemesQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "Invalid scheme filter parameters", "VALIDATION_ERROR");
    }

    const data = await listWelfareSchemes(req.user!, parsed.data);
    const payload: ApiSuccessResponse<WelfareSchemesListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getWelfareSchemeDetailHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const useConsent = req.query.useProfileConsent === "true";
    const scheme = await getWelfareSchemeById(
      req.user!,
      String(req.params.id),
      useConsent
    );
    const payload: ApiSuccessResponse<WelfareSchemeDetailData> = {
      success: true,
      data: { scheme },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function createWelfareSchemeHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scheme = await createWelfareScheme(
      req.user!,
      req.body as CreateWelfareSchemeInput
    );
    const payload: ApiSuccessResponse<WelfareSchemeDetailData> = {
      success: true,
      message: "Welfare scheme created",
      data: { scheme },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateWelfareSchemeHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scheme = await updateWelfareScheme(
      req.user!,
      String(req.params.id),
      req.body as UpdateWelfareSchemeInput
    );
    const payload: ApiSuccessResponse<WelfareSchemeDetailData> = {
      success: true,
      message: "Welfare scheme updated",
      data: { scheme },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listWelfareHelpersHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const helpers = await listAssignableWelfareHelpers();
    const payload: ApiSuccessResponse<WelfareHelpersListData> = {
      success: true,
      data: { helpers },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function createWelfareRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = await createWelfareRequest(
      req.user!,
      req.body as CreateWelfareRequestInput
    );
    const payload: ApiSuccessResponse<WelfareRequestDetailData> = {
      success: true,
      message: "Welfare application assistance request created",
      data: { request },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listWelfareRequestsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of ["status", "category", "pendingDocuments", "search"]) {
      const value = req.query[key];
      if (typeof value === "string" && value.trim().length > 0) {
        raw[key] = value.trim();
      }
    }

    const parsed = welfareRequestsQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "Invalid request filter parameters", "VALIDATION_ERROR");
    }

    const data = await listWelfareRequests(req.user!, parsed.data);
    const payload: ApiSuccessResponse<WelfareRequestsListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getWelfareRequestDetailHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getWelfareRequestById(req.user!, String(req.params.id));
    const payload: ApiSuccessResponse<WelfareRequestDetailData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assignWelfareHelperHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = await assignWelfareHelper(
      req.user!,
      String(req.params.id),
      req.body as AssignWelfareHelperInput
    );
    const payload: ApiSuccessResponse<WelfareRequestDetailData> = {
      success: true,
      message: "Helper assigned successfully",
      data: { request },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateWelfareRequestStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = await updateWelfareRequestStatus(
      req.user!,
      String(req.params.id),
      req.body as UpdateWelfareRequestStatusInput
    );
    const payload: ApiSuccessResponse<WelfareRequestDetailData> = {
      success: true,
      message: "Application status updated",
      data: { request },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function addWelfareInternalNoteHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = await addWelfareInternalNote(
      req.user!,
      String(req.params.id),
      req.body as AddWelfareInternalNoteInput
    );
    const payload: ApiSuccessResponse<WelfareRequestDetailData> = {
      success: true,
      message: "Internal note added",
      data: { request },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function uploadWelfareDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = await uploadWelfareDocument(
      req.user!,
      String(req.params.id),
      req.body as UploadWelfareDocumentInput
    );
    const payload: ApiSuccessResponse<WelfareRequestDetailData> = {
      success: true,
      message: "Supporting document uploaded",
      data: { request },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function downloadWelfareDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const file = await getProtectedWelfareDocumentFile(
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
