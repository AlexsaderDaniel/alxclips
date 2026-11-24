import { handleMomentDetail } from "@/lib/moments";
import { momentDeps } from "@/lib/wire";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleMomentDetail(req, id, momentDeps());
}
