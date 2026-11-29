import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";
import { handlePasswordLogin } from "@/lib/email-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  return handlePasswordLogin(req, { pool: getPool(), cfg: configFromEnv() });
}
