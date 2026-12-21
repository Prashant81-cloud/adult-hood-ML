import type { NextFunction, Request, Response } from "express";
import type {
  AdminPrivacyOverviewData,
  AdminReviewDataSubjectRequestInput,
  ApiSuccessResponse,
  CreateDataSubjectRequestInput,
  DataSubjectRequestDto,
  PrivacyOverviewData,
  RetentionCleanupResult,
  RetentionPolicyDto,
  UpdateConsentsInput,
  UpdateRetentionPolicyInput,
  UserConsentState,
} from "@adulthood/shared";
import { clearAuthCookies } from "../../utils/tokens.js";
import {
  createDataSubjectRequest,
  deleteOwnUploadedDocument,
  exportOwnPersonalData,
  getAdminPrivacyOverview,
  getUserPrivacyOverview,
  processOwnDeletionRequest,
  reviewDataSubjectRequest,
  runRetentionCleanup,
  updateRetentionPolicy,
  updateUserConsents,
} from "./privacy.service.js";

export async function getMyPrivacyHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getUserPrivacyOverview(req.user!);
    const payload: ApiSuccessResponse<PrivacyOverviewData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateMyConsentsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consents = await updateUserConsents(
      req.user!,
      req.body as UpdateConsentsInput
    );
    const payload: ApiSuccessResponse<{ consents: UserConsentState }> = {
      success: true,
      message: "Privacy & consent preferences updated",
      data: { consents },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function exportMyDataHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exportBundle = await exportOwnPersonalData(req.user!);
    const payload: ApiSuccessResponse<Record<string, unknown>> = {
      success: true,
      data: exportBundle,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function createPrivacyRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = await createDataSubjectRequest(
      req.user!,
      req.body as CreateDataSubjectRequestInput
    );
    const payload: ApiSuccessResponse<{ request: DataSubjectRequestDto }> = {
      success: true,
      message: "Privacy request submitted",
      data: { request },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function deleteOwnDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scope = String(req.params.scope) as
      | "identity"
      | "welfare"
      | "prescription";
    const result = await deleteOwnUploadedDocument(
      req.user!,
      scope,
      String(req.params.docId)
    );
    const payload: ApiSuccessResponse<typeof result> = {
      success: true,
      message: "Document deleted",
      data: result,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function processOwnDeletionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await processOwnDeletionRequest(req.user!);
    if (result.outcome === "account_deactivated_and_anonymized") {
      clearAuthCookies(res);
    }
    const payload: ApiSuccessResponse<typeof result> = {
      success: true,
      message:
        result.outcome === "retained_under_legal_hold"
          ? "Account deletion paused due to active legal or safety retention holds"
          : "Account deactivated and optional personal data cleared",
      data: result,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getAdminPrivacyOverviewHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getAdminPrivacyOverview();
    const payload: ApiSuccessResponse<AdminPrivacyOverviewData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateRetentionPolicyHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const retentionPolicy = await updateRetentionPolicy(
      req.user!,
      req.body as UpdateRetentionPolicyInput
    );
    const payload: ApiSuccessResponse<{ retentionPolicy: RetentionPolicyDto }> =
      {
        success: true,
        message: "Data retention policy updated",
        data: { retentionPolicy },
      };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function runRetentionCleanupHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const summary = await runRetentionCleanup(req.user!);
    const payload: ApiSuccessResponse<RetentionCleanupResult> = {
      success: true,
      message: "Retention cleanup completed",
      data: summary,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function reviewDataSubjectRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const request = await reviewDataSubjectRequest(
      req.user!,
      String(req.params.id),
      req.body as AdminReviewDataSubjectRequestInput
    );
    const payload: ApiSuccessResponse<{ request: DataSubjectRequestDto }> = {
      success: true,
      message: "Privacy request updated",
      data: { request },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
