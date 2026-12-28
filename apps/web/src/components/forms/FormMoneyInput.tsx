"use client";

import { useEffect, useState } from "react";
import {
  formatFormAmount,
  formatFormAmountInput,
  parseFormAmountInput,
} from "../../lib/form-display";
import { moneyValue } from "../../lib/forms-schema";

const inputClass = "bomi-input bomi-focus-ring w-full";

export function FormMoneyDisplay({
  value,
  currency,
  className = "",
}: {
  value: unknown;
  currency?: string;
  className?: string;
}) {
  return (
    <span className={`tabular-nums ${className}`}>{formatFormAmount(value, currency)}</span>
  );
}

export function FormMoneyInput({
  value,
  disabled,
  onChange,
  className = "",
}: {
  value: unknown;
  disabled?: boolean;
  onChange: (stored: string) => void;
  className?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!focused) setDraft("");
  }, [value, focused]);

  const shown = focused ? draft : formatFormAmountInput(value);
  const parsed = moneyValue(value);

  return (
    <input
      className={`${inputClass} text-right tabular-nums ${className}`}
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={shown}
      onFocus={() => {
        setFocused(true);
        setDraft(parsed !== null ? String(parsed) : "");
      }}
      onBlur={() => {
        setFocused(false);
        const next = parseFormAmountInput(draft);
        if (next !== "") onChange(next);
        else if (!draft.trim()) onChange("");
      }}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = parseFormAmountInput(event.target.value);
        if (next !== "" || !event.target.value.trim()) onChange(next);
      }}
    />
  );
}