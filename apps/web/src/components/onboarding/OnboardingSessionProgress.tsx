import Link from "next/link";

export function OnboardingSessionProgress({
  sessionId,
  businessLabel,
}: {
  sessionId: string;
  businessLabel: string;
}) {
  const base = `/onboarding/${sessionId}`;
  const steps = [
    {
      href: `${base}/business`,
      title: "Business identity",
      detail: "Legal entity (registered name) vs operating business (trading name), profile, and owner contact.",
    },
    {
      href: `${base}/activities`,
      title: "Business activities",
      detail: "Select the industry modules this operating business actually performs (required before activation; no silent defaults).",
    },
    {
      href: `${base}/locations`,
      title: "Locations",
      detail: "Proposed site name used when the organisation chain is created at activation.",
    },
    {
      href: `${base}/people`,
      title: "Client administrator",
      detail: "Which BOMI login receives the first owner-grade grants for this business after activation.",
    },
    {
      href: base,
      title: "Workspace",
      detail: "Sources, references, session owner transfer, save marker, and submit for review.",
    },
    {
      href: `${base}/review`,
      title: "Review & activate",
      detail: "Owner approval, then BOMI activation creates the brand/org tree. Add staff under Management.",
    },
  ];

  return (
    <nav
      aria-label="Onboarding steps"
      className="mb-8 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
    >
      <p className="text-sm font-semibold text-[var(--bomi-ink)]">
        Setup path for {businessLabel}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
        Session login owner is who controls this draft in BOMI (often your implementation admin). Business
        owner and CEO/chairman roles are captured separately and reflected in grants after activation.
      </p>
      <ol className="mt-4 space-y-3">
        {steps.map((step, index) => (
          <li key={step.href} className="flex gap-3 text-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bomi-surface-raised)] text-xs font-semibold text-[var(--bomi-copper)]">
              {index + 1}
            </span>
            <div>
              <Link href={step.href} className="bomi-focus-ring font-semibold text-[var(--bomi-copper)] hover:underline">
                {step.title}
              </Link>
              <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </nav>
  );
}