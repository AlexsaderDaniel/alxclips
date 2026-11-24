import { notFound } from "next/navigation";
import { toOpenReel } from "@alx/openreel-adapter";
import { readProject } from "@alx/project";
import { getPool } from "@/lib/db";
import { isUuid } from "@/lib/http";
import { mediaUrls } from "@/lib/editor-bridge";
import { requirePageSession } from "@/lib/page-session";
import { EditorHost } from "./editor-host";

export const dynamic = "force-dynamic";

export default async function EditorPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const s = await requirePageSession();
  if (!isUuid(projectId)) notFound();
  const row = (
    await getPool().query("SELECT doc, revision FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, s.userId])
  ).rows[0];
  if (!row) notFound();
  const project = readProject(row.doc);
  return (
    <EditorHost
      projectId={projectId}
      initialRevision={row.revision}
      project={project}
      orProject={toOpenReel(project)}
      media={mediaUrls(project.assets.map((a) => a.id))}
    />
  );
}
