import bcrypt from "bcryptjs";
import { prisma } from "../src/db.js";

export const ADMIN = { username: "admin", password: "test-password" };

export async function resetDb() {
  await prisma.$executeRaw`TRUNCATE audit_logs, selections, gifts, participants, departments, events, admin_users CASCADE`;
  await prisma.adminUser.create({
    data: { username: ADMIN.username, passwordHash: await bcrypt.hash(ADMIN.password, 10) }
  });
}

export interface Seeded {
  eventId: string;
  participantIds: string[];
  giftIds: string[];
  emails: string[];
}

/**
 * Seed one event with `count` EMAIL participants named Person 1..N,
 * emails personN@example.edu, gifts G-NN.
 */
export async function seedEvent(count: number, status: "DRAFT" | "ACTIVE" = "DRAFT"): Promise<Seeded> {
  const event = await prisma.event.create({
    data: { name: "Test Event", status }
  });
  const dept = await prisma.department.create({
    data: { eventId: event.id, name: "Testing", normalizedName: "testing" }
  });
  const participantIds: string[] = [];
  const giftIds: string[] = [];
  const emails: string[] = [];
  for (let i = 0; i < count; i++) {
    const email = `person${i + 1}@example.edu`;
    const p = await prisma.participant.create({
      data: {
        eventId: event.id,
        departmentId: dept.id,
        name: `Person ${i + 1}`,
        normalizedName: `person ${i + 1}`,
        verificationMethod: "EMAIL",
        email
      }
    });
    const g = await prisma.gift.create({
      data: {
        eventId: event.id,
        giftNumber: `G-${String(i + 1).padStart(2, "0")}`,
        ownerParticipantId: p.id
      }
    });
    participantIds.push(p.id);
    giftIds.push(g.id);
    emails.push(email);
  }
  return { eventId: event.id, participantIds, giftIds, emails };
}
