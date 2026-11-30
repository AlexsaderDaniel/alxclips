import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";
import { handlePasswordLink } from "@/lib/email-auth";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handlePasswordLink(req, { pool: getPool(), cfg: configFromEnv() });
}
