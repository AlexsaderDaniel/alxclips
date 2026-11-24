import { getPool } from "@/lib/db";
import { handleClipNow } from "@/lib/monitors";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleClipNow(req, id, { pool: getPool() });
}
