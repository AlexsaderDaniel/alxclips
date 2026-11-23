import { handleCallback } from "@/lib/auth";
import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  return handleCallback(req, { pool: getPool(), cfg: configFromEnv() });
}
