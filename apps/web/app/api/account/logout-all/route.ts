import { configFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";
import { handleLogoutAll } from "@/lib/profile";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handleLogoutAll(req, { pool: getPool(), secureCookies: configFromEnv().secureCookies });
}
