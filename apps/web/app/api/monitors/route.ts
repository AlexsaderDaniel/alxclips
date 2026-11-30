import { getPool } from "@/lib/db";
import { handleListMonitors, handleStartMonitor } from "@/lib/monitors";
import { liveStatus, startForUser } from "@/lib/wire";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleListMonitors(req, { pool: getPool(), live: liveStatus() });
}

export function POST(req: Request) {
  return handleStartMonitor(req, { pool: getPool(), start: startForUser() });
}