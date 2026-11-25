import { handleDeleteRecurringCost, handleUpdateRecurringCost } from "@/lib/admin";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleUpdateRecurringCost(req, id, { pool: getPool() });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleDeleteRecurringCost(req, id, { pool: getPool() });
}
