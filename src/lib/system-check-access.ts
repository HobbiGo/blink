const normalizeEmails = (value: string | undefined): Set<string> =>
  new Set(
    (value || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );

/**
 * Access is granted only to explicitly configured developer/super-admin
 * email addresses. Keep these allowlists in server-only environment variables.
 */
export function isDeveloperConsoleUser(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return false;

  const allowed = new Set([
    ...normalizeEmails(process.env.BLIN9_DEVELOPER_EMAILS),
    ...normalizeEmails(process.env.BLIN9_SUPER_ADMIN_EMAILS),
  ]);

  return allowed.has(normalizedEmail);
}
