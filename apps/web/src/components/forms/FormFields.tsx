"use client";

import {
  isLineItems,
  lineRows,
  moneyValue,
  recalcLineItems,
  type FormData,
  type FormField,
  type FormSchema,
} from "../../lib/forms-schema";
import { isFormMoneyFieldKey } from "../../lib/form-display";
import { FormMoneyDisplay, FormMoneyInput } from "./FormMoneyInput";

const inputClass = "bomi-input bomi-focus-ring w-full";

function FieldInput({
  field,
  value,
  disabled,
  onChange,
  currency,
}: {
  field: FormField;
  value: unknown;
  disabled?: boolean;
  onChange: (value: string) => void;
  currency?: string;
}) {
  const text = value === null || value === undefined ? "" : String(value);
  if (field.key === "lineTotal" || (field.type === "money" && disabled)) {
    return (
      <FormMoneyDisplay
        value={value}
        currency={currency}
        className="block text-right font-medium"
      />
    );
  }
  if (field.type === "money") {
    return <FormMoneyInput value={value} disabled={disabled} onChange={onChange} />;
  }
  if (field.type === "textarea") {
    return (
      <textarea
        className={`${inputClass} min-h-24`}
        value={text}
        disabled={disabled}
        required={field.required}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  if (field.type === "select") {
    return (
      <select
        className={inputClass}
        value={text}
        disabled={disabled}
        required={field.required}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Select…</option>
        {(field.options ?? []).map((option) => (
          <option key={option} value={option}>
            {option.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    );
  }
  const type =
    field.type === "date"
      ? "date"
      : field.type === "number"
        ? "number"
        : "text";
  return (
    <input
      className={inputClass}
      type={type}
      value={text}
      disabled={disabled}
      required={field.required}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function autoTotal(schema: FormSchema, data: FormData): FormData {
  const has = (key: string) =>
    schema.sections.some((section) => section.fields?.some((field) => field.key === key));
  if (!has("total") || !has("subtotal")) return data;
  const subtotal = moneyValue(data.subtotal);
  if (subtotal === null) return data;
  const tax = moneyValue(data.tax) ?? 0;
  const delivery = moneyValue(data.delivery) ?? 0;
  const total = Math.round((subtotal + tax + delivery) * 100) / 100;
  if (moneyValue(data.total) === total) return data;
  return { ...data, total: total.toFixed(2) };
}

export function FormFields({
  schema,
  data,
  onChange,
  disabled = false,
}: {
  schema: FormSchema;
  data: FormData;
  onChange: (next: FormData) => void;
  disabled?: boolean;
}) {
  const currency =
    typeof data.currency === "string" && data.currency.trim() ? data.currency.trim() : undefined;

  function setField(key: string, value: string) {
    onChange(autoTotal(schema, { ...data, [key]: value }));
  }

  function setLineCell(sectionKey: string, index: number, key: string, value: string) {
    const section = schema.sections.find((s) => s.key === sectionKey);
    if (!section || !isLineItems(section)) return;
    const rows = lineRows(data, sectionKey).map((row, i) =>
      i === index ? { ...row, [key]: value } : row,
    );
    const recalculated = recalcLineItems(section, rows);
    const next: FormData = { ...data, [sectionKey]: recalculated };
    const sum = recalculated.reduce((acc, row) => {
      const amount = moneyValue(row.lineTotal) ?? moneyValue(row.amount);
      return amount === null ? acc : acc + amount;
    }, 0);
    if (schema.sections.some((s) => s.fields?.some((f) => f.key === "subtotal"))) {
      next.subtotal = (Math.round(sum * 100) / 100).toFixed(2);
    }
    onChange(autoTotal(schema, next));
  }

  function addLine(sectionKey: string) {
    const rows = lineRows(data, sectionKey);
    onChange({ ...data, [sectionKey]: [...rows, {}] });
  }

  function removeLine(sectionKey: string, index: number) {
    const rows = lineRows(data, sectionKey).filter((_, i) => i !== index);
    onChange({ ...data, [sectionKey]: rows });
  }

  if (schema.sections.length === 0) {
    return (
      <p className="text-sm text-[var(--bomi-text-muted)]">
        This template has no fields yet. It can still be saved and reviewed.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {schema.sections.map((section) => (
        <section key={section.key}>
          <h3 className="text-base font-semibold text-[var(--bomi-ink)]">{section.title}</h3>
          {isLineItems(section) ? (
            <div className="mt-3">
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
                  <thead>
                    <tr>
                      {section.columns.map((column) => (
                        <th
                          key={column.key}
                          scope="col"
                          className={`border-b border-[var(--bomi-border)] px-2 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)] ${
                            isFormMoneyFieldKey(column.key, column.type) || column.key === "qty"
                              ? "text-right"
                              : ""
                          }`}
                        >
                          {column.label}
                          {column.required ? (
                            <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
                              *
                            </span>
                          ) : null}
                        </th>
                      ))}
                      <th
                        scope="col"
                        className="w-16 border-b border-[var(--bomi-border)] px-2 py-2"
                      >
                        <span className="sr-only">Row actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineRows(data, section.key).map((row, index) => (
                      <tr key={index} className="align-top">
                        {section.columns.map((column) => (
                          <td
                            key={column.key}
                            className={`px-2 py-2 align-top ${
                              isFormMoneyFieldKey(column.key, column.type) || column.key === "qty"
                                ? "text-right"
                                : ""
                            }`}
                          >
                            <FieldInput
                              field={column}
                              value={row[column.key]}
                              disabled={disabled || column.key === "lineTotal"}
                              currency={currency}
                              onChange={(value) =>
                                setLineCell(section.key, index, column.key, value)
                              }
                            />
                          </td>
                        ))}
                        <td className="px-2 py-2">
                          {!disabled ? (
                            <button
                              type="button"
                              onClick={() => removeLine(section.key, index)}
                              className="text-xs font-medium text-[var(--bomi-warn)] underline"
                            >
                              Remove
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 sm:hidden">
                {lineRows(data, section.key).map((row, index) => (
                  <div
                    key={index}
                    className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Line {index + 1}
                    </p>
                    <div className="mt-2 flex flex-col gap-3">
                      {section.columns.map((column) => (
                        <label key={column.key} className="block text-sm font-medium">
                          {column.label}
                          {column.required ? (
                            <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
                              *
                            </span>
                          ) : null}
                          <span className="mt-1 block">
                            <FieldInput
                              field={column}
                              value={row[column.key]}
                              disabled={disabled || column.key === "lineTotal"}
                              currency={currency}
                              onChange={(value) =>
                                setLineCell(section.key, index, column.key, value)
                              }
                            />
                          </span>
                        </label>
                      ))}
                    </div>
                    {!disabled ? (
                      <button
                        type="button"
                        onClick={() => removeLine(section.key, index)}
                        className="mt-3 text-xs font-medium text-[var(--bomi-warn)] underline"
                      >
                        Remove line
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
              {!disabled ? (
                <button
                  type="button"
                  onClick={() => addLine(section.key)}
                  className="bomi-btn-secondary bomi-focus-ring mt-3"
                >
                  Add line
                </button>
              ) : null}
            </div>
          ) : (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {(section.fields ?? []).map((field) => (
                <label
                  key={field.key}
                  className={`block text-sm font-medium ${field.type === "textarea" ? "sm:col-span-2" : ""}`}
                >
                  <span>
                    {field.label}
                    {field.required ? (
                      <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
                        *
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 block">
                    <FieldInput
                      field={field}
                      value={data[field.key]}
                      disabled={disabled}
                      currency={currency}
                      onChange={(value) => setField(field.key, value)}
                    />
                  </span>
                  {field.help ? (
                    <span className="mt-1 block text-xs font-normal text-[var(--bomi-text-muted)]">
                      {field.help}
                    </span>
                  ) : null}
                </label>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
