import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEPARTMENTS = ["Computer Science", "Mechanical", "Civil", "ECE", "Administration"];

const NAMES = [
  "Arun Kumar", "Priya S", "Rahul M", "Divya Nair", "Sanjay Patel",
  "Meena Iyer", "Vikram Rao", "Anjali Das", "Kiran Joseph", "Lakshmi V",
  "Suresh Menon", "Fatima Khan", "Deepak Sharma", "Nisha Reddy", "Thomas Mathew"
];

async function main() {
  const username = process.env.ADMIN_USERNAME ?? "admin";
  const password = process.env.ADMIN_PASSWORD ?? "change-me";

  await prisma.adminUser.upsert({
    where: { username },
    update: {},
    create: { username, passwordHash: await bcrypt.hash(password, 10) }
  });
  console.log(`Admin account ready: ${username}`);

  const existing = await prisma.event.findFirst();
  if (existing) {
    console.log(`Event "${existing.name}" already exists — skipping demo data.`);
    console.log("Run `npm run db:reset -w server` to wipe and reseed.");
    return;
  }

  const event = await prisma.event.create({
    data: { name: "College Secret Santa 2026" }
  });

  const departments = await Promise.all(
    DEPARTMENTS.map((name) =>
      prisma.department.create({
        data: { eventId: event.id, name, normalizedName: name.toLowerCase() }
      })
    )
  );

  for (let i = 0; i < NAMES.length; i++) {
    const dept = departments[i % departments.length];
    const useEmail = i % 2 === 0;
    const participant = await prisma.participant.create({
      data: {
        eventId: event.id,
        departmentId: dept.id,
        name: NAMES[i],
        normalizedName: NAMES[i].toLowerCase(),
        verificationMethod: useEmail ? "EMAIL" : "MOBILE",
        email: useEmail ? `staff${i + 1}@example.edu` : null,
        mobile: useEmail ? null : `91987654${String(3200 + i).slice(-4)}`
      }
    });
    await prisma.gift.create({
      data: {
        eventId: event.id,
        giftNumber: `G-${String(i + 1).padStart(2, "0")}`,
        ownerParticipantId: participant.id
      }
    });
  }

  console.log(`Seeded event "${event.name}" with ${NAMES.length} participants.`);
  console.log("Demo credentials: email users = staffN@example.edu, mobile users = 9198765432NN");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
