import type { FormData } from "./forms-schema";

const PREFIX = "bomi-form-draft:";

export interface LocalFormDraft {
  formId: string;
  revision: number;
  data: FormData;
  savedAt: number;
  serverUpdatedAt?: string;
}

export function localFormDraftKey(formId: string): string {
  return `${PREFIX}${formId}`;
}

export function readLocalFormDraft(formId: string): LocalFormDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(localFormDraftKey(formId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalFormDraft;
    if (parsed?.formId !== formId || typeof parsed.revision !== "number") return null;
    if (typeof parsed.data !== "object" || parsed.data === null) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLocalFormDraft(draft: LocalFormDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(localFormDraftKey(draft.formId), JSON.stringify(draft));
  } catch {
    /* storage full or private mode */
  }
}

export function clearLocalFormDraft(formId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(localFormDraftKey(formId));
  } catch {
    /* ignore */
  }
}