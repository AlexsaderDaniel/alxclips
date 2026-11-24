// Gera o JSON que a página de teste do editor envia por postMessage (alx:load).
// Uso: pnpm exec tsx scripts/editor-fixture.ts <saida.json> <url-do-video>
import { writeFileSync } from "node:fs";
import example from "../packages/project/test/fixtures/exemplo-corte.v1.json" with { type: "json" };
import { toOpenReel } from "../packages/openreel-adapter/src/index";

const [out, mediaUrl] = process.argv.slice(2);
if (!out || !mediaUrl) throw new Error("uso: editor-fixture.ts <saida.json> <url-do-video>");
const p: any = structuredClone(example);
p.assets[0].durationMs = 12000;
p.tracks[0].clips[0].inMs = 1000;
p.tracks[0].clips[0].outMs = 9000;
writeFileSync(out, JSON.stringify({ project: toOpenReel(p), alx: p, media: { [p.assets[0].id]: mediaUrl } }));
