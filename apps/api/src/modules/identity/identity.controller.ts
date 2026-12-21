import type { NextFunction, Request, Response } from "express";
import {
  adminIdentitiesQuerySchema,
  type AdminIdentitiesListData,
  type AdminReviewIdentityInput,
  type ApiSuccessResponse,
  type PublicQrVerificationData,
  type SeniorIdentityResponseData,
  type SubmitIdentityVerificationInput,
  type UpdateSeniorIdentityProfileInput,
  type UploadIdentityDocumentInput,
  type UploadIdentityPhotoInput,
} from "@adulthood/shared";
import { AppError } from "../../utils/errors.js";
import {
  deleteMyIdentityDocument,
  getAdminIdentityById,
  getMySeniorIdentity,
  getProtectedIdentityDocumentFile,
  listAdminSeniorIdentities,
  reviewSeniorIdentityByAdmin,
  revokeSeniorQrToken,
  rotateSeniorQrToken,
  submitMyIdentityForVerification,
  updateMyIdentityPhoto,
  updateMyIdentityProfile,
  uploadMyIdentityDocument,
  verifyPublicQrToken,
} from "./identity.service.js";

export async function getMyIdentityHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await getMySeniorIdentity(req.user!.id);
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateMyIdentityProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await updateMyIdentityProfile(
      req.user!.id,
      req.body as UpdateSeniorIdentityProfileInput
    );
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "Identity profile updated",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateMyIdentityPhotoHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { photoDataUrl } = req.body as UploadIdentityPhotoInput;
    const identity = await updateMyIdentityPhoto(req.user!.id, photoDataUrl);
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: photoDataUrl ? "Profile photograph saved" : "Photograph removed",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function uploadMyIdentityDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await uploadMyIdentityDocument(
      req.user!.id,
      req.body as UploadIdentityDocumentInput
    );
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "Supporting document uploaded",
      data: { identity },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function deleteMyIdentityDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await deleteMyIdentityDocument(
      req.user!.id,
      String(req.params.docId)
    );
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "Document removed",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function submitMyIdentityHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await submitMyIdentityForVerification(
      req.user!.id,
      req.body as SubmitIdentityVerificationInput
    );
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "Identity submitted for administrator review",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function rotateMyQrTokenHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await rotateSeniorQrToken(req.user!);
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "New QR verification token issued",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function revokeMyQrTokenHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await revokeSeniorQrToken(req.user!);
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "QR verification token revoked",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function verifyPublicQrHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await verifyPublicQrToken(String(req.params.token ?? ""));
    const payload: ApiSuccessResponse<PublicQrVerificationData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listAdminIdentitiesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of ["status", "search"]) {
      const value = req.query[key];
      if (typeof value === "string" && value.trim().length > 0) {
        raw[key] = value.trim();
      }
    }

    const parsed = adminIdentitiesQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "Invalid identity filter parameters",
        "VALIDATION_ERROR"
      );
    }

    const data = await listAdminSeniorIdentities(parsed.data);
    const payload: ApiSuccessResponse<AdminIdentitiesListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getAdminIdentityDetailHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await getAdminIdentityById(String(req.params.id));
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function reviewAdminIdentityHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await reviewSeniorIdentityByAdmin(
      req.user!,
      String(req.params.id),
      req.body as AdminReviewIdentityInput
    );
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "Identity verification decision recorded",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function rotateAdminIdentityQrHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await rotateSeniorQrToken(
      req.user!,
      String(req.params.id)
    );
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "QR verification token rotated",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function revokeAdminIdentityQrHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await revokeSeniorQrToken(
      req.user!,
      String(req.params.id)
    );
    const payload: ApiSuccessResponse<SeniorIdentityResponseData> = {
      success: true,
      message: "QR verification token revoked",
      data: { identity },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function downloadIdentityDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const file = await getProtectedIdentityDocumentFile(
      req.user!,
      String(req.params.identityId),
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
