import { moneyValue } from "./forms-schema";

export const DAILY_EXPENSE_DESCRIPTION_MAX_WORDS = 30;

const amountFormatter = new Intl.NumberFormat("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const amountInputFormatter = new Intl.NumberFormat("en-NG", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function wordCount(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function clampToWordLimit(value: string, maxWords: number): string {
  const leading = value.match(/^\s*/)?.[0] ?? "";
  const trimmed = value.trim();
  if (!trimmed) return value;
  const words = trimmed.split(/\s+/);
  if (words.length <= maxWords) return value;
  return `${leading}${words.slice(0, maxWords).join(" ")}`;
}

/** Human-readable amount for display (totals, documents, locked rows). */
export function formatFormAmount(value: unknown, currencyCode?: string): string {
  const amount = moneyValue(value);
  if (amount === null) return "–";
  if (currencyCode && /^[A-Z]{3}$/i.test(currencyCode)) {
    try {
      return new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: currencyCode.toUpperCase(),
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      /* fall through */
    }
  }
  return amountFormatter.format(amount);
}

/** Grouped number for editable money fields (no currency symbol). */
export function formatFormAmountInput(value: unknown): string {
  const amount = moneyValue(value);
  if (amount === null) return "";
  return amountInputFormatter.format(amount);
}

export function parseFormAmountInput(raw: string): string {
  const cleaned = raw.replace(/[,\s₦$]/g, "");
  if (!cleaned) return "";
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return raw.replace(/[,\s₦$]/g, "");
  return String(Math.round(parsed * 100) / 100);
}

export function isFormMoneyFieldKey(key: string, type?: string): boolean {
  if (type === "money") return true;
  return ["unitPrice", "lineTotal", "amount", "subtotal", "total", "tax", "delivery"].includes(
    key,
  );
}