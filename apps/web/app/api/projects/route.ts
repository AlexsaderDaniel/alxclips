import { handleListProjects } from "@/lib/account";
import { getPool } from "@/lib/db";
import { handleCreateProject } from "@/lib/project-routes";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleListProjects(req, { pool: getPool() });
}

export function POST(req: Request) {
  return handleCreateProject(req, { pool: getPool() });
}
