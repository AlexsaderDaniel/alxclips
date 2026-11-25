import { handleCreateRecurringCost } from "@/lib/admin";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handleCreateRecurringCost(req, { pool: getPool() });
}
