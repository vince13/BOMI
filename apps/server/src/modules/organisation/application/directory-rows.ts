export interface DirectoryAccountRow {
  [key: string]: unknown;
  id: string;
  status: string;
  supabase_user_id: string | null;
  legal_name: string | null;
}

export interface DirectoryAuthUser {
  email: string | null;
  name: string | null;
  emailConfirmedAt: string | null;
  invitedAt: string | null;
  lastSignInAt: string | null;
}

export interface DirectoryRow {
  id: string;
  status: string;
  name: string | null;
  email: string | null;
  display_label: string;
  emailConfirmed: boolean;
  invitedAt: string | null;
}

/**
 * Merge workforce names with Supabase Auth profile data.
 * A raw account UUID is never used as a display label.
 */
export function buildDirectoryRows(
  rows: readonly DirectoryAccountRow[],
  authUsers: ReadonlyMap<string, DirectoryAuthUser>,
): DirectoryRow[] {
  return rows
    .map((row) => {
      const auth = row.supabase_user_id ? authUsers.get(row.supabase_user_id) : undefined;
      const name = row.legal_name ?? auth?.name ?? null;
      const email = auth?.email ?? null;
      return {
        id: row.id,
        status: row.status,
        name,
        email,
        display_label: name ?? email ?? "Unlinked account",
        emailConfirmed: Boolean(auth?.emailConfirmedAt),
        invitedAt: auth?.invitedAt ?? null,
      };
    })
    .sort((a, b) => a.display_label.localeCompare(b.display_label) || a.id.localeCompare(b.id));
}
