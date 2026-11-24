import { getPool } from "@/lib/db";
import { handleListVersions } from "@/lib/project-routes";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleListVersions(req, id, { pool: getPool() });
}
