import { getPool } from "@/lib/db";
import { handleDeleteProject, handleGetProject, handleRenameProject, handleSaveProject } from "@/lib/project-routes";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleGetProject(req, id, { pool: getPool() });
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleSaveProject(req, id, { pool: getPool() });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleDeleteProject(req, id, { pool: getPool() });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handleRenameProject(req, id, { pool: getPool() });
}
