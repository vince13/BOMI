export const RECRUITMENT_STAGES = [
  "new",
  "under_review",
  "shortlisted",
  "interview",
  "offer",
  "hired",
  "rejected",
  "withdrawn",
] as const;

export type RecruitmentStage = (typeof RECRUITMENT_STAGES)[number];

export const RECRUITMENT_PIPELINE: readonly RecruitmentStage[] = [
  "new",
  "under_review",
  "shortlisted",
  "interview",
  "offer",
  "hired",
];

const ALLOWED_TRANSITIONS: Record<RecruitmentStage, readonly RecruitmentStage[]> = {
  new: ["under_review", "rejected", "withdrawn"],
  under_review: ["shortlisted", "rejected", "withdrawn"],
  shortlisted: ["interview", "rejected", "withdrawn"],
  interview: ["offer", "rejected", "withdrawn"],
  offer: ["hired", "rejected", "withdrawn"],
  hired: [],
  rejected: [],
  withdrawn: [],
};

export const CV_CONTENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const CV_MAX_BYTES = 5 * 1024 * 1024;

export function isRecruitmentStage(value: string): value is RecruitmentStage {
  return (RECRUITMENT_STAGES as readonly string[]).includes(value);
}

export function canTransitionStage(from: RecruitmentStage, to: RecruitmentStage): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function stageRequiresReason(stage: RecruitmentStage): boolean {
  return stage === "rejected" || stage === "withdrawn";
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function applicationFingerprint(input: {
  businessId: string;
  openingSlug: string;
  email: string;
}): string {
  return `${input.businessId}:${input.openingSlug.trim().toLowerCase()}:${normalizeEmail(input.email)}`;
}

export function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function publicOpeningView(opening: {
  slug: string;
  title: string;
  departmentLabel: string;
  employmentType: string | null;
  workPattern: string | null;
  locationLabel: string | null;
  summary: string;
  description: string | null;
  aboutRole?: string | null;
  responsibilities?: unknown;
  requirements?: unknown;
  niceToHave?: unknown;
  reportsTo?: string | null;
  openingsCount: number;
  salaryLabel?: string | null;
  skills?: unknown;
  experienceRequirements?: unknown;
  applicationDeadline?: string | null;
  publishedAt?: string | null;
}): Record<string, unknown> {
  return {
    slug: opening.slug,
    title: opening.title,
    department: opening.departmentLabel,
    employmentType: opening.employmentType,
    workPattern: opening.workPattern,
    location: opening.locationLabel,
    summary: opening.summary,
    description: opening.description,
    aboutRole: opening.aboutRole ?? opening.description,
    responsibilities: asStringList(opening.responsibilities),
    requirements: asStringList(opening.requirements),
    niceToHave: asStringList(opening.niceToHave),
    reportsTo: opening.reportsTo ?? null,
    openings: opening.openingsCount,
    salaryLabel: opening.salaryLabel ?? null,
    skills: asStringList(opening.skills),
    experienceRequirements: asStringList(opening.experienceRequirements),
    applicationDeadline: opening.applicationDeadline ?? null,
    publishedAt: opening.publishedAt ?? null,
  };
}

export function assertCvUpload(input: { contentType: string; byteSize: number }): void {
  if (!(CV_CONTENT_TYPES as readonly string[]).includes(input.contentType)) {
    throw new Error("CV file type is not supported.");
  }
  if (!Number.isInteger(input.byteSize) || input.byteSize < 1 || input.byteSize > CV_MAX_BYTES) {
    throw new Error("CV file size is not allowed.");
  }
}

export function privateRecruitmentObjectKey(tenantId: string, applicationId: string, documentId: string): string {
  return `${tenantId}/recruitment/${applicationId}/${documentId}`;
}

export function detectCvContentType(bytes: Buffer): (typeof CV_CONTENT_TYPES)[number] | null {
  if (bytes.length >= 4 && bytes.subarray(0, 4).toString("latin1") === "%PDF") {
    return "application/pdf";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    return "application/msword";
  }
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return null;
}

export function assertCvContent(input: {
  contentType: string;
  byteSize: number;
  bytes: Buffer;
}): void {
  assertCvUpload({ contentType: input.contentType, byteSize: input.byteSize });
  const detected = detectCvContentType(input.bytes);
  if (!detected || detected !== input.contentType) {
    throw new Error("CV file content does not match the declared type.");
  }
}

export function sanitizeCvFileName(fileName: string): string {
  const trimmed = fileName.trim().replace(/[/\\?%*:|"<>]/g, "-").slice(0, 180);
  return trimmed || "cv";
}

export function hireCreatesWorkforceRecords(): false {
  return false;
}

export function overviewCounts(stages: readonly string[]): Record<string, number> {
  const counts = {
    total: stages.length,
    new: 0,
    underReview: 0,
    shortlisted: 0,
    interviews: 0,
    offers: 0,
    hired: 0,
    rejectedOrWithdrawn: 0,
  };
  for (const stage of stages) {
    if (stage === "new") counts.new += 1;
    else if (stage === "under_review") counts.underReview += 1;
    else if (stage === "shortlisted") counts.shortlisted += 1;
    else if (stage === "interview") counts.interviews += 1;
    else if (stage === "offer") counts.offers += 1;
    else if (stage === "hired") counts.hired += 1;
    else if (stage === "rejected" || stage === "withdrawn") counts.rejectedOrWithdrawn += 1;
  }
  return counts;
}
