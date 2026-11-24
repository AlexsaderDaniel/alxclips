import { getPool } from "@/lib/db";
import { handleResumeMonitor } from "@/lib/monitors";
import { startForUser } from "@/lib/wire";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleResumeMonitor(req, id, { pool: getPool(), start: startForUser() });
}
