import { getPool } from "@/lib/db";
import { handleRestoreVersion } from "@/lib/project-routes";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string; rev: string }> }) {
  const { id, rev } = await ctx.params;
  return handleRestoreVersion(req, id, rev, { pool: getPool() });
}
