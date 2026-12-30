"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { JsonRecord } from "../../lib/records";
import { DataTable, type DataColumn } from "../DataTable";
import type { NodeChoice } from "../../lib/organisation.server";
import { ApiForm } from "../ApiForm";
import type { ScopedNameEntry } from "../../lib/api-form-validation";
import { procurementSupplierEditFields } from "./procurement-supplier-fields";
import { ProcurementSupplierArchiveButton } from "./ProcurementSupplierArchiveButton";
import { ProcurementSupplierViewToggle } from "./ProcurementSupplierViewToggle";

function detailValue(value: unknown): string {
  if (value == null || String(value).trim() === "") return "–";
  return String(value);
}

function SupplierDetailPanel({ row }: { row: JsonRecord }) {
  const fields: { label: string; value: string }[] = [
    { label: "Address", value: detailValue(row.address) },
    { label: "Email", value: detailValue(row.email) },
    { label: "Account number", value: detailValue(row.account_number) },
    { label: "Bank", value: detailValue(row.bank) },
  ];
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {fields.map((field) => (
        <div key={field.label}>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            {field.label}
          </dt>
          <dd className="mt-1 whitespace-pre-wrap text-[var(--bomi-text)]">{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProcurementSupplierRegisterTable({
  title,
  description,
  rows,
  nodes,
  canManage,
  archivedView,
  supplierNameEntries = [],
  create,
  empty,
  testId,
  className,
}: {
  title: string;
  description: string;
  rows: JsonRecord[];
  nodes: readonly NodeChoice[];
  canManage: boolean;
  archivedView: boolean;
  supplierNameEntries?: readonly ScopedNameEntry[];
  create?: { label: string; form: ReactNode };
  empty: string;
  testId?: string;
  className?: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  const rawById = useMemo(() => new Map(rows.map((row) => [String(row.id ?? ""), row])), [rows]);

  const display = useMemo(
    () =>
      rows.map((row) => {
        const dash = (value: unknown) =>
          value == null || String(value).trim() === "" ? "–" : String(value);
        return {
          ...row,
          phone: dash(row.phone),
        };
      }),
    [rows],
  );

  const columns: DataColumn[] = [
    { key: "name" },
    { key: "phone", label: "Phone" },
    { key: "scope_label", label: "Scope" },
    { key: "created_at", label: "Added", format: "datetime" },
  ];

  return (
    <DataTable
      title={title}
      description={description}
      result={{ ok: true, data: display }}
      columns={columns}
      empty={empty}
      testId={testId}
      className={className}
      create={archivedView ? undefined : create}
      viewToggle={<ProcurementSupplierViewToggle archivedView={archivedView} />}
      rowDetail={(row) => (
        <SupplierDetailPanel row={rawById.get(String(row.id ?? "")) ?? row} />
      )}
      rowActions={
        canManage
          ? (row) => {
              const id = String(row.id ?? "");
              const source = rawById.get(id) ?? row;
              const editing = editingId === id;
              return (
                <div className="flex min-w-[12rem] flex-col gap-2">
                  {!archivedView && !editing ? (
                    <button
                      type="button"
                      className="text-left text-sm font-semibold text-[var(--bomi-copper)] underline-offset-2 hover:underline"
                      onClick={() => setEditingId(id)}
                    >
                      Edit supplier
                    </button>
                  ) : null}
                  {editing ? (
                    <div className="rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
                      <ApiForm
                        title="Edit supplier"
                        endpoint={`/api/bomi/business-control/procurement/suppliers/${id}`}
                        method="PATCH"
                        scope={false}
                        nodes={nodes}
                        fields={procurementSupplierEditFields(source)}
                        uniqueNames={[
                          {
                            field: "name",
                            existing: supplierNameEntries.filter(
                              (entry) =>
                                !(
                                  entry.scopeType === String(row.scope_type ?? "") &&
                                  entry.scopeId === String(row.scope_id ?? "") &&
                                  entry.value.toLowerCase() ===
                                    String(row.name ?? "")
                                      .trim()
                                      .toLowerCase()
                                ),
                            ),
                          },
                        ]}
                        submitLabel="Save supplier"
                      />
                      <button
                        type="button"
                        className="mt-2 text-sm font-semibold text-[var(--bomi-text-muted)] underline-offset-2 hover:underline"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : null}
                  <ProcurementSupplierArchiveButton
                    supplierId={id}
                    archived={archivedView}
                    canManage={canManage}
                  />
                </div>
              );
            }
          : undefined
      }
    />
  );
}