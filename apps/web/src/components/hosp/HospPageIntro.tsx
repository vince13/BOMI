import { WorkspacePageIntro } from "../WorkspacePageIntro";

export function HospPageIntro({ title, description }: { title: string; description: string }) {
  return (
    <WorkspacePageIntro eyebrow="Hospitality" title={title} description={description} />
  );
}