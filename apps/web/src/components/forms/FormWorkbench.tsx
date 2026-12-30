"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DAILY_EXPENSE_TEMPLATE_CODE,
  dailyExpenseTotal,
  deriveTotals,
  moneyValue,
  normalizeDailyExpenseItems,
  type ExpenseVendor,
  type FormData,
  type FormRow,
  type FormSchema,
  type VendorProcurementPromotionScope,
} from "../../lib/forms-schema";
import { formSubmitGaps } from "../../lib/form-submit-readiness";
import {
  clearLocalFormDraft,
  readLocalFormDraft,
  writeLocalFormDraft,
} from "../../lib/form-local-draft";
import { isServerSnapshotNewer } from "../../lib/form-workbench-sync";
import { useToast } from "../ToastProvider";
import { DailyExpenseFields } from "./DailyExpenseFields";
import { FormFields } from "./FormFields";
import { GoodsReceivedNoteFields } from "./GoodsReceivedNoteFields";
import { PurchaseOrderFields } from "./PurchaseOrderFields";

type ApiError = { message?: string; code?: string };

class FormRequestError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

async function request(path: string, method: "PATCH" | "POST", body: unknown): Promise<FormRow> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json", "x-bomi-request": "1" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const payload = (await response.json()) as FormRow & ApiError;
  if (!response.ok) {
    throw new FormRequestError(payload.message ?? "The request was refused.", payload.code);
  }
  return payload;
}

async function fetchFormRow(formId: string): Promise<FormRow> {
  const response = await fetch(`/api/bomi/forms/${formId}`, {
    credentials: "same-origin",
    headers: { "x-bomi-request": "1" },
  });
  const payload = (await response.json()) as FormRow & ApiError;
  if (!response.ok) {
    throw new FormRequestError(payload.message ?? "The form could not be loaded.", payload.code);
  }
  return payload;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const FORM_CONFLICT_HELP =
  "The server already has a newer save (usually from auto-save or another tab). This is not a field clash — we synced your screen. Submit again.";

function bootstrapData(form: FormRow): { data: FormData; recovered: boolean } {
  const server =
    typeof form.data === "object" && form.data !== null ? (form.data as FormData) : {};
  const local = readLocalFormDraft(form.id);
  if (!local) return { data: server, recovered: false };
  const serverJson = JSON.stringify(server);
  const localJson = JSON.stringify(local.data);
  if (localJson === serverJson) {
    clearLocalFormDraft(form.id);
    return { data: server, recovered: false };
  }
  const serverTime = Date.parse(form.updated_at);
  if (Number.isFinite(serverTime) && local.savedAt < serverTime) {
    clearLocalFormDraft(form.id);
    return { data: server, recovered: false };
  }
  return { data: local.data, recovered: true };
}

const AUTOSAVE_MS = 2000;
const SESSION_KEEPALIVE_MS = 3 * 60 * 1000;

export function FormWorkbench({
  form,
  schema,
  canSubmit,
  canApprove,
  isCreator = false,
  vendors = [],
  promotionScopes = [],
}: {
  form: FormRow;
  schema: FormSchema;
  canSubmit: boolean;
  canApprove: boolean;
  isCreator?: boolean;
  vendors?: readonly ExpenseVendor[];
  promotionScopes?: readonly VendorProcurementPromotionScope[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [boot] = useState(() => bootstrapData(form));
  const [data, setData] = useState<FormData>(boot.data);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [revision, setRevision] = useState(form.revision);
  const [reason, setReason] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [share, setShare] = useState<{ url: string; expiresAt: string } | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [sessionAttention, setSessionAttention] = useState(false);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<number | null>(null);

  const lastSavedJson = useRef(JSON.stringify(boot.data));
  const revisionRef = useRef(revision);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistInFlight = useRef(false);
  const persistQueued = useRef(false);
  const lastServerUpdatedAtRef = useRef(form.updated_at);

  revisionRef.current = revision;

  const applyServerForm = useCallback((latest: FormRow, serverData: FormData) => {
    setRevision(latest.revision);
    revisionRef.current = latest.revision;
    if (latest.updated_at) lastServerUpdatedAtRef.current = latest.updated_at;
    setData(serverData);
    lastSavedJson.current = JSON.stringify(serverData);
    clearLocalFormDraft(form.id);
  }, [form.id]);

  const editable =
    canSubmit && (form.status === "draft" || form.status === "clarification_required");
  const reviewable =
    canApprove && !isCreator && ["submitted", "under_review"].includes(form.status);
  const submitGaps = editable ? formSubmitGaps(form.template_code, schema, data) : [];
  const submitReady = submitGaps.length === 0;
  const dirty = JSON.stringify(data) !== lastSavedJson.current;
  const savedData =
    typeof form.data === "object" && form.data !== null ? (form.data as FormData) : {};
  const recordedDailyTotal = moneyValue(savedData.total);
  const dailyExpenseNeedsSave =
    form.template_code === DAILY_EXPENSE_TEMPLATE_CODE &&
    (recordedDailyTotal === null || Math.abs(recordedDailyTotal - dailyExpenseTotal(data)) > 0.005);
  const shareable = canSubmit && ["draft", "clarification_required"].includes(form.status);
  const voidable = canApprove && form.status !== "void";
  const needsPersist = dirty || dailyExpenseNeedsSave;

  function reset() {
    setError("");
    setMessage("");
  }

  const payloadDataFrom = useCallback(
    (source: FormData): FormData => {
      if (form.template_code !== DAILY_EXPENSE_TEMPLATE_CODE) return source;
      const totalValue = dailyExpenseTotal(source).toFixed(2);
      const withTotals = { ...source, subtotal: totalValue, total: totalValue };
      return normalizeDailyExpenseItems(withTotals as Record<string, unknown>) as FormData;
    },
    [form.template_code],
  );

  const payloadData = useCallback(
    (): FormData => payloadDataFrom(dataRef.current),
    [payloadDataFrom],
  );

  const syncAfterRevisionConflict = useCallback(
    async (attemptedData?: FormData): Promise<{ canRetry: boolean; revision: number }> => {
      const latest = await fetchFormRow(form.id);
      const serverData =
        typeof latest.data === "object" && latest.data !== null
          ? (latest.data as FormData)
          : {};
      const localPayload = payloadDataFrom(attemptedData ?? dataRef.current);
      const attemptedJson = JSON.stringify(localPayload);
      const serverJson = JSON.stringify(payloadDataFrom(serverData));
      if (attemptedJson === serverJson) {
        setRevision(latest.revision);
        revisionRef.current = latest.revision;
        if (latest.updated_at) {
          lastServerUpdatedAtRef.current = latest.updated_at;
        }
        lastSavedJson.current = serverJson;
        clearLocalFormDraft(form.id);
        setAutoSaveState("saved");
        return { canRetry: true, revision: latest.revision };
      }
      applyServerForm(latest, serverData);
      return { canRetry: false, revision: latest.revision };
    },
    [applyServerForm, form.id, payloadDataFrom],
  );

  const patchDraft = useCallback(
    async (nextData: FormData): Promise<FormRow> => {
      const totals = deriveTotals(schema, nextData);
      try {
        return await request(`/api/bomi/forms/${form.id}`, "PATCH", {
          expectedRevision: revisionRef.current,
          data: nextData,
          ...(Object.keys(totals).length > 0 ? { totals } : {}),
        });
      } catch (cause) {
        const err = cause instanceof FormRequestError ? cause : null;
        if (err?.code !== "form_conflict") throw cause;
        const { canRetry } = await syncAfterRevisionConflict(nextData);
        if (!canRetry) throw cause;
        return request(`/api/bomi/forms/${form.id}`, "PATCH", {
          expectedRevision: revisionRef.current,
          data: nextData,
          ...(Object.keys(totals).length > 0 ? { totals } : {}),
        });
      }
    },
    [form.id, schema, syncAfterRevisionConflict],
  );

  const persistDraft = useCallback(
    async (options?: { silent?: boolean; successMessage?: string }) => {
      if (!editable || busy) return;
      const nextData = payloadData();
      const snapshotJson = JSON.stringify(nextData);
      if (snapshotJson === lastSavedJson.current && !dailyExpenseNeedsSave) return;

      if (persistInFlight.current) {
        persistQueued.current = true;
        return;
      }
      persistInFlight.current = true;
      if (options?.silent) setAutoSaveState("saving");
      else {
        reset();
        setBusy(true);
      }

      try {
        const updated = await patchDraft(nextData);
        setRevision(updated.revision);
        revisionRef.current = updated.revision;
        if (updated.updated_at) {
          lastServerUpdatedAtRef.current = updated.updated_at;
        }
        const stillEditing =
          JSON.stringify(payloadDataFrom(dataRef.current)) !== snapshotJson;
        if (!stillEditing && updated.data && typeof updated.data === "object") {
          const merged = updated.data as FormData;
          setData(merged);
          lastSavedJson.current = JSON.stringify(merged);
        } else if (!stillEditing) {
          lastSavedJson.current = snapshotJson;
        }
        clearLocalFormDraft(form.id);
        setSessionAttention(false);
        setLastAutoSavedAt(Date.now());
        if (options?.silent) {
          setAutoSaveState("saved");
        } else {
          setMessage(options?.successMessage ?? "Draft saved.");
          router.refresh();
        }
      } catch (cause) {
        const err = cause instanceof FormRequestError ? cause : null;
        const code = err?.code;
        writeLocalFormDraft({
          formId: form.id,
          revision: revisionRef.current,
          data: nextData,
          savedAt: Date.now(),
          serverUpdatedAt: form.updated_at,
        });
        if (code === "session_expired" || code === "unauthenticated") {
          setSessionAttention(true);
          const text =
            "Your sign-in session ended. Open sign in below, then return to this tab — your entries are backed up on this device and will be offered again.";
          if (options?.silent) {
            setAutoSaveState("error");
            setError(text);
          } else {
            setError(text);
          }
        } else if (code === "form_conflict") {
          const text = FORM_CONFLICT_HELP;
          if (options?.silent) {
            setAutoSaveState("error");
            setError(text);
          } else {
            setError(text);
          }
        } else if (options?.silent) {
          setAutoSaveState("error");
          setError(err?.message ?? "Automatic save failed. Your draft is backed up on this device.");
        } else {
          setError(err?.message ?? "The request was refused.");
        }
      } finally {
        persistInFlight.current = false;
        setBusy(false);
        if (persistQueued.current) {
          persistQueued.current = false;
          void persistDraft({ silent: true });
        }
      }
    },
    [
      editable,
      busy,
      payloadData,
      dailyExpenseNeedsSave,
      form.id,
      form.updated_at,
      router,
      patchDraft,
    ],
  );

  const waitForPersistIdle = useCallback(async () => {
    for (let attempt = 0; attempt < 240; attempt += 1) {
      if (!persistInFlight.current && !persistQueued.current) return;
      await delay(50);
    }
  }, []);

  const scheduleAutosave = useCallback(
    (immediate = false) => {
      if (!editable) return;
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      autosaveTimer.current = setTimeout(
        () => void persistDraft({ silent: true }),
        immediate ? 0 : AUTOSAVE_MS,
      );
    },
    [editable, persistDraft],
  );

  useEffect(() => {
    if (!editable || !needsPersist) return;
    writeLocalFormDraft({
      formId: form.id,
      revision: revisionRef.current,
      data,
      savedAt: Date.now(),
      serverUpdatedAt: form.updated_at,
    });
  }, [data, editable, form.id, form.updated_at, needsPersist]);

  useEffect(() => {
    if (!editable || !needsPersist) return;
    scheduleAutosave(false);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [data, editable, needsPersist, scheduleAutosave]);

  useEffect(() => {
    if (!editable) return;
    const tick = () => {
      void fetch("/api/session", { credentials: "same-origin" }).then((response) => {
        if (!response.ok) setSessionAttention(true);
        else setSessionAttention(false);
      });
    };
    tick();
    const interval = window.setInterval(tick, SESSION_KEEPALIVE_MS);
    return () => window.clearInterval(interval);
  }, [editable]);

  useEffect(() => {
    if (!boot.recovered) return;
    setMessage("Restored unsaved work from this device. Saving will sync it to the server.");
  }, [boot.recovered]);

  useEffect(() => {
    if (!isServerSnapshotNewer(form.updated_at, lastServerUpdatedAtRef.current)) return;
    lastServerUpdatedAtRef.current = form.updated_at;
    setRevision(form.revision);
    revisionRef.current = form.revision;
    if (dirty) return;
    const server =
      typeof form.data === "object" && form.data !== null ? (form.data as FormData) : null;
    if (server) {
      setData(server);
      lastSavedJson.current = JSON.stringify(server);
    }
  }, [dirty, form.data, form.revision, form.updated_at]);

  function announceSuccess(success: string) {
    toast.success(success);
    setMessage(success);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function announceFailure(text: string) {
    toast.error(text);
    setError(text);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function runAction(action: () => Promise<FormRow>, success: string) {
    reset();
    setBusy(true);
    try {
      const updated = await action();
      setRevision(updated.revision);
      revisionRef.current = updated.revision;
      if (updated.data && typeof updated.data === "object") {
        const merged = updated.data as FormData;
        setData(merged);
        lastSavedJson.current = JSON.stringify(merged);
      }
      clearLocalFormDraft(form.id);
      announceSuccess(success);
      router.refresh();
    } catch (cause) {
      const err = cause instanceof FormRequestError ? cause : null;
      if (err?.code === "form_conflict") {
        try {
          const { canRetry } = await syncAfterRevisionConflict();
          if (canRetry) {
            announceFailure(FORM_CONFLICT_HELP);
          } else {
            announceFailure(
              "The server has different saved data than this screen. We loaded the latest saved copy — review it, then submit again.",
            );
          }
        } catch {
          announceFailure(err.message ?? FORM_CONFLICT_HELP);
        }
      } else {
        announceFailure(err?.message ?? "The request was refused.");
      }
      if (err?.code === "session_expired" || err?.code === "unauthenticated") {
        setSessionAttention(true);
      }
    } finally {
      setBusy(false);
    }
  }

  function save() {
    void persistDraft({ successMessage: "Draft saved." });
  }

  function submitForApproval() {
    if (!submitReady) {
      reset();
      setError("Fill every required field before submitting.");
      return;
    }
    void (async () => {
      await waitForPersistIdle();
      await runAction(async () => {
      const nextData = payloadData();
      const snapshotJson = JSON.stringify(nextData);
      let nextRevision = revisionRef.current;
      if (snapshotJson !== lastSavedJson.current || dailyExpenseNeedsSave) {
        const saved = await patchDraft(nextData);
        nextRevision = saved.revision;
        setRevision(saved.revision);
        revisionRef.current = saved.revision;
        lastSavedJson.current = JSON.stringify(
          saved.data && typeof saved.data === "object" ? saved.data : nextData,
        );
        clearLocalFormDraft(form.id);
      }
      try {
        return await request(`/api/bomi/forms/${form.id}/submit`, "POST", {
          expectedRevision: nextRevision,
        });
      } catch (cause) {
        const err = cause instanceof FormRequestError ? cause : null;
        if (err?.code !== "form_conflict") throw cause;
        const { canRetry, revision: synced } = await syncAfterRevisionConflict(nextData);
        if (!canRetry) throw cause;
        return request(`/api/bomi/forms/${form.id}/submit`, "POST", {
          expectedRevision: synced,
        });
      }
      }, "Submitted for approval. The form is locked until a reviewer decides.");
    })();
  }

  function review(decision: "approve" | "reject" | "request-clarification") {
    if (decision !== "approve" && !reason.trim()) {
      reset();
      setError("A reason is required to reject or request clarification.");
      return;
    }
    void runAction(
      () =>
        request(`/api/bomi/forms/${form.id}/${decision}`, "POST", {
          expectedRevision: revisionRef.current,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      decision === "approve" ? "Approved." : "Decision recorded.",
    );
  }

  function voidForm() {
    if (!voidReason.trim()) {
      reset();
      setError("A reason is required to void a form.");
      return;
    }
    void runAction(
      () =>
        request(`/api/bomi/forms/${form.id}/void`, "POST", {
          expectedRevision: revisionRef.current,
          reason: voidReason.trim(),
        }),
      "Form voided.",
    );
  }

  async function createShare() {
    reset();
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/forms/${form.id}/share`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ expiresInDays: 7 }),
        credentials: "same-origin",
      });
      const payload = (await response.json()) as {
        path?: string;
        expiresAt?: string;
        message?: string;
        code?: string;
      };
      if (!response.ok || !payload.path) {
        setError(payload.message ?? "The link could not be created.");
        if (payload.code === "session_expired") setSessionAttention(true);
        return;
      }
      setShare({
        url: `${window.location.origin}${payload.path}`,
        expiresAt: payload.expiresAt ?? "",
      });
      setMessage(
        "Link created. It expires in 7 days and stops working after the form is submitted.",
      );
    } catch {
      setError("The link could not be created.");
    } finally {
      setBusy(false);
    }
  }

  const whatsapp = share
    ? `https://wa.me/?text=${encodeURIComponent(`Please complete this form: ${share.url}`)}`
    : "";

  const autoSaveLabel =
    autoSaveState === "saving"
      ? "Saving automatically…"
      : autoSaveState === "saved" && lastAutoSavedAt
        ? `Saved automatically at ${new Date(lastAutoSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
        : needsPersist
          ? "Changes save automatically in a moment"
          : "All changes saved";

  return (
    <div className="flex flex-col gap-8">
      {editable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          {sessionAttention ? (
            <div
              role="alert"
              className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
            >
              Your session may have ended.{" "}
              <Link
                href={`/login?next=${encodeURIComponent(`/forms/${form.id}`)}`}
                className="font-medium underline"
                target="_blank"
                rel="noreferrer"
              >
                Sign in again
              </Link>{" "}
              in a new tab, then return here. Your entries stay on this device until the server
              accepts a save.
            </div>
          ) : null}
          {form.template_code === DAILY_EXPENSE_TEMPLATE_CODE ? (
            <DailyExpenseFields
              schema={schema}
              data={data}
              onChange={setData}
              vendors={vendors}
              promotionScopes={promotionScopes}
              onPersistHint={() => scheduleAutosave(true)}
            />
          ) : form.template_code === "purchase_order" ? (
            <PurchaseOrderFields
              schema={schema}
              data={data}
              onChange={setData}
              scopeType={form.scope_type}
              scopeId={form.scope_id ?? ""}
            />
          ) : form.template_code === "goods_received_note" ? (
            <GoodsReceivedNoteFields
              schema={schema}
              data={data}
              onChange={setData}
              scopeType={form.scope_type}
              scopeId={form.scope_id ?? ""}
            />
          ) : (
            <FormFields schema={schema} data={data} onChange={setData} />
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--bomi-border)] pt-4">
            <p className="text-sm text-[var(--bomi-text-muted)]" role="status">
              {autoSaveLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={save}
                disabled={busy || autoSaveState === "saving"}
                className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save now"}
              </button>
              <button
                type="button"
                onClick={submitForApproval}
                disabled={busy || !submitReady}
                title={
                  submitReady
                    ? needsPersist
                      ? "Saves the draft, then submits it for approval."
                      : "Submit for approval"
                    : "Complete the required fields to submit."
                }
                className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                Submit for approval
              </button>
            </div>
          </div>
          {!submitReady ? (
            <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">
              Submit stays unavailable until required information is complete
              {submitGaps.length > 0 ? `: ${submitGaps.slice(0, 4).join("; ")}` : ""}.
              {submitGaps.length > 4 ? " And a few more fields." : ""}
            </p>
          ) : null}
        </section>
      ) : null}

      {reviewable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Review</h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            You cannot review a form you submitted or created. A reason is required to reject or ask
            for clarification.
          </p>
          <label className="mt-4 block text-sm font-medium">
            Reason
            <textarea
              className="bomi-input bomi-focus-ring mt-1 min-h-20 w-full"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => review("approve")}
              disabled={busy}
              className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => review("request-clarification")}
              disabled={busy || !reason.trim()}
              title={reason.trim() ? "Request clarification" : "Enter a reason first"}
              className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
            >
              Request clarification
            </button>
            <button
              type="button"
              onClick={() => review("reject")}
              disabled={busy || !reason.trim()}
              title={reason.trim() ? "Reject" : "Enter a reason first"}
              className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </section>
      ) : null}

      {shareable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Share to fill</h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            Anyone with this link can fill the form on a phone without signing in. The link expires
            in 7 days, can be revoked by creating a new one, and stops working after submission.
          </p>
          <button
            type="button"
            onClick={createShare}
            disabled={busy}
            className="bomi-btn-secondary bomi-focus-ring mt-4 disabled:opacity-50"
          >
            {share ? "Create a new link" : "Create link"}
          </button>
          {share ? (
            <div className="mt-4 space-y-3 rounded border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
              <p className="break-all text-sm">
                <a href={share.url} className="underline" rel="noreferrer">
                  {share.url}
                </a>
              </p>
              <p className="text-xs text-[var(--bomi-text-muted)]">
                Expires {share.expiresAt || "in 7 days"}.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(share.url)}
                  className="bomi-btn-secondary bomi-focus-ring"
                >
                  Copy link
                </button>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="bomi-btn-secondary bomi-focus-ring"
                >
                  Share on WhatsApp
                </a>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {voidable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Void</h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            Voiding keeps the record and its history. Approved forms are never deleted.
          </p>
          <label className="mt-4 block text-sm font-medium">
            Reason
            <input
              className="bomi-input bomi-focus-ring mt-1 w-full"
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={voidForm}
            disabled={busy || !voidReason.trim()}
            title={voidReason.trim() ? "Void form" : "Enter a reason first"}
            className="bomi-btn-secondary bomi-focus-ring mt-4 disabled:opacity-50"
          >
            Void form
          </button>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded bg-green-50 p-2 text-sm">
          {message}
        </p>
      ) : null}
    </div>
  );
}