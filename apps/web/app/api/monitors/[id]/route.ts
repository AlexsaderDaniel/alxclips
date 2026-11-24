import { getPool } from "@/lib/db";
import { handleDeleteMonitor, handleUpdateMonitor } from "@/lib/monitors";

export const dynamic = "force-dynamic";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleDeleteMonitor(req, id, { pool: getPool() });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleUpdateMonitor(req, id, { pool: getPool() });
}
