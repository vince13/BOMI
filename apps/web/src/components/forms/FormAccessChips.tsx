import { formAccessChipClass, type FormAccessChip } from "../../lib/form-access";

export function FormAccessChips({
  chips,
  className = "",
}: {
  chips: readonly FormAccessChip[];
  className?: string;
}) {
  if (chips.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {chips.map((chip) => (
        <span
          key={`${chip.tone}:${chip.label}`}
          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${formAccessChipClass(chip.tone)}`}
        >
          {chip.label}
        </span>
      ))}
    </div>
  );
}