import { apiGet } from "../../../../../../lib/api.server";
import { formatDateTime } from "../../../../../../lib/format";
import { Callout } from "../../../../../../components/Callout";
import { ContentSection } from "../../../../../../components/ContentSection";
import { PageBreadcrumbs } from "../../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../../components/PageHeader";
import {
  RecruitmentDocumentDownload,
  RecruitmentHireForm,
  RecruitmentNoteForm,
  RecruitmentStageForm,
} from "../../../../../../components/recruitment/RecruitmentActions";
import {
  RecruitmentParticipantsForm,
  RecruitmentParticipantsSummary,
  type ApplicationParticipant,
  type RecruitmentCollaborator,
} from "../../../../../../components/recruitment/RecruitmentParticipantsForm";
import { RecruitmentApplicationArchiveButton } from "../../../../../../components/recruitment/RecruitmentApplicationArchiveButton";
import { RecruitmentStageBadge } from "../../../../../../components/recruitment/RecruitmentStageBadge";
import type { JsonRecord } from "../../../../../../lib/records";

export const dynamic = "force-dynamic";

const EVENT_LABELS: Record<string, string> = {
  submitted: "Application submitted",
  stage_changed: "Stage changed",
  note_added: "Internal note added",
  archived: "Moved to archive",
  unarchived: "Restored to active register",
  assigned: "Reviewers updated",
  hire_prepared: "Onboarding prepared",
  hire_confirmed: "Hire confirmed",
};

function formatRecruitmentEventType(eventType: string): string {
  return EVENT_LABELS[eventType] ?? eventType.replaceAll("_", " ");
}

function formatConsentRecorded(application: JsonRecord): string {
  const recordedAt = application.consent_recorded_at;
  if (recordedAt) {
    return formatDateTime(recordedAt);
  }
  const ticked =
    application.consent_recorded === true || application.consent_recorded === "t";
  if (ticked) {
    return formatDateTime(application.submitted_at);
  }
  return "No consent tick recorded (optional on this vacancy)";
}

type ApplicationDetail = {
  application: JsonRecord;
  notes: JsonRecord[];
  documents: JsonRecord[];
  events: JsonRecord[];
  participants: ApplicationParticipant[];
};

export default async function RecruitmentApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await apiGet<ApplicationDetail>(`/api/v1/recruitment/applications/${id}`);
  const application = detail.ok ? detail.data.application : {};
  const notes = detail.ok ? detail.data.notes : [];
  const documents = detail.ok ? detail.data.documents : [];
  const events = detail.ok ? detail.data.events : [];
  const participants = detail.ok ? detail.data.participants ?? [] : [];
  const isArchived = Boolean(application.archived_at);
  const scopeType = String(application.scope_type ?? "business");
  const scopeId = String(application.scope_id ?? application.business_id ?? "");
  const collaborators = scopeId
    ? await apiGet<RecruitmentCollaborator[]>(
        `/api/v1/recruitment/collaborators?scopeType=${encodeURIComponent(scopeType)}&scopeId=${encodeURIComponent(scopeId)}`,
      )
    : { ok: false as const, message: "" };

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/applications", label: "Applications" },
          { href: `/management/recruitment/applications/${id}`, label: "Application" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title={String(application.full_name ?? "Application")}
        description="Review the candidate, keep internal notes private, and start workforce onboarding only after a confirmed hire."
      />
      {!detail.ok ? (
        <Callout tone="warn" title="Application could not be loaded">
          {detail.message}
        </Callout>
      ) : null}
      {isArchived ? (
        <Callout tone="info" title="Archived application">
          This record is in the archive register
          {application.archived_at ? ` since ${formatDateTime(application.archived_at)}` : ""}. Restore it
          to include it in active pipeline counts again.
        </Callout>
      ) : null}
      <ContentSection title="Applicant">
        <dl className="grid gap-3 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Email</dt>
            <dd>{String(application.email ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Phone</dt>
            <dd>{String(application.phone ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Position</dt>
            <dd>{String(application.opening_title ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Submitted</dt>
            <dd>{formatDateTime(application.submitted_at)}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Stage</dt>
            <dd>
              <RecruitmentStageBadge stage={String(application.stage ?? "new")} />
            </dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Location</dt>
            <dd>{String(application.location ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Experience</dt>
            <dd>{String(application.experience ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Availability</dt>
            <dd>{String(application.availability ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Current or most recent role</dt>
            <dd>{String(application.current_role ?? "Not provided")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Portfolio or CV link</dt>
            <dd className="break-all">{String(application.portfolio_url ?? "None submitted")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Reference</dt>
            <dd>{String(application.public_reference ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Privacy notice</dt>
            <dd>{String(application.privacy_notice_version ?? "")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Consent recorded</dt>
            <dd>{formatConsentRecorded(application)}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Submission path</dt>
            <dd>{application.is_test === true || application.is_test === "t" ? "Controlled test application" : "Applicant submission"}</dd>
          </div>
        </dl>
        <div className="mt-4">
          <RecruitmentParticipantsSummary participants={participants} />
        </div>
        <p className="mt-4 whitespace-pre-wrap text-sm">{String(application.message ?? "")}</p>
        <div className="mt-6 border-t border-[var(--bomi-border)] pt-4">
          <RecruitmentApplicationArchiveButton applicationId={id} archived={isArchived} />
        </div>
      </ContentSection>
      <ContentSection title="Supporting documents">
        {documents.length === 0 ? (
          <p className="text-sm text-[var(--bomi-text-muted)]">
            No private CV is stored for this application.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {documents.map((document) => (
              <li key={String(document.id)}>
                <RecruitmentDocumentDownload
                  applicationId={id}
                  documentId={String(document.id)}
                  fileName={`${String(document.file_name)} · ${String(document.content_type)}`}
                />
              </li>
            ))}
          </ul>
        )}
      </ContentSection>
      <ContentSection
        title="Reviewers and followers"
        description="Assign people who manage this application and others who may follow the hiring process read-only."
      >
        {collaborators.ok ? (
          <RecruitmentParticipantsForm
            applicationId={id}
            collaborators={collaborators.data}
            participants={participants}
          />
        ) : (
          <p className="text-sm text-[var(--bomi-text-muted)]">{collaborators.message}</p>
        )}
      </ContentSection>
      <ContentSection title="Stage">
        <RecruitmentStageForm applicationId={id} currentStage={String(application.stage ?? "new")} />
      </ContentSection>
      <ContentSection title="Internal notes">
        <ul className="mb-4 space-y-3 text-sm">
          {notes.map((note) => (
            <li key={String(note.id)} className="rounded-md border border-[var(--bomi-border)] p-3">
              <p>{String(note.note)}</p>
              {note.interview_outcome ? <p>Interview: {String(note.interview_outcome)}</p> : null}
              {note.offer_decision ? <p>Offer: {String(note.offer_decision)}</p> : null}
            </li>
          ))}
        </ul>
        <RecruitmentNoteForm applicationId={id} />
      </ContentSection>
      <ContentSection title="History">
        <ul className="space-y-2 text-sm">
          {events.map((event) => (
            <li key={String(event.id)} className="text-[var(--bomi-text-muted)]">
              <span className="text-[var(--bomi-ink)]">{formatDateTime(event.occurred_at)}</span>
              {" · "}
              <span className="text-[var(--bomi-ink)]">
                {formatRecruitmentEventType(String(event.event_type ?? ""))}
              </span>
              {event.to_stage ? ` → ${String(event.to_stage).replaceAll("_", " ")}` : ""}
              {event.actor_user_account_id
                ? ` · ${String(event.actor_display_name ?? "Unknown user")}`
                : ""}
            </li>
          ))}
        </ul>
      </ContentSection>
      <ContentSection title="Workforce onboarding">
        <RecruitmentHireForm
          applicationId={id}
          legalName={String(application.full_name ?? "")}
          email={String(application.email ?? "")}
          scopeId={String(application.scope_id ?? application.business_id ?? "")}
          hired={String(application.stage ?? "") === "hired"}
        />
      </ContentSection>
    </div>
  );
}
