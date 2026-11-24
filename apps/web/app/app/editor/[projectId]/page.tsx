import { notFound } from "next/navigation";
import { toOpenReel } from "@alx/openreel-adapter";
import { readProject } from "@alx/project";
import { getPool } from "@/lib/db";
import { isUuid } from "@/lib/http";
import { mediaUrls } from "@/lib/editor-bridge";
import { requirePageSession } from "@/lib/page-session";
import { EditorHost } from "./editor-host";

export const dynamic = "force-dynamic";

const REASON: Record<string, string> = { chat_spike: "Pico de chat", laughter: "Risada", scream: "Grito", hype: "Pico de volume", manual: "Manual" };

export default async function EditorPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const s = await requirePageSession();
  if (!isUuid(projectId)) notFound();
  const row = (
    await getPool().query("SELECT doc, revision, title FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, s.userId])
  ).rows[0];
  if (!row) notFound();
  const project = readProject(row.doc);
  const meta = project.meta;
  const origin = meta?.reason
    ? { reason: REASON[meta.reason] ?? meta.reason, score: Math.round((meta.score ?? 0) * 100), channel: (meta.origin as { channel?: string } | undefined)?.channel ?? null }
    : null;
  return (
    <EditorHost
      projectId={projectId}
      initialRevision={row.revision}
      project={project}
      orProject={toOpenReel(project)}
      media={mediaUrls(project.assets.map((a) => a.id))}
      title={row.title}
      origin={origin}
    />
  );
}
