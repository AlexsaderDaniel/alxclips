import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";
import { handleLink } from "@/lib/email-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  return handleLink(req, { pool: getPool(), cfg: configFromEnv() });
}
