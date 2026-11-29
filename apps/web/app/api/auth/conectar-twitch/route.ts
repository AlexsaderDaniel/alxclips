import { handleLinkTwitch } from "@/lib/auth";
import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  return handleLinkTwitch(req, { pool: getPool(), cfg: configFromEnv() });
}
