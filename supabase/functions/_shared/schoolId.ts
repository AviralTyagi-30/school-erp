// Shared by the Vite client and the Supabase Edge Functions.
//
// Supabase Auth expects an email. School IDs are mapped to a reserved,
// non-deliverable .invalid address. No email is ever sent to this address and
// no email-based password recovery is available. This mapping is not a secret
// and contains no privileged credential.

export const LOGIN_EMAIL_DOMAIN = "accounts.school.invalid";

// School IDs are case-insensitive. Normalize to lowercase before Auth so the
// same login works whether the student types "PILOT-001" or "pilot-001".
export function normalizeSchoolId(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidSchoolId(value: string): boolean {
  return /^[a-z0-9][a-z0-9_-]{3,19}$/.test(normalizeSchoolId(value));
}

export function schoolIdToAuthEmail(value: string): string {
  if (!isValidSchoolId(value)) {
    throw new Error("School ID must be 4-20 letters, numbers, hyphens or underscores.");
  }
  return `${normalizeSchoolId(value)}@${LOGIN_EMAIL_DOMAIN}`;
}
