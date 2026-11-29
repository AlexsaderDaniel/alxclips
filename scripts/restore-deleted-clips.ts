// Traz de volta cortes excluídos sem querer, a partir da cópia leve (proxies/<id>.mp4, 1080p30) que a faxina não apaga.
// O vídeo original já foi apagado pela faxina; o corte volta com a qualidade da cópia leve (no máximo 1080p, 30 quadros/s).
// Só volta o corte cujo vídeo principal tem a cópia. Aprovados voltam aprovados; pendentes voltam pendentes, com mais 48 h de validade.
// Mídia enviada pela pessoa (áudio, imagem) não tem cópia e continua indisponível no editor.
// Uso: pnpm exec tsx --env-file=.env scripts/restore-deleted-clips.ts --desde 2026-11-25T21:00:00-03:00 [--ate <data>] [--aplicar]
//      (sem --aplicar só mostra o que voltaria)
import pg from "pg";
import { createS3, proxyKey, s3ConfigFromEnv } from "../packages/storage/src/index";

const arg = (n: string) => process.argv[process.argv.indexOf(n) + 1];
const desde = process.argv.includes("--desde") ? new Date(arg("--desde")) : null;
const ate = process.argv.includes("--ate") ? new Date(arg("--ate")) : new Date();
const aplicar = process.argv.includes("--aplicar");
if (!desde || Number.isNaN(desde.getTime()) || Number.isNaN(ate.getTime())) {
  console.error("Informe --desde com uma data (ex.: 2026-11-25T21:00:00-03:00).");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
const PENDING_TTL_H = Number(process.env.CUT_PENDING_TTL_H ?? 48);

const projects = (
  await pool.query(
    `SELECT p.id, p.title, p.moment_id, m.state
     FROM projects p JOIN moments m ON m.id = p.moment_id
     WHERE p.deleted_at >= $1 AND p.deleted_at <= $2 AND m.state IN ('pending','approved')
     ORDER BY p.deleted_at`,
    [desde, ate],
  )
).rows as { id: string; title: string; moment_id: string; state: "pending" | "approved" }[];

let voltam = 0;
let semCopia = 0;
for (const p of projects) {
  const assets = (await pool.query("SELECT id, storage_key, kind FROM assets WHERE project_id = $1 ORDER BY created_at", [p.id])).rows as { id: string; storage_key: string; kind: string }[];
  const videos = assets.filter((a) => a.kind === "video");
  const copies = new Map<string, Buffer>();
  for (const a of videos) {
    try {
      copies.set(a.id, await s3.get(proxyKey(a.id)));
    } catch {
      /* sem cópia */
    }
  }
  const main = videos[0];
  if (!main || !copies.has(main.id)) {
    semCopia++;
    console.log(`  sem cópia  ${p.title} (${p.id})`);
    continue;
  }
  const outros = assets.length - copies.size;
  console.log(`  volta      ${p.title}  [${p.state}]  vídeos ${copies.size}/${videos.length}${outros ? `, ${outros} arquivo(s) enviados indisponíveis` : ""}`);
  voltam++;
  if (!aplicar) continue;
  for (const [id, body] of copies) {
    const a = videos.find((v) => v.id === id)!;
    await s3.put(a.storage_key, body);
    await pool.query(
      `UPDATE assets SET deleted_at = NULL, size_bytes = $2, expires_at = now() + CASE WHEN $3 = 'approved' THEN interval '7 days' ELSE make_interval(hours => $4) END WHERE id = $1`,
      [id, body.length, p.state, PENDING_TTL_H],
    );
  }
  await pool.query("UPDATE moments SET deleted_at = NULL WHERE id = $1", [p.moment_id]);
  await pool.query("UPDATE projects SET deleted_at = NULL, shelved_at = NULL WHERE id = $1", [p.id]);
}
console.log(JSON.stringify({ voltam, semCopia, aplicado: aplicar }));
await pool.end();
