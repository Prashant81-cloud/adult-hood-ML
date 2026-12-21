import type { NextFunction, Request, Response } from "express";
import type {
  ApiSuccessResponse,
  CreateIntegrationConfigInput,
  ExecuteIntegrationActionInput,
  IntegrationConfigData,
  IntegrationDispatchData,
  IntegrationsListData,
  UpdateIntegrationConfigInput,
} from "@adulthood/shared";
import {
  createIntegrationConfig,
  executeIntegrationAction,
  listIntegrationsAndLogs,
  updateIntegrationConfig,
} from "./integration.service.js";

export async function listIntegrationsHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await listIntegrationsAndLogs();
    const payload: ApiSuccessResponse<IntegrationsListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function createIntegrationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const integration = await createIntegrationConfig(
      req.user!,
      req.body as CreateIntegrationConfigInput
    );
    const payload: ApiSuccessResponse<IntegrationConfigData> = {
      success: true,
      message: "Integration configuration created",
      data: { integration },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateIntegrationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const integration = await updateIntegrationConfig(
      req.user!,
      String(req.params.id),
      req.body as UpdateIntegrationConfigInput
    );
    const payload: ApiSuccessResponse<IntegrationConfigData> = {
      success: true,
      message: "Integration configuration updated",
      data: { integration },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function executeIntegrationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await executeIntegrationAction(
      req.user!,
      String(req.params.id),
      req.body as ExecuteIntegrationActionInput
    );
    const payload: ApiSuccessResponse<IntegrationDispatchData> = {
      success: true,
      message: data.outcome.message,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
