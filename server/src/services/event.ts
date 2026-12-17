import type { Event, EventStatus } from "@prisma/client";
import { prisma } from "../db.js";
import { ApiError } from "../middleware/errors.js";

/** Return the single event for this deployment (v1 supports one event). */
export async function getEvent(): Promise<Event> {
  const event = await prisma.event.findFirst({ orderBy: { createdAt: "asc" } });
  if (!event) throw new ApiError(404, "No event has been configured yet.");
  return event;
}

/** Statuses in which setup data may be edited. */
const EDITABLE: EventStatus[] = ["DRAFT", "READY", "PAUSED"];

export function assertEditable(event: Event): void {
  if (!EDITABLE.includes(event.status)) {
    throw new ApiError(409, "Event data can no longer be changed.");
  }
}

/**
 * After a mutation, a READY event's validation is stale, so drop it back to
 * DRAFT. Other editable statuses are left untouched.
 */
export async function revalidateAfterEdit(event: Event): Promise<void> {
  if (event.status === "READY") {
    await prisma.event.update({ where: { id: event.id }, data: { status: "DRAFT" } });
  }
}

export async function audit(
  eventId: string | null,
  actor: string,
  action: string,
  detail?: string
): Promise<void> {
  await prisma.auditLog.create({
    data: { eventId, actor, action, detail: detail ?? null }
  });
}
