import { prisma } from "../db.js";
import type { ValidationIssue, ValidationReport } from "@secret-santa/shared";

/**
 * Readiness checks run before the event can move to READY / ACTIVE.
 * Returns a report of actionable issues rather than a bare pass/fail.
 */
export async function validateEvent(eventId: string): Promise<ValidationReport> {
  const issues: ValidationIssue[] = [];

  const [participants, gifts] = await Promise.all([
    prisma.participant.findMany({
      where: { eventId },
      include: { department: true, gift: true }
    }),
    prisma.gift.findMany({ where: { eventId } })
  ]);

  if (participants.length < 2) {
    issues.push({
      code: "TOO_FEW_PARTICIPANTS",
      message: "At least two participants are required."
    });
  }

  const noDept = participants.filter((p) => !p.departmentId);
  if (noDept.length > 0) {
    issues.push({
      code: "MISSING_DEPARTMENT",
      message: `${noDept.length} participant(s) have no department: ${noDept
        .map((p) => p.name)
        .join(", ")}`
    });
  }

  const badMethod = participants.filter(
    (p) =>
      (p.verificationMethod === "EMAIL" && (!p.email || p.mobile)) ||
      (p.verificationMethod === "MOBILE" && (!p.mobile || p.email))
  );
  for (const p of badMethod) {
    issues.push({
      code: "BAD_VERIFICATION",
      message: `${p.name}: verification method is ${p.verificationMethod} but the stored contact value does not match it.`
    });
  }

  const noGift = participants.filter((p) => !p.gift);
  for (const p of noGift) {
    issues.push({
      code: "MISSING_GIFT",
      message: `${p.name} does not own a gift.`
    });
  }

  const orphanGifts = gifts.filter(
    (g) => !participants.some((p) => p.id === g.ownerParticipantId)
  );
  for (const g of orphanGifts) {
    issues.push({
      code: "ORPHAN_GIFT",
      message: `Gift ${g.giftNumber} has no valid owner.`
    });
  }

  const giftNumbers = new Map<string, number>();
  for (const g of gifts) giftNumbers.set(g.giftNumber, (giftNumbers.get(g.giftNumber) ?? 0) + 1);
  for (const [num, count] of giftNumbers) {
    if (count > 1) {
      issues.push({ code: "DUPLICATE_GIFT", message: `Gift number ${num} appears ${count} times.` });
    }
  }

  const emails = new Map<string, string>();
  for (const p of participants) {
    if (!p.email) continue;
    const prev = emails.get(p.email);
    if (prev) {
      issues.push({
        code: "DUPLICATE_EMAIL",
        message: `Email ${p.email} is used by both ${prev} and ${p.name}.`
      });
    } else {
      emails.set(p.email, p.name);
    }
  }

  const mobiles = new Map<string, string>();
  for (const p of participants) {
    if (!p.mobile) continue;
    const prev = mobiles.get(p.mobile);
    if (prev) {
      issues.push({
        code: "DUPLICATE_MOBILE",
        message: `Mobile ${p.mobile} is used by both ${prev} and ${p.name}.`
      });
    } else {
      mobiles.set(p.mobile, p.name);
    }
  }

  if (participants.length !== gifts.length) {
    issues.push({
      code: "COUNT_MISMATCH",
      message: `There are ${participants.length} participants but ${gifts.length} gifts; they must be equal.`
    });
  }

  return { ok: issues.length === 0, issues };
}
