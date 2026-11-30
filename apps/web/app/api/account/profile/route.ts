import { getPool } from "@/lib/db";
import { handleProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export function PATCH(req: Request) {
  return handleProfile(req, { pool: getPool() });
}
