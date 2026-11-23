import { getPool } from "@/lib/db";
import { handleUpdateProfile } from "@/lib/profiles";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleUpdateProfile(req, id, { pool: getPool() });
}