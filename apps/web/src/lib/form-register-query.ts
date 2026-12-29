const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type ParsedFormRegisterQuery = {
  status: string;
  templateCode: string;
  scopeType: string;
  scopeId: string;
  purchaseFrom: string;
  purchaseTo: string;
  createdFrom: string;
  createdTo: string;
  mine: boolean;
  q: string;
};

function readIsoDate(value: string | string[] | undefined): string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return "";
  return value;
}

function readString(value: string | string[] | undefined, max = 80): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

const STATUS_KEYS = new Set([
  "",
  "draft",
  "submitted",
  "under_review",
  "clarification_required",
  "approved",
  "rejected",
  "void",
]);

export function parseFormRegisterSearchParams(
  sp: Record<string, string | string[] | undefined>,
): ParsedFormRegisterQuery {
  const statusRaw = typeof sp.status === "string" ? sp.status : "";
  const status = STATUS_KEYS.has(statusRaw) ? statusRaw : "";
  return {
    status,
    templateCode: readString(sp.templateCode, 80),
    scopeType: readString(sp.scopeType, 40),
    scopeId: readString(sp.scopeId, 40),
    purchaseFrom: readIsoDate(sp.purchaseFrom),
    purchaseTo: readIsoDate(sp.purchaseTo),
    createdFrom: readIsoDate(sp.createdFrom),
    createdTo: readIsoDate(sp.createdTo),
    mine: sp.mine === "1",
    q: readString(sp.q, 80),
  };
}

export function buildFormRegisterApiQuery(parsed: ParsedFormRegisterQuery): string {
  const params = new URLSearchParams();
  if (parsed.status) params.set("status", parsed.status);
  if (parsed.templateCode) params.set("templateCode", parsed.templateCode);
  if (parsed.scopeType) params.set("scopeType", parsed.scopeType);
  if (parsed.scopeId) params.set("scopeId", parsed.scopeId);
  if (parsed.purchaseFrom) params.set("purchaseFrom", parsed.purchaseFrom);
  if (parsed.purchaseTo) params.set("purchaseTo", parsed.purchaseTo);
  if (parsed.createdFrom) params.set("createdFrom", parsed.createdFrom);
  if (parsed.createdTo) params.set("createdTo", parsed.createdTo);
  if (parsed.mine) params.set("mine", "1");
  if (parsed.q) params.set("q", parsed.q);
  const q = params.toString();
  return q ? `?${q}` : "";
}