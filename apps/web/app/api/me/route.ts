import { getPool } from "@/lib/db";
import { handleMe } from "@/lib/me";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleMe(req, { pool: getPool() });
}
