import { loadConsWorkspace } from "../../../../lib/cons-workspace.server";
import { ConsPageIntro } from "../../../../components/cons/ConsPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function ConstructionFieldPage() {
  const ws = await loadConsWorkspace();
  return (
    <main>
      <ConsPageIntro
        title="Field progress"
        description="Reported progress is not verified progress. Verifications are one per report by a different actor. Delays record impact — they do not decide contractual outcomes."
      />
      <DataTable
        title="Activities"
        result={ws.activities}
        columns={[
          { key: "code", label: "Code" },
          { key: "name", label: "Name" },
          { key: "progress_method", label: "Method" },
          { key: "planned_end_on", label: "Planned end" },
        ]}
        testId="cons-activities-table"
      />
      <DataTable
        title="Progress reports"
        result={ws.display.progressReports}
        columns={[
          { key: "activity_label", label: "Activity" },
          { key: "reported_on", label: "Date" },
          { key: "reported_percentage", label: "%" },
          { key: "progress_method", label: "Method" },
        ]}
      />
      <DataTable
        title="Delays"
        result={ws.display.delays}
        columns={[
          { key: "activity_label", label: "Activity" },
          { key: "reported_on", label: "Date" },
          { key: "cause", label: "Cause" },
          { key: "duration_days", label: "Duration (d)" },
          { key: "schedule_impact_days", label: "Impact (d)" },
        ]}
        testId="cons-delays-table"
      />
      {ws.recordProgress ? (
        <ApiForm
          title="Report progress"
          endpoint="/api/bomi/construction/progress-reports"
          nodes={ws.nodes}
          scope={false}
          fields={[
            {
              name: "activityId",
              label: "Activity",
              required: true,
              type: "entity",
              entityOptions: ws.activityOpts,
            },
            { name: "reportedOn", label: "Reported on (YYYY-MM-DD)", required: true },
            { name: "quantity", label: "Quantity", type: "number", required: true, min: "0" },
            {
              name: "percentage",
              label: "Percentage",
              type: "number",
              required: true,
              min: "0",
              max: "100",
            },
            {
              name: "method",
              label: "Method",
              type: "select",
              required: true,
              options: ["percentage", "quantity", "milestone"],
            },
            { name: "note", label: "Note" },
          ]}
          submitLabel="Submit report"
        />
      ) : null}
      {ws.verifyProgress ? (
        <ApiForm
          title="Verify progress report"
          endpoint="/api/bomi/construction/progress-verifications"
          nodes={ws.nodes}
          scope={false}
          fields={[
            {
              name: "reportId",
              label: "Progress report",
              required: true,
              type: "entity",
              entityOptions: ws.reportOpts,
            },
            {
              name: "outcome",
              label: "Outcome",
              type: "select",
              required: true,
              options: ["accepted", "accepted_with_observations", "rejected"],
            },
            { name: "quantity", label: "Verified quantity", type: "number", required: true, min: "0" },
            {
              name: "percentage",
              label: "Verified %",
              type: "number",
              required: true,
              min: "0",
              max: "100",
            },
            { name: "note", label: "Note" },
          ]}
          submitLabel="Record verification"
        />
      ) : null}
      {ws.recordDelay ? (
        <ApiForm
          title="Record delay"
          endpoint="/api/bomi/construction/delays"
          nodes={ws.nodes}
          fields={[
            {
              name: "activityId",
              label: "Activity",
              required: true,
              type: "entity",
              entityOptions: ws.activityOpts,
            },
            { name: "reportedOn", label: "Reported on (YYYY-MM-DD)", required: true },
            { name: "cause", label: "Cause", required: true },
            { name: "responsiblePartyLabel", label: "Responsible party" },
            {
              name: "durationDays",
              label: "Duration (days)",
              type: "number",
              required: true,
              min: "1",
              step: "1",
            },
            {
              name: "scheduleImpactDays",
              label: "Schedule impact (days)",
              type: "number",
              required: true,
              min: "0",
              step: "1",
            },
            { name: "mitigation", label: "Mitigation" },
          ]}
          submitLabel="Record delay"
        />
      ) : null}
    </main>
  );
}