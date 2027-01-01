import Link from "next/link";

const STEPS = [
  { segment: "business", label: "Business", hint: "Legal entity & trading name" },
  { segment: "activities", label: "Activities", hint: "Industry modules (required)" },
  { segment: "locations", label: "Locations", hint: "Site for activation" },
  { segment: "people", label: "Client admin", hint: "Who runs BOMI after go-live" },
  { segment: "", label: "Workspace", hint: "Evidence & submit" },
  { segment: "review", label: "Review", hint: "Approve & activate" },
] as const;

export function OnboardingSessionStepStrip({
  sessionId,
  currentSegment,
}: {
  sessionId: string;
  currentSegment: string;
}) {
  const base = `/onboarding/${sessionId}`;

  return (
    <section
      aria-label="Onboarding setup steps"
      className="mb-6 rounded-[var(--bomi-radius-lg)] border-2 border-[var(--bomi-copper)]/35 bg-[var(--bomi-surface-raised)] p-3 sm:p-4"
      data-testid="onboarding-session-step-strip"
    >
      <p className="text-sm font-semibold text-[var(--bomi-ink)]">
        Set up this business — choose a step
      </p>
      <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
        Work left to right through the tabs. On Workspace, use <strong className="font-semibold text-[var(--bomi-ink)]">Submit revision</strong>{" "}
        when Business, Activities, Locations, and Client admin are saved, then open Review.
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        {STEPS.map((step) => {
          const href = step.segment ? `${base}/${step.segment}` : base;
          const active =
            step.segment === ""
              ? currentSegment === ""
              : currentSegment === step.segment;
          return (
            <li key={step.label}>
              <Link
                href={href}
                className={`bomi-focus-ring flex min-h-[4.25rem] flex-col justify-center rounded-[var(--bomi-radius-md)] border px-3 py-2.5 text-sm no-underline transition ${
                  active
                    ? "border-[var(--bomi-copper)] bg-[var(--bomi-surface)] shadow-[var(--bomi-shadow-sm)]"
                    : "border-[var(--bomi-border)] bg-[var(--bomi-surface)] hover:border-[var(--bomi-copper)]"
                }`}
                aria-current={active ? "step" : undefined}
              >
                <span
                  className={`font-semibold ${active ? "text-[var(--bomi-copper)]" : "text-[var(--bomi-ink)]"}`}
                >
                  {step.label}
                </span>
                <span className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">{step.hint}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}