import { Router } from "express";
import { prisma } from "../db.js";
import { getEvent } from "../services/event.js";
import { normalizeName } from "../utils/normalize.js";
import { participantSearchSchema } from "../validators/schemas.js";
import { ApiError } from "../middleware/errors.js";
import type { PublicEvent, ParticipantSearchResult } from "@secret-santa/shared";

export const publicRouter = Router();

publicRouter.get("/event/public", async (_req, res, next) => {
  try {
    const event = await getEvent();
    const body: PublicEvent = { name: event.name, status: event.status };
    res.json(body);
  } catch (e) {
    next(e);
  }
});

publicRouter.get("/participants/search", async (req, res, next) => {
  try {
    const { q } = participantSearchSchema.parse(req.query);
    const event = await getEvent();
    if (event.status === "DRAFT" || event.status === "READY" || event.status === "CLOSED") {
      throw new ApiError(409, "The event is not open for participants right now.");
    }

    const needle = normalizeName(q);
    const participants = await prisma.participant.findMany({
      where: {
        eventId: event.id,
        ...(needle ? { normalizedName: { contains: needle } } : {})
      },
      include: { department: true, selection: true },
      orderBy: { name: "asc" },
      take: 25
    });

    const body: ParticipantSearchResult[] = participants.map((p) => ({
      id: p.id,
      name: p.name,
      departmentName: p.department.name,
      verificationMethod: p.verificationMethod,
      alreadySelected: !!p.selection
    }));
    res.json(body);
  } catch (e) {
    next(e);
  }
});
