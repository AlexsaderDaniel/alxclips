import { handleCreateLimit } from "@/lib/admin";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handleCreateLimit(req, { pool: getPool() });
}
