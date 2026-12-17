import type { NextFunction, Request, Response } from "express";
import { ApiError } from "./errors.js";

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.session.adminId) {
    next(new ApiError(401, "Not authenticated."));
    return;
  }
  next();
}

export async function requireParticipant(req: Request, _res: Response, next: NextFunction): Promise<void> {
  if (!req.session.participantId || !req.session.participantEventId) {
    next(new ApiError(401, "Not authenticated."));
    return;
  }
  next();
}
