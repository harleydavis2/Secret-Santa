export type EventStatus =
  | "DRAFT"
  | "READY"
  | "ACTIVE"
  | "PAUSED"
  | "COMPLETED"
  | "CLOSED";

export type VerificationMethod = "EMAIL" | "MOBILE";

export interface PublicEvent {
  name: string;
  status: EventStatus;
}

export interface ParticipantSearchResult {
  id: string;
  name: string;
  departmentName: string;
  verificationMethod: VerificationMethod;
  alreadySelected: boolean;
}

export interface GiftAvailability {
  availableGiftIds: string[];
  totalGifts: number;
  selectedCount: number;
}

export interface SelectionResult {
  giftNumber: string;
  selectedAt: string;
}

export interface ParticipantMe {
  id: string;
  name: string;
  departmentName: string;
  verificationMethod: VerificationMethod;
  selection: SelectionResult | null;
}

export interface AdminDashboard {
  event: { id: string; name: string; status: EventStatus };
  counts: {
    departments: number;
    participants: number;
    gifts: number;
    selections: number;
    remaining: number;
    percentComplete: number;
  };
}

export interface AdminDepartment {
  id: string;
  name: string;
  participantCount: number;
}

export interface AdminParticipant {
  id: string;
  name: string;
  departmentId: string;
  departmentName: string;
  verificationMethod: VerificationMethod;
  email: string | null;
  mobile: string | null;
  giftId: string | null;
  giftNumber: string | null;
  hasSelected: boolean;
}

export interface AdminGift {
  id: string;
  giftNumber: string;
  ownerParticipantId: string;
  ownerName: string;
  selectedByParticipantId: string | null;
}

export interface ValidationIssue {
  code: string;
  message: string;
}

export interface ValidationReport {
  ok: boolean;
  issues: ValidationIssue[];
}

export interface ImportRow {
  row: number;
  name: string;
  department: string;
  verificationMethod: string;
  email: string;
  mobile: string;
  giftNumber: string;
  errors: string[];
}

export interface ImportPreview {
  rows: ImportRow[];
  validCount: number;
  errorCount: number;
}

export interface AdminResultRow {
  participantName: string;
  departmentName: string;
  giftBrought: string;
  giftSelected: string | null;
  selectedAt: string | null;
}

export interface ApiError {
  error: string;
}
