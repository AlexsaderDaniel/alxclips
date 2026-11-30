import { getPool } from "@/lib/db";
import { handleName } from "@/lib/profile";

export const dynamic = "force-dynamic";

export function PATCH(req: Request) {
  return handleName(req, { pool: getPool() });
}
