import type { Field } from "../ApiForm";

export const procurementSupplierContactFields: readonly Field[] = [
  {
    name: "name",
    label: "Supplier name",
    required: true,
    placeholder: "Trading name, e.g. Fresh Farms Ltd",
  },
  {
    name: "phone",
    label: "Phone",
    required: true,
    placeholder: "Contact number for orders and delivery",
  },
  {
    name: "email",
    label: "Email (optional)",
    type: "email",
    placeholder: "accounts@supplier.example",
  },
  {
    name: "address",
    label: "Address",
    type: "textarea",
    required: true,
    placeholder: "Street, area, city",
  },
  {
    name: "accountNumber",
    label: "Account number",
    required: true,
    placeholder: "For bank transfer",
  },
  {
    name: "bank",
    label: "Bank",
    required: true,
    placeholder: "Bank name",
  },
];

export function procurementSupplierEditFields(row: Record<string, unknown>): readonly Field[] {
  const text = (key: string) => (row[key] == null ? "" : String(row[key]));
  return procurementSupplierContactFields.map((field) => ({
    ...field,
    defaultValue: text(field.name === "accountNumber" ? "account_number" : field.name),
  }));
}