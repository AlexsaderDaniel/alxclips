import { handlePlan } from "@/lib/admin";
import { getPool } from "@/lib/db";
import { billingFromEnv } from "@alx/billing";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handlePlan(req, { pool: getPool(), billing: billingFromEnv(getPool()) });
}
