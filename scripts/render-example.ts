// Renderiza o projeto de exemplo com uma fonte sintética (lavfi) para ver o resultado do render.
// Uso: pnpm exec tsx scripts/render-example.ts <saida.mp4>
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import example from "../packages/project/test/fixtures/exemplo-corte.v1.json" with { type: "json" };
import { renderProject } from "../packages/render/src/index";

const out = process.argv[2];
if (!out) throw new Error("uso: render-example.ts <saida.mp4>");
const dir = mkdtempSync(join(tmpdir(), "alx-ex-"));
const src = join(dir, "fonte.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "45", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", src]);
const doc: any = structuredClone(example);
doc.tracks.push({
  id: "t_text", kind: "text", name: "Texto", muted: false, locked: false,
  clips: [{ type: "text", id: "c_t", startMs: 500, durationMs: 3000, text: "GG: 'ez' 100%", style: { fontSize: 0.06, color: "#FFE600", strokeColor: "#000000", strokeWidth: 4, x: 0.5, y: 0.2 }, createdBy: { kind: "user", actor: "user" } }],
});
const r = await renderProject(doc, () => src, out, { onProgress: (p) => process.stdout.write(`\r${p}%`) });
console.log(`\npronto: ${out} (${r.durationMs} ms)`);
