import { supabaseDirectoryUsers } from "../../../infrastructure/auth/supabase-admin-directory";
import type { FormRow } from "./forms";

export async function attachFormCreatorEmails<T extends FormRow | FormRow[]>(
  payload: T,
): Promise<T> {
  const rows = Array.isArray(payload) ? payload : [payload];
  const needsLookup = rows.some((row) => row.creator_supabase_user_id);
  const authUsers = needsLookup ? await supabaseDirectoryUsers() : new Map();
  for (const row of rows) {
    const supabaseId = row.creator_supabase_user_id;
    const auth = supabaseId ? authUsers.get(supabaseId) : undefined;
    row.creator_email = auth?.email ?? row.creator_email ?? null;
    if (!row.creator_name && auth?.name) row.creator_name = auth.name;
    delete row.creator_supabase_user_id;
  }
  return payload;
}

interface DirectoryLabelRow {
  label: string;
  supabase_user_id?: string | null;
}

export async function attachFormDirectoryLabels<T extends DirectoryLabelRow>(
  rows: T[],
): Promise<Array<Omit<T, "supabase_user_id">>> {
  const needsLookup = rows.some((row) => row.label === "Team member" && row.supabase_user_id);
  const authUsers = needsLookup ? await supabaseDirectoryUsers() : new Map();
  return rows.map((row) => {
    const { supabase_user_id: supabaseId, ...rest } = row;
    if (rest.label !== "Team member" || !supabaseId) return rest;
    const auth = authUsers.get(supabaseId);
    const label = auth?.name?.trim() || auth?.email?.trim();
    return { ...rest, label: label || rest.label };
  });
}
