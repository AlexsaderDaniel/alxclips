import { handleJoinCuts } from "@/lib/join-cuts";
import { momentDeps } from "@/lib/wire";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handleJoinCuts(req, momentDeps());
}
