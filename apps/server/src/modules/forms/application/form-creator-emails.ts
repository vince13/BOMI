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
