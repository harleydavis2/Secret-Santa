import { Router } from "express";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { getEvent, assertEditable, revalidateAfterEdit, audit } from "../services/event.js";
import { validateEvent } from "../services/validation.js";
import { previewImport, confirmImport } from "../services/csv.js";
import { requireAdmin } from "../middleware/auth.js";
import { adminLoginLimiter } from "../middleware/rateLimit.js";
import { ApiError } from "../middleware/errors.js";
import {
  adminLoginSchema,
  departmentCreateSchema,
  departmentUpdateSchema,
  participantCreateSchema,
  participantUpdateSchema,
  importSchema,
  giftCreateSchema,
  eventNameSchema
} from "../validators/schemas.js";
import { normalizeEmail, normalizeMobile, normalizeName, displayName } from "../utils/normalize.js";
import type {
  AdminDashboard,
  AdminDepartment,
  AdminParticipant,
  AdminGift,
  AdminResultRow
} from "@secret-santa/shared";

export const adminRouter = Router();

/* ------------------------------ auth ------------------------------ */

adminRouter.post("/admin/login", adminLoginLimiter, async (req, res, next) => {
  try {
    const { username, password } = adminLoginSchema.parse(req.body);
    const admin = await prisma.adminUser.findUnique({ where: { username } });
    const ok = admin ? await bcrypt.compare(password, admin.passwordHash) : false;
    if (!ok) throw new ApiError(401, "Invalid credentials.");

    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((err) => (err ? reject(err) : resolve()))
    );
    req.session.adminId = admin!.id;
    await audit(null, admin!.username, "ADMIN_LOGIN");
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/logout", (req, res) => {
  req.session.adminId = undefined;
  res.json({ ok: true });
});

adminRouter.get("/admin/me", (req, res) => {
  res.json({ authenticated: !!req.session.adminId });
});

/* Everything below requires an admin session. */
adminRouter.use("/admin", requireAdmin);

/* --------------------------- dashboard ---------------------------- */

adminRouter.get("/admin/dashboard", async (_req, res, next) => {
  try {
    const event = await getEvent();
    const [departments, participants, gifts, selections] = await Promise.all([
      prisma.department.count({ where: { eventId: event.id } }),
      prisma.participant.count({ where: { eventId: event.id } }),
      prisma.gift.count({ where: { eventId: event.id } }),
      prisma.selection.count({ where: { eventId: event.id } })
    ]);
    const body: AdminDashboard = {
      event: { id: event.id, name: event.name, status: event.status },
      counts: {
        departments,
        participants,
        gifts,
        selections,
        remaining: Math.max(participants - selections, 0),
        percentComplete: participants ? Math.round((selections / participants) * 100) : 0
      }
    };
    res.json(body);
  } catch (e) {
    next(e);
  }
});

adminRouter.patch("/admin/event", async (req, res, next) => {
  try {
    const { name } = eventNameSchema.parse(req.body);
    const event = await getEvent();
    if (event.status === "CLOSED") throw new ApiError(409, "The event is closed.");
    const updated = await prisma.event.update({ where: { id: event.id }, data: { name: displayName(name) } });
    res.json({ id: updated.id, name: updated.name, status: updated.status });
  } catch (e) {
    next(e);
  }
});

/* --------------------------- departments -------------------------- */

adminRouter.get("/admin/departments", async (_req, res, next) => {
  try {
    const event = await getEvent();
    const departments = await prisma.department.findMany({
      where: { eventId: event.id },
      include: { _count: { select: { participants: true } } },
      orderBy: { name: "asc" }
    });
    const body: AdminDepartment[] = departments.map((d) => ({
      id: d.id,
      name: d.name,
      participantCount: d._count.participants
    }));
    res.json(body);
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/departments", async (req, res, next) => {
  try {
    const { name } = departmentCreateSchema.parse(req.body);
    const event = await getEvent();
    assertEditable(event);
    const dept = await prisma.department.create({
      data: { eventId: event.id, name: displayName(name), normalizedName: normalizeName(name) }
    });
    await revalidateAfterEdit(event);
    res.status(201).json({ id: dept.id, name: dept.name, participantCount: 0 });
  } catch (e) {
    next(e);
  }
});

adminRouter.patch("/admin/departments/:id", async (req, res, next) => {
  try {
    const { name } = departmentUpdateSchema.parse(req.body);
    const event = await getEvent();
    assertEditable(event);
    const dept = await prisma.department.update({
      where: { id: req.params.id, eventId: event.id },
      data: { name: displayName(name), normalizedName: normalizeName(name) }
    });
    await revalidateAfterEdit(event);
    res.json({ id: dept.id, name: dept.name });
  } catch (e) {
    next(e);
  }
});

adminRouter.delete("/admin/departments/:id", async (req, res, next) => {
  try {
    const event = await getEvent();
    assertEditable(event);
    const count = await prisma.participant.count({ where: { departmentId: req.params.id } });
    if (count > 0) throw new ApiError(409, "Department still has participants.");
    await prisma.department.delete({ where: { id: req.params.id, eventId: event.id } });
    await revalidateAfterEdit(event);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/* --------------------------- participants ------------------------- */

adminRouter.get("/admin/participants", async (req, res, next) => {
  try {
    const event = await getEvent();
    const departmentId = typeof req.query.departmentId === "string" ? req.query.departmentId : undefined;
    const q = typeof req.query.q === "string" ? normalizeName(req.query.q) : "";
    const participants = await prisma.participant.findMany({
      where: {
        eventId: event.id,
        ...(departmentId ? { departmentId } : {}),
        ...(q ? { normalizedName: { contains: q } } : {})
      },
      include: { department: true, gift: true, selection: true },
      orderBy: { name: "asc" }
    });
    const body: AdminParticipant[] = participants.map((p) => ({
      id: p.id,
      name: p.name,
      departmentId: p.departmentId,
      departmentName: p.department.name,
      verificationMethod: p.verificationMethod,
      email: p.email,
      mobile: p.mobile,
      giftId: p.gift?.id ?? null,
      giftNumber: p.gift?.giftNumber ?? null,
      hasSelected: !!p.selection
    }));
    res.json(body);
  } catch (e) {
    next(e);
  }
});

function buildContactData(input: {
  verificationMethod: "EMAIL" | "MOBILE";
  email?: string | null;
  mobile?: string | null;
}) {
  if (input.verificationMethod === "EMAIL") {
    const email = input.email ? normalizeEmail(input.email) : "";
    if (!email) throw new ApiError(400, "Email is required for EMAIL verification.");
    return { email, mobile: null };
  }
  const mobile = input.mobile ? normalizeMobile(input.mobile) : "";
  if (!mobile) throw new ApiError(400, "Mobile is required for MOBILE verification.");
  return { email: null, mobile };
}

adminRouter.post("/admin/participants", async (req, res, next) => {
  try {
    const input = participantCreateSchema.parse(req.body);
    const event = await getEvent();
    assertEditable(event);
    const contact = buildContactData(input);

    const participant = await prisma.$transaction(async (tx) => {
      const dept = await tx.department.findFirst({
        where: { id: input.departmentId, eventId: event.id }
      });
      if (!dept) throw new ApiError(400, "Department not found.");
      const p = await tx.participant.create({
        data: {
          eventId: event.id,
          departmentId: dept.id,
          name: displayName(input.name),
          normalizedName: normalizeName(input.name),
          verificationMethod: input.verificationMethod,
          ...contact
        }
      });
      await tx.gift.create({
        data: { eventId: event.id, giftNumber: input.giftNumber.trim(), ownerParticipantId: p.id }
      });
      return p;
    });
    await revalidateAfterEdit(event);
    res.status(201).json({ id: participant.id });
  } catch (e) {
    next(e);
  }
});

adminRouter.patch("/admin/participants/:id", async (req, res, next) => {
  try {
    const input = participantUpdateSchema.parse(req.body);
    const event = await getEvent();
    assertEditable(event);
    const contact = buildContactData(input);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.participant.findFirst({
        where: { id: req.params.id, eventId: event.id }
      });
      if (!existing) throw new ApiError(404, "Participant not found.");
      const dept = await tx.department.findFirst({
        where: { id: input.departmentId, eventId: event.id }
      });
      if (!dept) throw new ApiError(400, "Department not found.");
      await tx.participant.update({
        where: { id: existing.id },
        data: {
          departmentId: dept.id,
          name: displayName(input.name),
          normalizedName: normalizeName(input.name),
          verificationMethod: input.verificationMethod,
          ...contact
        }
      });
      const gift = await tx.gift.findUnique({ where: { ownerParticipantId: existing.id } });
      if (gift) {
        await tx.gift.update({
          where: { id: gift.id },
          data: { giftNumber: input.giftNumber.trim() }
        });
      } else {
        await tx.gift.create({
          data: { eventId: event.id, giftNumber: input.giftNumber.trim(), ownerParticipantId: existing.id }
        });
      }
    });
    await revalidateAfterEdit(event);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

adminRouter.delete("/admin/participants/:id", async (req, res, next) => {
  try {
    const event = await getEvent();
    assertEditable(event);
    await prisma.participant.delete({
      where: { id: req.params.id, eventId: event.id }
    });
    await revalidateAfterEdit(event);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/* ------------------------------ import ---------------------------- */

adminRouter.post("/admin/import/preview", async (req, res, next) => {
  try {
    const { csv } = importSchema.parse(req.body);
    const event = await getEvent();
    assertEditable(event);
    res.json(await previewImport(event.id, csv));
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/import/confirm", async (req, res, next) => {
  try {
    const { csv } = importSchema.parse(req.body);
    const event = await getEvent();
    assertEditable(event);
    const result = await confirmImport(event.id, csv);
    await audit(event.id, req.session.adminId!, "IMPORT", `${result.imported} participants imported`);
    await revalidateAfterEdit(event);
    res.json(result);
  } catch (e) {
    next(e);
  }
});

/* ------------------------------ gifts ----------------------------- */

adminRouter.get("/admin/gifts", async (_req, res, next) => {
  try {
    const event = await getEvent();
    const gifts = await prisma.gift.findMany({
      where: { eventId: event.id },
      include: { owner: true, selection: true },
      orderBy: { giftNumber: "asc" }
    });
    const body: AdminGift[] = gifts.map((g) => ({
      id: g.id,
      giftNumber: g.giftNumber,
      ownerParticipantId: g.ownerParticipantId,
      ownerName: g.owner.name,
      selectedByParticipantId: g.selection?.participantId ?? null
    }));
    res.json(body);
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/gifts", async (req, res, next) => {
  try {
    const input = giftCreateSchema.parse(req.body);
    const event = await getEvent();
    assertEditable(event);
    const owner = await prisma.participant.findFirst({
      where: { id: input.ownerParticipantId, eventId: event.id },
      include: { gift: true }
    });
    if (!owner) throw new ApiError(400, "Owner participant not found.");
    if (owner.gift) throw new ApiError(409, "That participant already owns a gift.");
    const gift = await prisma.gift.create({
      data: { eventId: event.id, giftNumber: input.giftNumber.trim(), ownerParticipantId: owner.id }
    });
    await revalidateAfterEdit(event);
    res.status(201).json({ id: gift.id });
  } catch (e) {
    next(e);
  }
});

/* ------------------------- event lifecycle ------------------------ */

adminRouter.post("/admin/event/validate", async (_req, res, next) => {
  try {
    const event = await getEvent();
    const report = await validateEvent(event.id);
    if (report.ok && event.status === "DRAFT") {
      await prisma.event.update({ where: { id: event.id }, data: { status: "READY" } });
    }
    res.json(report);
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/event/start", async (req, res, next) => {
  try {
    const event = await getEvent();
    if (event.status !== "READY") {
      throw new ApiError(409, "Run validation and fix all issues before starting.");
    }
    const report = await validateEvent(event.id);
    if (!report.ok) {
      await prisma.event.update({ where: { id: event.id }, data: { status: "DRAFT" } });
      throw new ApiError(409, "Validation no longer passes; the event was moved back to draft.");
    }
    await prisma.event.update({
      where: { id: event.id },
      data: { status: "ACTIVE", startedAt: new Date() }
    });
    await audit(event.id, req.session.adminId!, "EVENT_START");
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/event/pause", async (req, res, next) => {
  try {
    const event = await getEvent();
    if (event.status !== "ACTIVE") throw new ApiError(409, "The event is not active.");
    await prisma.event.update({ where: { id: event.id }, data: { status: "PAUSED" } });
    await audit(event.id, req.session.adminId!, "EVENT_PAUSE");
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/event/resume", async (req, res, next) => {
  try {
    const event = await getEvent();
    if (event.status !== "PAUSED") throw new ApiError(409, "The event is not paused.");
    await prisma.event.update({ where: { id: event.id }, data: { status: "ACTIVE" } });
    await audit(event.id, req.session.adminId!, "EVENT_RESUME");
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/admin/event/close", async (req, res, next) => {
  try {
    const event = await getEvent();
    if (!["ACTIVE", "PAUSED", "COMPLETED"].includes(event.status)) {
      throw new ApiError(409, "The event cannot be closed in its current state.");
    }
    await prisma.event.update({
      where: { id: event.id },
      data: { status: "CLOSED", closedAt: new Date() }
    });
    await audit(event.id, req.session.adminId!, "EVENT_CLOSE");
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

adminRouter.get("/admin/event/qr", async (req, res, next) => {
  try {
    const base = config.publicBaseUrl || `${req.protocol}://${req.get("host")}`;
    const url = `${base}/`;
    const dataUrl = await QRCode.toDataURL(url, { width: 512, margin: 2 });
    res.json({ url, dataUrl });
  } catch (e) {
    next(e);
  }
});

/* ------------------------------ results --------------------------- */

async function buildResults(eventId: string): Promise<AdminResultRow[]> {
  const participants = await prisma.participant.findMany({
    where: { eventId },
    include: { department: true, gift: true, selection: { include: { gift: true } } },
    orderBy: [{ department: { name: "asc" } }, { name: "asc" }]
  });
  return participants.map((p) => ({
    participantName: p.name,
    departmentName: p.department.name,
    giftBrought: p.gift?.giftNumber ?? "",
    giftSelected: p.selection?.gift.giftNumber ?? null,
    selectedAt: p.selection?.selectedAt.toISOString() ?? null
  }));
}

adminRouter.get("/admin/results", async (_req, res, next) => {
  try {
    const event = await getEvent();
    res.json(await buildResults(event.id));
  } catch (e) {
    next(e);
  }
});

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

adminRouter.get("/admin/results/export", async (_req, res, next) => {
  try {
    const event = await getEvent();
    const rows = await buildResults(event.id);
    const header = "participant,department,gift_brought,gift_selected,selected_at";
    const body = rows
      .map((r) =>
        [
          csvEscape(r.participantName),
          csvEscape(r.departmentName),
          csvEscape(r.giftBrought),
          csvEscape(r.giftSelected ?? ""),
          r.selectedAt ?? ""
        ].join(",")
      )
      .join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="secret-santa-results.csv"');
    res.send(`${header}\n${body}\n`);
  } catch (e) {
    next(e);
  }
});
