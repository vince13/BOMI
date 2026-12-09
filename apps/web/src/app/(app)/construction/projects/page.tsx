import { loadConsWorkspace } from "../../../../lib/cons-workspace.server";
import { ConsPageIntro } from "../../../../components/cons/ConsPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function ConstructionProjectsPage() {
  const ws = await loadConsWorkspace();
  return (
    <main>
      <ConsPageIntro
        title="Projects & sites"
        description="Projects are proposed until a separate authorisation cites workflow. Sites label work areas — they are not legal entities."
      />
      <DataTable
        title="Projects"
        result={ws.projects}
        columns={[
          { key: "project_code", label: "Code" },
          { key: "name", label: "Name" },
          { key: "client_label", label: "Client" },
          { key: "project_type", label: "Type" },
        ]}
        testId="cons-projects-table"
      />
      <DataTable
        title="Sites"
        result={ws.display.sites}
        columns={[
          { key: "project_label", label: "Project" },
          { key: "site_code", label: "Site code" },
          { key: "name", label: "Name" },
        ]}
        testId="cons-sites-table"
      />
      {ws.manageProjects ? (
        <ApiForm
          title="Propose project"
          endpoint="/api/bomi/construction/projects"
          nodes={ws.nodes}
          fields={[
            { name: "projectCode", label: "Project code", required: true },
            { name: "name", label: "Project name", required: true },
            { name: "clientLabel", label: "Client label", required: true },
            { name: "projectType", label: "Project type", required: true },
            { name: "contractType", label: "Contract type" },
            { name: "locationNote", label: "Location note" },
            { name: "proposedStartOn", label: "Proposed start (YYYY-MM-DD)" },
            { name: "proposedEndOn", label: "Proposed end (YYYY-MM-DD)" },
          ]}
          submitLabel="Record project"
        />
      ) : null}
      {ws.manageSites ? (
        <ApiForm
          title="Add site"
          endpoint="/api/bomi/construction/sites"
          nodes={ws.nodes}
          fields={[
            {
              name: "projectId",
              label: "Project",
              required: true,
              type: "remoteEntity",
              remoteListKind: "cons-projects",
            },
            { name: "siteCode", label: "Site code", required: true },
            { name: "name", label: "Site name", required: true },
            { name: "accessNote", label: "Access note" },
          ]}
          submitLabel="Add site"
        />
      ) : null}
      {ws.manageScope ? (
        <>
          <DataTable
            title="WBS nodes"
            result={ws.wbsNodes}
            columns={[
              { key: "code", label: "Code" },
              { key: "name", label: "Name" },
            ]}
          />
          <ApiForm
            title="Add WBS node"
            endpoint="/api/bomi/construction/wbs-nodes"
            nodes={ws.nodes}
            fields={[
              {
                name: "projectId",
                label: "Project",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-projects",
              },
              { name: "code", label: "WBS code", required: true },
              { name: "name", label: "Name", required: true },
            ]}
            submitLabel="Add WBS node"
          />
          <ApiForm
            title="Add work package"
            endpoint="/api/bomi/construction/work-packages"
            nodes={ws.nodes}
            fields={[
              {
                name: "projectId",
                label: "Project",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-projects",
              },
              {
                name: "wbsNodeId",
                label: "WBS node",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-wbs-nodes",
              },
              { name: "code", label: "Package code", required: true },
              { name: "name", label: "Name", required: true },
            ]}
            submitLabel="Add work package"
          />
          <ApiForm
            title="Add activity"
            endpoint="/api/bomi/construction/activities"
            nodes={ws.nodes}
            fields={[
              {
                name: "workPackageId",
                label: "Work package",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-work-packages",
              },
              { name: "code", label: "Activity code", required: true },
              { name: "name", label: "Name", required: true },
              { name: "plannedStartOn", label: "Planned start (YYYY-MM-DD)", required: true },
              { name: "plannedEndOn", label: "Planned end (YYYY-MM-DD)", required: true },
              {
                name: "durationDays",
                label: "Duration (days)",
                type: "number",
                required: true,
                min: "1",
                step: "1",
              },
              {
                name: "method",
                label: "Progress method",
                type: "select",
                required: true,
                options: ["percentage", "quantity", "milestone"],
              },
              { name: "acceptanceCriteria", label: "Acceptance criteria", required: true },
            ]}
            submitLabel="Add activity"
          />
        </>
      ) : null}
    </main>
  );
}