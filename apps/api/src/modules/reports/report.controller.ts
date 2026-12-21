import type { NextFunction, Request, Response } from "express";
import type {
  ApiSuccessResponse,
  CreateSafetyReportInput,
  InvestigateSafetyReportInput,
  SafetyReport,
} from "@adulthood/shared";
import {
  createSafetyReport,
  getSafetyReportById,
  investigateSafetyReport,
  listSafetyReports,
} from "./report.service.js";

export async function createSafetyReportHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await createSafetyReport(
      req.body as CreateSafetyReportInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ report: SafetyReport }> = {
      success: true,
      message: "Confidential safety report submitted",
      data: { report },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listSafetyReportsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reports = await listSafetyReports(req.user!);
    const payload: ApiSuccessResponse<{ reports: SafetyReport[] }> = {
      success: true,
      data: { reports },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getSafetyReportByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await getSafetyReportById(
      String(req.params.id),
      req.user!
    );
    const payload: ApiSuccessResponse<{ report: SafetyReport }> = {
      success: true,
      data: { report },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function investigateSafetyReportHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await investigateSafetyReport(
      String(req.params.id),
      req.body as InvestigateSafetyReportInput,
      req.user!
    );
    const payload: ApiSuccessResponse<{ report: SafetyReport }> = {
      success: true,
      message: "Safety report investigation updated",
      data: { report },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
