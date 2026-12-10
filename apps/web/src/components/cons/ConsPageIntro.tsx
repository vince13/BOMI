import { WorkspacePageIntro } from "../WorkspacePageIntro";

export function ConsPageIntro({ title, description }: { title: string; description: string }) {
  return (
    <WorkspacePageIntro eyebrow="Construction" title={title} description={description} />
  );
}