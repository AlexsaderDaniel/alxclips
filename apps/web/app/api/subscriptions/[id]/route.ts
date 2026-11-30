import { billingDepsFromEnv, handleCancel } from "@/lib/billing";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleCancel(req, id, billingDepsFromEnv(getPool()));
}
