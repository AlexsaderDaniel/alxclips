import { handlePlan } from "@/lib/admin";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handlePlan(req, { pool: getPool() });
}
