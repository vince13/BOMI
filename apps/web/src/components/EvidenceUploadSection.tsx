"use client";

import { useRouter } from "next/navigation";
import type { NodeChoice } from "../lib/organisation.server";
import { EvidenceUploadField } from "./EvidenceUploadField";

export function EvidenceUploadSection({ nodes }: { nodes: readonly NodeChoice[] }) {
  const router = useRouter();
  if (nodes.length === 0) {
    return (
      <p className="text-sm text-[var(--bomi-text-muted)]" role="status">
        No organisational scope is visible for evidence capture.
      </p>
    );
  }
  return (
    <EvidenceUploadField
      nodes={nodes}
      onRegistered={() => {
        router.refresh();
      }}
    />
  );
}