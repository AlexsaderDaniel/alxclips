import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";
import { handleSetPassword } from "@/lib/email-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  return handleSetPassword(req, { pool: getPool(), cfg: configFromEnv() });
}
