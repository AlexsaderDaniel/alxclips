import { getPool } from "@/lib/db";
import { handleVoice, localSynth } from "@/lib/voice";

export const dynamic = "force-dynamic";

const synth = localSynth();

export function POST(req: Request) {
  return handleVoice(req, { synth, pool: getPool() });
}
