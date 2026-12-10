import { WorkspacePageIntro } from "../WorkspacePageIntro";

export function FbPageIntro({ title, description }: { title: string; description: string }) {
  return (
    <WorkspacePageIntro eyebrow="Food & beverage" title={title} description={description} />
  );
}