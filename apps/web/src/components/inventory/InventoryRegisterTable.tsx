"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { JsonRecord } from "../../lib/records";
import { DataTable, type DataColumn } from "../DataTable";
import type { NodeChoice } from "../../lib/organisation.server";
import {
  InventoryArchiveButton,
  InventoryItemEditForm,
  InventoryLocationEditForm,
} from "./InventoryRecordActions";
import { InventoryRegisterViewToggle } from "./InventoryRegisterViewLinks";

export function InventoryItemRegisterTable({
  title,
  description,
  rows,
  insightByItemId,
  nodes,
  canManage,
  archivedView,
  itemsArchived,
  locationsArchived,
  create,
  empty,
  testId,
  className,
}: {
  title: string;
  description: string;
  rows: JsonRecord[];
  insightByItemId: Map<string, JsonRecord>;
  nodes: readonly NodeChoice[];
  canManage: boolean;
  archivedView: boolean;
  itemsArchived: boolean;
  locationsArchived: boolean;
  create?: { label: string; form: ReactNode };
  empty: string;
  testId?: string;
  className?: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const display = useMemo(
    () =>
      rows.map((row) => {
        const id = String(row.id ?? "");
        const insight = insightByItemId.get(id);
        return {
          ...row,
          sku: row.sku ?? "–",
          total_on_hand: insight?.total_on_hand ?? "–",
          issued_last_30d: insight?.issued_last_30d ?? "–",
          inbound_last_30d: insight?.inbound_last_30d ?? "–",
        };
      }),
    [rows, insightByItemId],
  );

  const columns: DataColumn[] = [
    { key: "name" },
    { key: "sku", label: "SKU" },
    { key: "total_on_hand", label: "On hand (total)" },
    { key: "issued_last_30d", label: "Issued (30d)" },
    { key: "inbound_last_30d", label: "Inbound (30d)" },
    { key: "scope_type" },
    { key: "created_at", format: "datetime" },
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
      viewToggle={
        <InventoryRegisterViewToggle
          param="items"
          value={archivedView ? "archive" : "active"}
          itemsArchived={itemsArchived}
          locationsArchived={locationsArchived}
          archiveLabel="Archived items"
        />
      }
      rowActions={
        canManage
          ? (row) => {
              const id = String(row.id ?? "");
              const editing = editingId === id;
              return (
                <div className="flex min-w-[10rem] flex-col gap-2">
                  {!archivedView && !editing ? (
                    <button
                      type="button"
                      className="text-left text-sm font-semibold text-[var(--bomi-copper)]"
                      onClick={() => setEditingId(id)}
                    >
                      Edit
                    </button>
                  ) : null}
                  {editing ? (
                    <InventoryItemEditForm
                      itemId={id}
                      initialName={String(row.name ?? "")}
                      initialSku={row.sku === "–" ? "" : String(row.sku ?? "")}
                      nodes={nodes}
                      onDone={() => setEditingId(null)}
                    />
                  ) : null}
                  <InventoryArchiveButton
                    kind="items"
                    recordId={id}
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

export function InventoryLocationRegisterTable({
  title,
  description,
  rows,
  nodes,
  canManage,
  archivedView,
  itemsArchived,
  locationsArchived,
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
  itemsArchived: boolean;
  locationsArchived: boolean;
  create?: { label: string; form: ReactNode };
  empty: string;
  testId?: string;
  className?: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <DataTable
      title={title}
      description={description}
      result={{ ok: true, data: rows }}
      columns={["name", "scope_type", "created_at"]}
      empty={empty}
      testId={testId}
      className={className}
      create={create}
      viewToggle={
        <InventoryRegisterViewToggle
          param="locations"
          value={archivedView ? "archive" : "active"}
          itemsArchived={itemsArchived}
          locationsArchived={locationsArchived}
          archiveLabel="Archived locations"
        />
      }
      rowActions={
        canManage
          ? (row) => {
              const id = String(row.id ?? "");
              const editing = editingId === id;
              return (
                <div className="flex min-w-[10rem] flex-col gap-2">
                  {!archivedView && !editing ? (
                    <button
                      type="button"
                      className="text-left text-sm font-semibold text-[var(--bomi-copper)]"
                      onClick={() => setEditingId(id)}
                    >
                      Edit
                    </button>
                  ) : null}
                  {editing ? (
                    <InventoryLocationEditForm
                      locationId={id}
                      initialName={String(row.name ?? "")}
                      nodes={nodes}
                      onDone={() => setEditingId(null)}
                    />
                  ) : null}
                  <InventoryArchiveButton
                    kind="locations"
                    recordId={id}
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