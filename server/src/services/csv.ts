import { parse } from "csv-parse/sync";
import { prisma } from "../db.js";
import { normalizeEmail, normalizeMobile, displayName } from "../utils/normalize.js";
import type { ImportPreview, ImportRow } from "@secret-santa/shared";
import { ApiError } from "../middleware/errors.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_RE = /^\+?[\d\s\-()]{7,20}$/;

interface ParsedRow {
  row: number;
  name: string;
  department: string;
  verificationMethod: string;
  email: string;
  mobile: string;
  giftNumber: string;
}

/** Parse the CSV text into raw rows; throws ApiError on structural problems. */
export function parseCsv(csv: string): ParsedRow[] {
  let records: Record<string, string>[];
  try {
    records = parse(csv, {
      columns: (header: string[]) =>
        header.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_")),
      skip_empty_lines: true,
      trim: true,
      bom: true
    });
  } catch {
    throw new ApiError(400, "The file could not be parsed as CSV.");
  }

  const required = ["name", "department", "verification_method", "email", "mobile", "gift_number"];
  const first = records[0] ? Object.keys(records[0]) : [];
  const missing = required.filter((c) => !first.includes(c));
  if (missing.length > 0) {
    throw new ApiError(400, `Missing required column(s): ${missing.join(", ")}`);
  }

  return records.map((r, i) => ({
    row: i + 2, // +1 header row, +1 for 1-based numbering
    name: r.name ?? "",
    department: r.department ?? "",
    verificationMethod: (r.verification_method ?? "").toUpperCase(),
    email: r.email ?? "",
    mobile: r.mobile ?? "",
    giftNumber: r.gift_number ?? ""
  }));
}

function validateRow(
  r: ParsedRow,
  seen: { emails: Set<string>; mobiles: Set<string>; gifts: Set<string> },
  existing: { emails: Set<string>; mobiles: Set<string>; gifts: Set<string> }
): string[] {
  const errors: string[] = [];
  if (!r.name) errors.push("Name is required.");
  if (!r.department) errors.push("Department is required.");

  const method = r.verificationMethod;
  if (method !== "EMAIL" && method !== "MOBILE") {
    errors.push("verification_method must be EMAIL or MOBILE.");
  }

  const email = r.email ? normalizeEmail(r.email) : "";
  const mobile = r.mobile ? normalizeMobile(r.mobile) : "";

  if (method === "EMAIL") {
    if (!email) errors.push("Email is required for EMAIL method.");
    else if (!EMAIL_RE.test(email)) errors.push("Email is not valid.");
    if (mobile) errors.push("Mobile must be empty when method is EMAIL.");
  }
  if (method === "MOBILE") {
    if (!r.mobile) errors.push("Mobile is required for MOBILE method.");
    else if (!MOBILE_RE.test(r.mobile.trim())) errors.push("Mobile is not valid.");
    if (email) errors.push("Email must be empty when method is MOBILE.");
  }

  if (email) {
    if (seen.emails.has(email)) errors.push("Duplicate email within the file.");
    if (existing.emails.has(email)) errors.push("Email is already registered.");
    seen.emails.add(email);
  }
  if (mobile) {
    if (seen.mobiles.has(mobile)) errors.push("Duplicate mobile within the file.");
    if (existing.mobiles.has(mobile)) errors.push("Mobile is already registered.");
    seen.mobiles.add(mobile);
  }

  if (!r.giftNumber) {
    errors.push("gift_number is required.");
  } else {
    if (seen.gifts.has(r.giftNumber)) errors.push("Duplicate gift number within the file.");
    if (existing.gifts.has(r.giftNumber)) errors.push("Gift number is already registered.");
    seen.gifts.add(r.giftNumber);
  }

  return errors;
}

/** Parse + fully validate a CSV against the current event data. */
export async function previewImport(eventId: string, csv: string): Promise<ImportPreview> {
  const parsed = parseCsv(csv);
  if (parsed.length === 0) throw new ApiError(400, "The file contains no data rows.");

  const [existingParticipants, existingGifts] = await Promise.all([
    prisma.participant.findMany({
      where: { eventId },
      select: { email: true, mobile: true }
    }),
    prisma.gift.findMany({ where: { eventId }, select: { giftNumber: true } })
  ]);

  const existing = {
    emails: new Set(existingParticipants.map((p) => p.email).filter(Boolean) as string[]),
    mobiles: new Set(existingParticipants.map((p) => p.mobile).filter(Boolean) as string[]),
    gifts: new Set(existingGifts.map((g) => g.giftNumber))
  };
  const seen = { emails: new Set<string>(), mobiles: new Set<string>(), gifts: new Set<string>() };

  const rows: ImportRow[] = parsed.map((r) => ({
    ...r,
    errors: validateRow(r, seen, existing)
  }));

  return {
    rows,
    validCount: rows.filter((r) => r.errors.length === 0).length,
    errorCount: rows.filter((r) => r.errors.length > 0).length
  };
}

/** Insert a fully-validated import inside one transaction. */
export async function confirmImport(eventId: string, csv: string): Promise<{ imported: number }> {
  const preview = await previewImport(eventId, csv);
  if (preview.errorCount > 0) {
    throw new ApiError(400, "The file still contains errors; fix them and upload again.");
  }
  const parsed = parseCsv(csv);

  await prisma.$transaction(async (tx) => {
    const departments = await tx.department.findMany({ where: { eventId } });
    const deptByName = new Map(departments.map((d) => [d.normalizedName, d.id]));

    for (const r of parsed) {
      const normDept = r.department.trim().replace(/\s+/g, " ").toLowerCase();
      let deptId = deptByName.get(normDept);
      if (!deptId) {
        const dept = await tx.department.create({
          data: {
            eventId,
            name: displayName(r.department),
            normalizedName: normDept
          }
        });
        deptId = dept.id;
        deptByName.set(normDept, deptId);
      }

      const method = r.verificationMethod as "EMAIL" | "MOBILE";
      const participant = await tx.participant.create({
        data: {
          eventId,
          departmentId: deptId,
          name: displayName(r.name),
          normalizedName: r.name.trim().replace(/\s+/g, " ").toLowerCase(),
          verificationMethod: method,
          email: method === "EMAIL" ? normalizeEmail(r.email) : null,
          mobile: method === "MOBILE" ? normalizeMobile(r.mobile) : null
        }
      });

      await tx.gift.create({
        data: {
          eventId,
          giftNumber: r.giftNumber.trim(),
          ownerParticipantId: participant.id
        }
      });
    }
  });

  return { imported: parsed.length };
}
