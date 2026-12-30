"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { JsonRecord } from "../../lib/records";
import { DataTable, type DataColumn } from "../DataTable";
import type { NodeChoice } from "../../lib/organisation.server";
import { ApiForm } from "../ApiForm";
import type { ScopedNameEntry } from "../../lib/api-form-validation";
import { procurementSupplierEditFields } from "./procurement-supplier-fields";

export function ProcurementSupplierRegisterTable({
  title,
  description,
  rows,
  nodes,
  canManage,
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
  supplierNameEntries?: readonly ScopedNameEntry[];
  create?: { label: string; form: ReactNode };
  empty: string;
  testId?: string;
  className?: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  const display = useMemo(
    () =>
      rows.map((row) => {
        const dash = (value: unknown) => (value == null || String(value).trim() === "" ? "–" : String(value));
        return {
          ...row,
          phone: dash(row.phone),
          email: dash(row.email),
          address: dash(row.address),
          account_number: dash(row.account_number),
          bank: dash(row.bank),
        };
      }),
    [rows],
  );

  const columns: DataColumn[] = [
    { key: "name" },
    { key: "phone", label: "Phone" },
    { key: "address", label: "Address" },
    { key: "account_number", label: "Account" },
    { key: "bank", label: "Bank" },
    { key: "email", label: "Email" },
    { key: "scope_label", label: "Scope" },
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
      create={create}
      rowActions={
        canManage
          ? (row) => {
              const id = String(row.id ?? "");
              const editing = editingId === id;
              return (
                <div className="flex min-w-[12rem] flex-col gap-2">
                  {!editing ? (
                    <button
                      type="button"
                      className="text-left text-sm font-semibold text-[var(--bomi-copper)]"
                      onClick={() => setEditingId(id)}
                    >
                      Edit supplier
                    </button>
                  ) : (
                    <div className="rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
                      <ApiForm
                        title="Edit supplier"
                        endpoint={`/api/bomi/business-control/procurement/suppliers/${id}`}
                        method="PATCH"
                        scope={false}
                        nodes={nodes}
                        fields={procurementSupplierEditFields(row)}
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
                  )}
                </div>
              );
            }
          : undefined
      }
    />
  );
}