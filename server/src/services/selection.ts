import { Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { ApiError } from "../middleware/errors.js";
import { hasCompleteMatching } from "./matching.js";

export interface SelectionOutcome {
  giftNumber: string;
  selectedAt: Date;
  eventCompleted: boolean;
}

/**
 * Accept a participant's gift choice. Runs inside a transaction that locks
 * the event row so simultaneous selections are serialized, then verifies the
 * remaining participants can still all be matched before committing.
 */
export async function chooseGift(
  eventId: string,
  participantId: string,
  giftId: string
): Promise<SelectionOutcome> {
  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize all selections for this event.
      const events = await tx.$queryRaw<{ id: string; status: string }[]>`
        SELECT id, status FROM events WHERE id = ${eventId}::uuid FOR UPDATE
      `;
      const event = events[0];
      if (!event) throw new ApiError(404, "Event not found.");
      if (event.status === "PAUSED") {
        throw new ApiError(409, "The event is paused. Please wait for it to resume.");
      }
      if (event.status !== "ACTIVE") {
        throw new ApiError(409, "The event is not accepting selections right now.");
      }

      const participant = await tx.participant.findFirst({
        where: { id: participantId, eventId },
        include: { gift: true, selection: true }
      });
      if (!participant) throw new ApiError(403, "You are not part of this event.");
      if (participant.selection) {
        throw new ApiError(409, "You have already selected a gift.");
      }

      const gift = await tx.gift.findFirst({
        where: { id: giftId, eventId },
        include: { selection: true }
      });
      if (!gift || gift.selection) {
        throw new ApiError(409, "This box is no longer available. Please pick another.");
      }
      if (gift.ownerParticipantId === participantId) {
        throw new ApiError(409, "You cannot select the gift you brought. Pick another box.");
      }

      // Participants still needing a gift AFTER this proposed selection.
      const remainingParticipants = await tx.participant.findMany({
        where: {
          eventId,
          id: { not: participantId },
          selection: { is: null }
        },
        include: { gift: true }
      });

      // Gifts still free AFTER this proposed selection.
      const taken = await tx.selection.findMany({
        where: { eventId },
        select: { giftId: true }
      });
      const takenIds = new Set(taken.map((t) => t.giftId));
      takenIds.add(giftId);
      const remainingGifts = await tx.gift.findMany({
        where: { eventId, id: { notIn: [...takenIds] } },
        select: { id: true }
      });

      const canStillComplete = hasCompleteMatching(
        remainingParticipants.map((p) => ({
          id: p.id,
          ownGiftId: p.gift?.id ?? null
        })),
        remainingGifts.map((g) => g.id)
      );
      if (!canStillComplete) {
        throw new ApiError(
          409,
          "That choice would leave someone without a valid gift. Please choose another box."
        );
      }

      const selection = await tx.selection.create({
        data: { eventId, participantId, giftId },
        include: { gift: true }
      });

      // Mark the event COMPLETED when everyone has selected.
      const selectionCount = await tx.selection.count({ where: { eventId } });
      const participantCount = await tx.participant.count({ where: { eventId } });
      const eventCompleted = selectionCount >= participantCount;
      if (eventCompleted) {
        await tx.event.update({ where: { id: eventId }, data: { status: "COMPLETED" } });
      }

      return {
        giftNumber: selection.gift.giftNumber,
        selectedAt: selection.selectedAt,
        eventCompleted
      };
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // Unique constraint: another transaction won the race for this gift
      // (or the participant double-submitted).
      throw new ApiError(409, "This box is no longer available. Please pick another.");
    }
    throw err;
  }
}
