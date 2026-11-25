// Com --refazer, recria também as que já existem (use depois de mudar a qualidade do proxy em cutter/proxy.ts).
// Cria a cópia leve (proxy 1080p30) dos cortes que ainda não têm; os novos já saem com ela. Sem proxy a prévia do editor usa o original (mais pesado).
// Só acrescenta arquivos em proxies/<id>.mp4: o original e o banco não mudam.
// Uso: pnpm exec tsx --env-file=.env scripts/backfill-proxies.ts   (precisa do Docker no ar e do ffmpeg)
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { makeProxy } from "../apps/worker/src/cutter/proxy";
import { createS3, proxyKey, s3ConfigFromEnv } from "../packages/storage/src/index";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
const dir = mkdtempSync(join(tmpdir(), "alx-proxy-"));
const src = join(dir, "in.mp4");
const out = join(dir, "proxy.mp4");

const rows = (await pool.query("SELECT id, storage_key FROM assets WHERE kind = 'video' AND deleted_at IS NULL ORDER BY created_at DESC")).rows;
let feitos = 0;
let jaTinham = 0;
for (const r of rows) {
  if (!process.argv.includes("--refazer")) {
    try {
      await s3.get(proxyKey(r.id));
      jaTinham++;
      continue;
    } catch {
      /* não tem: faz */
    }
  }
  try {
    writeFileSync(src, await s3.get(r.storage_key));
    await makeProxy(src, out);
    await s3.put(proxyKey(r.id), readFileSync(out));
    feitos++;
  } catch (e) {
    console.warn(`pulei ${r.id}: ${(e as Error).message.split("\n")[0]}`);
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(JSON.stringify({ total: rows.length, feitos, jaTinham }));
await pool.end();
