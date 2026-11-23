import { getPool } from "@/lib/db";
import { handleCreateProfile, handleListProfiles } from "@/lib/profiles";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleListProfiles(req, { pool: getPool() });
}

export function POST(req: Request) {
  return handleCreateProfile(req, { pool: getPool() });
}