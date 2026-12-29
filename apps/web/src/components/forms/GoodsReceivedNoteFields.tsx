"use client";

import type { Dispatch, type SetStateAction } from "react";
import { isLineItems, lineRows, type FormData, type FormSchema } from "../../lib/forms-schema";
import { FormEntitySelect } from "./FormEntitySelect";
import { FormFields } from "./FormFields";

const inputClass = "bomi-input bomi-focus-ring w-full";

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

/**
 * GRN uses canonical purchase order and location IDs for posting.
 * Header text fields (delivery note, dates) remain for the retained form document.
 */
export function GoodsReceivedNoteFields({
  schema,
  data,
  onChange,
  scopeType,
  scopeId,
  disabled = false,
}: {
  schema: FormSchema;
  data: FormData;
  onChange: Dispatch<SetStateAction<FormData>>;
  scopeType: string;
  scopeId: string;
  disabled?: boolean;
}) {
  const headerSection = schema.sections.find((s) => s.type !== "line_items");
  const lineSection = schema.sections.find((s) => s.type === "line_items");

  function patch(next: Partial<FormData>) {
    onChange((prev) => ({ ...prev, ...next }));
  }

  const headerFields = (headerSection?.fields ?? []).filter(
    (f) => !["poNumber", "supplier", "receivedAt"].includes(f.key),
  );
  const headerOnlySchema: FormSchema = {
    sections: [
      {
        key: "header",
        title: headerSection?.title ?? "Delivery",
        fields: headerFields,
      },
    ],
  };

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h3 className="text-base font-semibold">Receipt targets</h3>
        <FormEntitySelect
          label="Purchase order"
          listKind="procurement-purchase-orders"
          scopeType={scopeType}
          scopeId={scopeId}
          value={text(data.purchaseOrderId)}
          disabled={disabled}
          required
          help="Select the posted purchase order you are receiving against."
          onChange={(id, option) =>
            patch({
              purchaseOrderId: id,
              purchaseOrderLabel: option?.label ?? "",
              poNumber: option?.label?.split(" · ")[0] ?? "",
              supplierName: option?.detail?.includes("·")
                ? option.label.split(" · ").slice(1).join(" · ")
                : text(data.supplierName),
            })
          }
        />
        <FormEntitySelect
          label="Receive at location"
          listKind="inventory-locations"
          scopeType={scopeType}
          scopeId={scopeId}
          value={text(data.locationId)}
          disabled={disabled}
          required
          onChange={(id, option) =>
            patch({
              locationId: id,
              locationName: option?.label ?? "",
              receivedAt: option?.label ?? text(data.receivedAt),
            })
          }
        />
      </section>
      {(text(data.purchaseOrderLabel) || text(data.locationName)) && (
        <dl className="grid gap-2 rounded-md border border-[var(--bomi-border)] p-3 text-sm sm:grid-cols-2">
          {text(data.purchaseOrderLabel) ? (
            <div>
              <dt className="text-xs text-[var(--bomi-text-muted)]">Purchase order</dt>
              <dd className="font-medium">{text(data.purchaseOrderLabel)}</dd>
            </div>
          ) : null}
          {text(data.locationName) ? (
            <div>
              <dt className="text-xs text-[var(--bomi-text-muted)]">Location</dt>
              <dd className="font-medium">{text(data.locationName)}</dd>
            </div>
          ) : null}
        </dl>
      )}
      <FormFields
        schema={headerOnlySchema}
        data={data}
        onChange={(next) => onChange(next)}
        disabled={disabled}
      />
      {lineSection ? (
        <p className="text-xs text-[var(--bomi-text-muted)]">
          Line quantities on this form are retained for audit. Posting receives each open fulfilment
          line on the purchase order once, using existing procurement receipt rules.
        </p>
      ) : null}
      {lineSection && lineRows(data, lineSection.key).length > 0 ? (
        <section>
          <h3 className="mb-2 text-base font-semibold">{lineSection.title}</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-[var(--bomi-text-muted)]">
                  {(lineSection.columns ?? []).map((c) => (
                    <th key={c.key} className="px-2 py-2">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lineRows(data, lineSection.key).map((row, i) => (
                  <tr key={i} className="border-b border-[var(--bomi-border)]">
                    {(lineSection.columns ?? []).map((c) => (
                      <td key={c.key} className="px-2 py-2">
                        <input
                          className={inputClass}
                          type={c.type === "number" ? "number" : "text"}
                          disabled={disabled}
                          value={text(row[c.key])}
                          onChange={(e) => {
                            const keyName = lineSection.key;
                            const rows = [...lineRows(data, keyName)];
                            rows[i] = { ...rows[i], [c.key]: e.target.value };
                            patch({ [keyName]: rows });
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}