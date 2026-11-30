import { billingDepsFromEnv, handleRefund } from "@/lib/billing";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleRefund(req, id, billingDepsFromEnv(getPool()));
}
