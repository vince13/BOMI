"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildSourceAreaOptions,
  friendlyRequestError,
  sourceTypesForArea,
  type AnalysisSourceTypeOption,
  type ChoiceOption,
} from "../../lib/intelligence";
import { describedBy, FieldError, FieldHelp, FieldLabel, FormAlert, FormInfo } from "./FormSupport";

interface SourceValue {
  sourceModule: string;
  sourceKind: string;
  sourceId: string;
}

interface SourceErrors {
  sourceModule?: string;
  sourceKind?: string;
  sourceId?: string;
}

interface ListState<T> {
  status: "idle" | "loading" | "ready" | "error";
  items: T[];
  message?: string;
}

function parseSourceTypes(body: unknown): AnalysisSourceTypeOption[] {
  if (!Array.isArray(body)) return [];
  const parsed: AnalysisSourceTypeOption[] = [];
  for (const entry of body) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    const sourceModule = typeof row.sourceModule === "string" ? row.sourceModule : "";
    const sourceKind = typeof row.sourceKind === "string" ? row.sourceKind : "";
    const moduleLabel = typeof row.moduleLabel === "string" ? row.moduleLabel : "";
    const typeLabel = typeof row.typeLabel === "string" ? row.typeLabel : "";
    if (!id || !sourceModule || !sourceKind || !typeLabel) continue;
    parsed.push({
      id,
      sourceModule,
      sourceKind,
      moduleLabel: moduleLabel || sourceModule,
      typeLabel,
      recordLabel:
        typeof row.recordLabel === "string" && row.recordLabel ? row.recordLabel : "record",
      help: typeof row.help === "string" ? row.help : "",
    });
  }
  return parsed;
}

function parseSourceRecords(body: unknown): ChoiceOption[] {
  if (!Array.isArray(body)) return [];
  const parsed: ChoiceOption[] = [];
  for (const entry of body) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    const label = typeof row.label === "string" ? row.label : "";
    if (!id || !label) continue;
    const detail = typeof row.detail === "string" && row.detail ? row.detail : undefined;
    parsed.push({ id, label, ...(detail ? { detail } : {}) });
  }
  return parsed;
}

export function AnalysisSourcePicker({
  scopeType,
  scopeId,
  value,
  onChange,
  errors = {},
}: {
  scopeType: string;
  scopeId: string;
  value: SourceValue;
  onChange: (next: SourceValue) => void;
  errors?: SourceErrors;
}) {
  const [typesState, setTypesState] = useState<ListState<AnalysisSourceTypeOption>>({
    status: "idle",
    items: [],
  });
  const [recordsState, setRecordsState] = useState<ListState<ChoiceOption>>({
    status: "idle",
    items: [],
  });
  const [query, setQuery] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<ChoiceOption | null>(null);

  useEffect(() => {
    if (!scopeType || !scopeId) {
      setTypesState({ status: "idle", items: [] });
      return;
    }
    let cancelled = false;
    setTypesState({ status: "loading", items: [] });
    const params = new URLSearchParams({ scopeType, scopeId });
    fetch(`/api/bomi/ai/source-types?${params.toString()}`, {
      credentials: "same-origin",
      headers: { accept: "application/json" },
    })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (cancelled) return;
        if (!response.ok) {
          setTypesState({
            status: "error",
            items: [],
            message: friendlyRequestError(response.status, body),
          });
          return;
        }
        setTypesState({ status: "ready", items: parseSourceTypes(body) });
      })
      .catch(() => {
        if (cancelled) return;
        setTypesState({
          status: "error",
          items: [],
          message: "Could not load citable record types. Check your connection and try again.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [scopeType, scopeId]);

  const areas = useMemo(() => buildSourceAreaOptions(typesState.items), [typesState.items]);
  const areaTypes = useMemo(
    () => sourceTypesForArea(typesState.items, value.sourceModule),
    [typesState.items, value.sourceModule],
  );
  const selectedType = useMemo(
    () =>
      typesState.items.find(
        (type) => type.sourceModule === value.sourceModule && type.sourceKind === value.sourceKind,
      ) ?? null,
    [typesState.items, value.sourceModule, value.sourceKind],
  );

  useEffect(() => {
    if (typesState.status !== "ready") return;
    const types = typesState.items;
    if (types.length === 0) {
      if (value.sourceModule || value.sourceKind || value.sourceId) {
        onChange({ sourceModule: "", sourceKind: "", sourceId: "" });
      }
      return;
    }
    const moduleAreas = buildSourceAreaOptions(types);
    const moduleValid = moduleAreas.some((area) => area.id === value.sourceModule);
    const nextModule = moduleValid ? value.sourceModule : (moduleAreas[0]?.id ?? "");
    const options = sourceTypesForArea(types, nextModule);
    const kindValid = options.some((type) => type.sourceKind === value.sourceKind);
    const nextKind = kindValid ? value.sourceKind : (options[0]?.sourceKind ?? "");
    if (nextModule !== value.sourceModule || nextKind !== value.sourceKind) {
      setSelectedRecord(null);
      onChange({ sourceModule: nextModule, sourceKind: nextKind, sourceId: "" });
    }
  }, [
    typesState.status,
    typesState.items,
    value.sourceModule,
    value.sourceKind,
    value.sourceId,
    onChange,
  ]);

  const typeKey = `${scopeType}:${scopeId}:${value.sourceModule}:${value.sourceKind}`;
  useEffect(() => {
    setQuery("");
    setSelectedRecord(null);
  }, [typeKey]);

  useEffect(() => {
    if (!value.sourceId) setSelectedRecord(null);
  }, [value.sourceId]);

  useEffect(() => {
    if (!scopeType || !scopeId || !selectedType) {
      setRecordsState({ status: "idle", items: [] });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        const params = new URLSearchParams({
          scopeType,
          scopeId,
          sourceModule: selectedType.sourceModule,
          sourceKind: selectedType.sourceKind,
          limit: "25",
        });
        if (query.trim()) params.set("q", query.trim());
        setRecordsState((current) => ({ status: "loading", items: current.items }));
        fetch(`/api/bomi/ai/source-records?${params.toString()}`, {
          credentials: "same-origin",
          headers: { accept: "application/json" },
        })
          .then(async (response) => {
            const body: unknown = await response.json().catch(() => null);
            if (cancelled) return;
            if (!response.ok) {
              setRecordsState({
                status: "error",
                items: [],
                message: friendlyRequestError(response.status, body),
              });
              return;
            }
            setRecordsState({ status: "ready", items: parseSourceRecords(body) });
          })
          .catch(() => {
            if (cancelled) return;
            setRecordsState({
              status: "error",
              items: [],
              message: "Could not load records for this type. Check your connection and try again.",
            });
          });
      },
      query.trim() ? 250 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [scopeType, scopeId, selectedType, query]);

  const selected =
    recordsState.items.find((option) => option.id === value.sourceId) ??
    (selectedRecord?.id === value.sourceId ? selectedRecord : null);

  function changeArea(nextModule: string) {
    const options = sourceTypesForArea(typesState.items, nextModule);
    setSelectedRecord(null);
    onChange({
      sourceModule: nextModule,
      sourceKind: options[0]?.sourceKind ?? "",
      sourceId: "",
    });
  }

  function changeKind(nextKind: string) {
    setSelectedRecord(null);
    onChange({ ...value, sourceKind: nextKind, sourceId: "" });
  }

  return (
    <div className="space-y-4">
      {typesState.status === "loading" ? (
        <FormInfo>Loading record areas you can read at this level…</FormInfo>
      ) : null}
      {typesState.status === "error" ? (
        <FormAlert
          message={typesState.message ?? "Could not load citable record types."}
          testId="analysis-source-types-error"
        />
      ) : null}
      {typesState.status === "ready" && typesState.items.length === 0 ? (
        <FormInfo>
          You do not have read access to any citable record areas at this level. The server only
          lists areas you can read; ask an administrator if you need access to a record type such as
          finance, inventory or reporting.
        </FormInfo>
      ) : null}

      {areas.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="analysis-source-area">Business area</FieldLabel>
              <FieldHelp id="analysis-source-area-help">
                The part of BOMI where the record lives. Only areas you can read at this level are
                listed.
              </FieldHelp>
              <select
                id="analysis-source-area"
                value={value.sourceModule}
                onChange={(event) => changeArea(event.target.value)}
                aria-required="true"
                aria-invalid={errors.sourceModule ? true : undefined}
                aria-describedby={describedBy(
                  "analysis-source-area-help",
                  errors.sourceModule && "analysis-source-area-error",
                )}
                className={`bomi-input bomi-focus-ring mt-1 ${
                  errors.sourceModule ? "border-red-600" : ""
                }`}
              >
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.label}
                  </option>
                ))}
              </select>
              <FieldError id="analysis-source-area-error" message={errors.sourceModule} />
            </div>
            <div>
              <FieldLabel htmlFor="analysis-source-type">Record type</FieldLabel>
              <FieldHelp id="analysis-source-type-help">
                {selectedType?.help ||
                  "Choose the type of record this analysis relies on. Only types you can read at this level are listed."}
              </FieldHelp>
              <select
                id="analysis-source-type"
                value={value.sourceKind}
                onChange={(event) => changeKind(event.target.value)}
                aria-required="true"
                aria-invalid={errors.sourceKind ? true : undefined}
                aria-describedby={describedBy(
                  "analysis-source-type-help",
                  errors.sourceKind && "analysis-source-type-error",
                )}
                className={`bomi-input bomi-focus-ring mt-1 ${
                  errors.sourceKind ? "border-red-600" : ""
                }`}
              >
                {areaTypes.map((type) => (
                  <option key={type.id} value={type.sourceKind}>
                    {type.typeLabel}
                  </option>
                ))}
              </select>
              <FieldError id="analysis-source-type-error" message={errors.sourceKind} />
            </div>
          </div>

          {selectedType ? (
            <div>
              <FieldLabel htmlFor="analysis-source-record">
                {selectedType.recordLabel.charAt(0).toUpperCase() +
                  selectedType.recordLabel.slice(1)}
              </FieldLabel>
              <FieldHelp id="analysis-source-record-help">
                Search and choose the exact {selectedType.recordLabel} this analysis relies on. Only
                records at this level that you can read are listed.
              </FieldHelp>
              {selected ? (
                <p
                  role="status"
                  data-testid="analysis-source-selected"
                  className="mt-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-good)]/40 bg-[color-mix(in_srgb,var(--bomi-good)_10%,var(--bomi-surface-raised))] px-3 py-2 text-sm text-[var(--bomi-ink)]"
                >
                  <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    Selected record
                  </span>
                  <span className="mt-0.5 block font-medium">{selected.label}</span>
                  {selected.detail ? (
                    <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                      {selected.detail}
                    </span>
                  ) : null}
                </p>
              ) : null}
              <input
                id="analysis-source-record"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Search ${selectedType.recordLabel} by name or reference…`}
                autoComplete="off"
                aria-required="true"
                aria-invalid={errors.sourceId ? true : undefined}
                aria-controls="analysis-source-record-list"
                aria-describedby={describedBy(
                  "analysis-source-record-help",
                  errors.sourceId && "analysis-source-record-error",
                )}
                className={`bomi-input bomi-focus-ring mt-2 ${
                  errors.sourceId ? "border-red-600" : ""
                }`}
                data-testid="analysis-source-search"
              />
              {recordsState.status === "loading" ? (
                <p role="status" className="mt-2 text-sm text-[var(--bomi-text-muted)]">
                  Searching records…
                </p>
              ) : null}
              {recordsState.status === "error" ? (
                <p role="alert" className="mt-2 text-sm font-medium text-red-800">
                  {recordsState.message ?? "Could not load records."}
                </p>
              ) : null}
              <ul
                id="analysis-source-record-list"
                role="listbox"
                aria-label={`${selectedType.typeLabel} records`}
                className="mt-2 max-h-48 overflow-y-auto rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)]"
                data-testid="analysis-source-records"
              >
                {recordsState.items.length === 0 ? (
                  <li className="px-3 py-2.5 text-sm text-[var(--bomi-text-muted)]">
                    {recordsState.status === "loading"
                      ? "Loading records…"
                      : recordsState.status === "error"
                        ? "Records are unavailable right now."
                        : query.trim()
                          ? `No matches for “${query.trim()}” among ${selectedType.recordLabel} records visible to you.`
                          : `No ${selectedType.recordLabel} records are visible to you at this level.`}
                  </li>
                ) : (
                  recordsState.items.map((option) => {
                    const active = option.id === value.sourceId;
                    return (
                      <li key={option.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setSelectedRecord(option);
                            onChange({ ...value, sourceId: option.id });
                          }}
                          className={`flex w-full flex-col items-start px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bomi-surface)] ${
                            active
                              ? "bg-[color-mix(in_srgb,var(--bomi-copper)_10%,var(--bomi-surface))] font-medium"
                              : ""
                          }`}
                        >
                          <span className="text-[var(--bomi-ink)]">{option.label}</span>
                          {option.detail ? (
                            <span className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                              {option.detail}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
              <FieldError id="analysis-source-record-error" message={errors.sourceId} />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
