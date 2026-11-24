import { handleExportDownload } from "@/lib/export-routes";
import { exportDeps } from "@/lib/wire";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleExportDownload(req, id, exportDeps());
}
