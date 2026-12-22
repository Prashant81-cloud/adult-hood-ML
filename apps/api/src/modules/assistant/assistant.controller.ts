import type { NextFunction, Request, Response } from "express";
import type {
  ApiSuccessResponse,
  AssistantConfirmRequest,
  AssistantConfirmResponseData,
  AssistantTranscribeRequest,
  AssistantTranscribeResponseData,
  AssistantTranslateRequest,
  AssistantTranslateResponseData,
  AssistantTtsRequest,
  AssistantTtsResponseData,
  AssistantTurnRequest,
  AssistantTurnResponseData,
} from "@adulthood/shared";
import {
  confirmAssistantGrievance,
  processAssistantTurn,
  synthesizeAssistantSpeech,
  transcribeAssistantAudio,
  translateAssistantTexts,
} from "./assistant.service.js";

export async function assistantTurnHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await processAssistantTurn(
      req.body as AssistantTurnRequest,
      req.user!
    );
    const payload: ApiSuccessResponse<AssistantTurnResponseData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assistantConfirmHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await confirmAssistantGrievance(
      req.body as AssistantConfirmRequest,
      req.user!
    );
    const payload: ApiSuccessResponse<AssistantConfirmResponseData> = {
      success: true,
      message: "Grievance confirmed and registered",
      data,
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assistantTranscribeHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await transcribeAssistantAudio(
      req.body as AssistantTranscribeRequest,
      req.user!
    );
    const payload: ApiSuccessResponse<AssistantTranscribeResponseData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assistantTtsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await synthesizeAssistantSpeech(
      req.body as AssistantTtsRequest,
      req.user!
    );
    const payload: ApiSuccessResponse<AssistantTtsResponseData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function assistantTranslateHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await translateAssistantTexts(
      req.body as AssistantTranslateRequest,
      req.user!
    );
    const payload: ApiSuccessResponse<AssistantTranslateResponseData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
