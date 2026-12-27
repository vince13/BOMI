export const INTELLIGENCE_TABS = [
  "start",
  "recorded",
  "ai-tasks",
  "reference",
  "admin",
] as const;

export type IntelligenceTabId = (typeof INTELLIGENCE_TABS)[number];

export function isIntelligenceTabId(value: string | undefined): value is IntelligenceTabId {
  return INTELLIGENCE_TABS.includes(value as IntelligenceTabId);
}

export function resolveIntelligenceTab(input: {
  tabParam?: string;
  initialTaskKey?: string;
  hash?: string;
}): IntelligenceTabId {
  if (input.initialTaskKey) return "ai-tasks";
  if (input.hash === "#analysis-tasks") return "ai-tasks";
  if (isIntelligenceTabId(input.tabParam)) return input.tabParam;
  return "start";
}

export const INTELLIGENCE_TAB_LABELS: Record<
  IntelligenceTabId,
  { label: string; description: string }
> = {
  start: {
    label: "Start here",
    description: "What this page is for and where to go next.",
  },
  recorded: {
    label: "Recorded notes",
    description: "Analyses written by people, linked to real records.",
  },
  "ai-tasks": {
    label: "AI analysis",
    description: "Queue and review AI findings—advice only, nothing changes automatically.",
  },
  reference: {
    label: "Labels & prompts",
    description: "Model labels and prompt versions used for human-recorded work.",
  },
  admin: {
    label: "Connections & limits",
    description: "Provider setup, usage, budgets and schedules for administrators.",
  },
};