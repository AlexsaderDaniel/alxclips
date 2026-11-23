import { handleLogout } from "@/lib/auth";
import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  return handleLogout(req, { pool: getPool(), cfg: configFromEnv() });
}
