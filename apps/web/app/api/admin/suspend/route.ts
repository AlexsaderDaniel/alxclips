import { handleSuspend } from "@/lib/admin";
import { getPool } from "@/lib/db";
import { billingFromEnv } from "@alx/billing";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handleSuspend(req, { pool: getPool(), billing: billingFromEnv(getPool()) });
}
