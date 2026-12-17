import { z } from "zod";

export const adminLoginSchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200)
});

export const participantVerifySchema = z.object({
  participantId: z.string().uuid(),
  value: z.string().min(1).max(320)
});

export const participantSearchSchema = z.object({
  q: z.string().max(100).optional().default("")
});

export const departmentCreateSchema = z.object({
  name: z.string().min(1).max(120)
});

export const departmentUpdateSchema = z.object({
  name: z.string().min(1).max(120)
});

const participantBase = {
  name: z.string().min(1).max(120),
  departmentId: z.string().uuid(),
  verificationMethod: z.enum(["EMAIL", "MOBILE"]),
  email: z.string().max(320).optional().nullable(),
  mobile: z.string().max(40).optional().nullable(),
  giftNumber: z.string().min(1).max(60)
};

export const participantCreateSchema = z.object(participantBase);
export const participantUpdateSchema = z.object(participantBase);

export const importSchema = z.object({
  csv: z.string().min(1).max(2 * 1024 * 1024)
});

export const giftCreateSchema = z.object({
  giftNumber: z.string().min(1).max(60),
  ownerParticipantId: z.string().uuid()
});

export const selectionCreateSchema = z.object({
  giftId: z.string().uuid()
});

export const eventNameSchema = z.object({
  name: z.string().min(1).max(160)
});
