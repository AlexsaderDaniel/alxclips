import { getPool } from "@/lib/db";
import { handleUploadAsset } from "@/lib/uploads";
import { getS3 } from "@/lib/wire";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleUploadAsset(req, id, { pool: getPool(), s3: getS3() });
}
