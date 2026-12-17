import { Router } from "express";
import { prisma } from "../db.js";
import { getEvent } from "../services/event.js";
import { chooseGift } from "../services/selection.js";
import { normalizeEmail, normalizeMobile } from "../utils/normalize.js";
import { requireParticipant } from "../middleware/auth.js";
import { verifyIpLimiter, verifyParticipantLimiter, selectionLimiter } from "../middleware/rateLimit.js";
import { participantVerifySchema, selectionCreateSchema } from "../validators/schemas.js";
import { ApiError } from "../middleware/errors.js";
import type { GiftAvailability, ParticipantMe } from "@secret-santa/shared";

export const participantRouter = Router();

const GENERIC_FAIL = "The details do not match. Please try again.";
const OPEN_STATUSES = ["ACTIVE", "PAUSED", "COMPLETED"];

function toMe(p: {
  id: string;
  name: string;
  verificationMethod: "EMAIL" | "MOBILE";
  department: { name: string };
  selection: { selectedAt: Date; gift: { giftNumber: string } } | null;
}): ParticipantMe {
  return {
    id: p.id,
    name: p.name,
    departmentName: p.department.name,
    verificationMethod: p.verificationMethod,
    selection: p.selection
      ? { giftNumber: p.selection.gift.giftNumber, selectedAt: p.selection.selectedAt.toISOString() }
      : null
  };
}

participantRouter.post(
  "/participant/verify",
  verifyIpLimiter,
  verifyParticipantLimiter,
  async (req, res, next) => {
    try {
      const { participantId, value } = participantVerifySchema.parse(req.body);
      const event = await getEvent();
      if (!OPEN_STATUSES.includes(event.status)) {
        throw new ApiError(409, "The event is not open for participants right now.");
      }

      const participant = await prisma.participant.findFirst({
        where: { id: participantId, eventId: event.id },
        include: { department: true, selection: { include: { gift: true } } }
      });

      let ok = false;
      if (participant) {
        if (participant.verificationMethod === "EMAIL" && participant.email) {
          ok = normalizeEmail(value) === participant.email;
        } else if (participant.verificationMethod === "MOBILE" && participant.mobile) {
          ok = normalizeMobile(value) === participant.mobile;
        }
      }
      if (!ok) throw new ApiError(401, GENERIC_FAIL);

      // Bind a fresh session to the verified participant.
      await new Promise<void>((resolve, reject) =>
        req.session.regenerate((err) => (err ? reject(err) : resolve()))
      );
      req.session.participantId = participant!.id;
      req.session.participantEventId = event.id;

      res.json(toMe(participant!));
    } catch (e) {
      next(e);
    }
  }
);

participantRouter.get("/participant/me", requireParticipant, async (req, res, next) => {
  try {
    const participant = await prisma.participant.findFirst({
      where: { id: req.session.participantId!, eventId: req.session.participantEventId! },
      include: { department: true, selection: { include: { gift: true } } }
    });
    if (!participant) throw new ApiError(401, "Not authenticated.");
    res.json(toMe(participant));
  } catch (e) {
    next(e);
  }
});

participantRouter.post("/participant/logout", (req, res, next) => {
  try {
    req.session.participantId = undefined;
    req.session.participantEventId = undefined;
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

participantRouter.get("/gifts/availability", requireParticipant, async (req, res, next) => {
  try {
    const eventId = req.session.participantEventId!;
    const [gifts, selections] = await Promise.all([
      prisma.gift.findMany({ where: { eventId }, select: { id: true } }),
      prisma.selection.findMany({ where: { eventId }, select: { giftId: true } })
    ]);
    const taken = new Set(selections.map((s) => s.giftId));
    const body: GiftAvailability = {
      availableGiftIds: gifts.filter((g) => !taken.has(g.id)).map((g) => g.id),
      totalGifts: gifts.length,
      selectedCount: taken.size
    };
    res.json(body);
  } catch (e) {
    next(e);
  }
});

participantRouter.get("/participant/selection", requireParticipant, async (req, res, next) => {
  try {
    const selection = await prisma.selection.findFirst({
      where: { eventId: req.session.participantEventId!, participantId: req.session.participantId! },
      include: { gift: true }
    });
    res.json({
      selection: selection
        ? { giftNumber: selection.gift.giftNumber, selectedAt: selection.selectedAt.toISOString() }
        : null
    });
  } catch (e) {
    next(e);
  }
});

participantRouter.post(
  "/participant/selection",
  requireParticipant,
  selectionLimiter,
  async (req, res, next) => {
    try {
      const { giftId } = selectionCreateSchema.parse(req.body);
      const outcome = await chooseGift(
        req.session.participantEventId!,
        req.session.participantId!,
        giftId
      );
      res.json({
        selection: { giftNumber: outcome.giftNumber, selectedAt: outcome.selectedAt.toISOString() }
      });
    } catch (e) {
      next(e);
    }
  }
);
