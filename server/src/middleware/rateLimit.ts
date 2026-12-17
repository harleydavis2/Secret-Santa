import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import type { Request } from "express";

const fifteenMinutes = 15 * 60 * 1000;

export const adminLoginLimiter = rateLimit({
  windowMs: fifteenMinutes,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." }
});

// Per-IP safety net so an attacker cannot reset the counter by rotating IDs.
export const verifyIpLimiter = rateLimit({
  windowMs: fifteenMinutes,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." }
});

// Per-participant limit, the real protection for registered contact values.
export const verifyParticipantLimiter = rateLimit({
  windowMs: fifteenMinutes,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) =>
    `${ipKeyGenerator(req.ip ?? "")}:${req.body?.participantId ?? "anon"}`,
  message: { error: "Too many attempts. Please try again later." }
});

export const selectionLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) =>
    `${ipKeyGenerator(req.ip ?? "")}:${req.session.participantId ?? "anon"}`,
  message: { error: "Too many attempts. Please try again later." }
});
