import { handleListMoments } from "@/lib/moments";
import { momentDeps } from "@/lib/wire";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleListMoments(req, momentDeps());
}