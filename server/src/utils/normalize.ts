export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeMobile(mobile: string): string {
  // Keep digits only; convert international "00" prefix to a leading "+"
  // equivalent by just storing digits — consistent comparisons are what matter.
  let digits = mobile.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  return digits;
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function displayName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}
