import { handleLedger } from "@/lib/account";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleLedger(req, { pool: getPool() });
}
