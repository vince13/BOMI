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
    placeholder: "Street, area, city",
  },
  {
    name: "accountNumber",
    label: "Account number",
    placeholder: "For bank transfer (optional)",
  },
  {
    name: "bank",
    label: "Bank",
    placeholder: "Bank name (optional)",
  },
];

export function procurementSupplierEditFields(row: Record<string, unknown>): readonly Field[] {
  const text = (key: string) => (row[key] == null ? "" : String(row[key]));
  return procurementSupplierContactFields.map((field) => ({
    ...field,
    defaultValue: text(field.name === "accountNumber" ? "account_number" : field.name),
  }));
}