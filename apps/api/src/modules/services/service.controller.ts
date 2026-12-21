import type { NextFunction, Request, Response } from "express";
import {
  serviceStatusSchema,
  serviceTypeSchema,
  type ApiSuccessResponse,
  type AssignServiceRequestInput,
  type AssistanceServiceRequest,
  type CreateServiceRequestInput,
  type RespondServiceAssignmentInput,
  type ServiceStatus,
  type ServiceType,
  type UpdateServiceProgressInput,
} from "@adulthood/shared";
import {
  assignServiceRequest,
  cancelServiceRequest,
  createServiceRequest,
  getServiceRequestById,
  listServiceRequests,
  respondToServiceAssignment,
  updateServiceProgress,
} from "./service.service.js";

export async function createServiceRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const service = await createServiceRequest(
      req.body as CreateServiceRequestInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ service: AssistanceServiceRequest }> = {
      success: true,
      message: "Assistance service request submitted",
      data: { service },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listServiceRequestsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let status: ServiceStatus | undefined;
    let serviceType: ServiceType | undefined;

    if (typeof req.query.status === "string") {
      const parsed = serviceStatusSchema.safeParse(req.query.status);
      if (parsed.success) status = parsed.data;
    }
    if (typeof req.query.serviceType === "string") {
      const parsed = serviceTypeSchema.safeParse(req.query.serviceType);
      if (parsed.success) serviceType = parsed.data;
    }

    const services = await listServiceRequests(req.user!, {
      status,
      serviceType,
    });
    const payload: ApiSuccessResponse<{ services: AssistanceServiceRequest[] }> =
      {
        success: true,
        data: { services },
      };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getServiceRequestByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const service = await getServiceRequestById(
      String(req.params.id),
      req.user!
    );
    const payload: ApiSuccessResponse<{ service: AssistanceServiceRequest }> = {
      success: true,
      data: { service },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assignServiceRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const service = await assignServiceRequest(
      String(req.params.id),
      req.body as AssignServiceRequestInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ service: AssistanceServiceRequest }> = {
      success: true,
      message: "Service request assigned",
      data: { service },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function respondServiceAssignmentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const service = await respondToServiceAssignment(
      String(req.params.id),
      req.body as RespondServiceAssignmentInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ service: AssistanceServiceRequest }> = {
      success: true,
      message: "Service assignment response recorded",
      data: { service },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateServiceProgressHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const service = await updateServiceProgress(
      String(req.params.id),
      req.body as UpdateServiceProgressInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ service: AssistanceServiceRequest }> = {
      success: true,
      message: "Service progress updated",
      data: { service },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function cancelServiceRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const service = await cancelServiceRequest(
      String(req.params.id),
      req.user!
    );
    const payload: ApiSuccessResponse<{ service: AssistanceServiceRequest }> = {
      success: true,
      message: "Service request cancelled",
      data: { service },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
