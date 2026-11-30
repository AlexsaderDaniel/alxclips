/**
 * O vigia do servidor: uma rodada e sai (o systemd chama a cada 5 minutos, `scripts/vps/agendar-vigia.sh`).
 * Roda fora do site e do worker, para não cair junto. `--teste` só manda um e-mail de teste.
 */
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { loadavg, tmpdir, totalmem, freemem, uptime } from "node:os";
import { join } from "node:path";
import { createPool } from "@alx/db";
import { checkHealth, healthDeps } from "../lib/health";
import { mailer } from "../lib/mail";
import { buildReport } from "../lib/relatorio";
import { emptyState, runVigia, type Mail, type VigiaState } from "../lib/vigia";
import { publicSite, stalledRecordings } from "../lib/vigia-checks";

const env = process.env;
// o systemd preenche STATE_DIRECTORY (/var/lib/alx)
const dir = env.STATE_DIRECTORY || join(tmpdir(), "alx-vigia");
const stateFile = join(dir, "vigia.json");
const reports = join(dir, "relatorios");
const KEEP_REPORTS = 20;

const to = env.ALERT_EMAIL?.trim();
const dev = env.NODE_ENV !== "production";
const send =
  to && env.MAIL_FROM && (env.RESEND_API_KEY || dev)
    ? (m: Mail) =>
        mailer({ siteKey: "", secretKey: "", from: env.MAIL_FROM!, resendKey: env.RESEND_API_KEY })(
          to, m.subject, m.text, undefined, m.attachment ? [m.attachment] : undefined,
        )
    : null;

const run = (bin: string, args: string[]) =>
  new Promise<string>((resolve) => execFile(bin, args, { timeout: 20_000, maxBuffer: 2_000_000 }, (err, out) => resolve(err ? `(indisponível: ${bin})` : out)));

async function main() {
  if (process.argv.includes("--teste")) {
    if (!send) throw new Error("falta ALERT_EMAIL, MAIL_FROM ou RESEND_API_KEY no .env");
    await send({ subject: "ALXclips: teste do vigia", text: "Se este e-mail chegou, os avisos do vigia estão funcionando." });
    console.log("e-mail de teste enviado");
    return;
  }
  await mkdir(reports, { recursive: true });
  const now = new Date();
  const state: VigiaState = await readFile(stateFile, "utf8").then((t) => JSON.parse(t) as VigiaState).catch(() => emptyState());
  const pool = createPool();
  pool.on("error", () => undefined); // o banco fora do ar aparece nas checagens
  try {
    const next = await runVigia(state, {
      now,
      send,
      checks: async () => {
        const url = new URL(env.WEB_REDIRECT_URI ?? "http://localhost:3000").origin;
        const [site, inside, recording] = await Promise.all([
          publicSite(url),
          checkHealth({ ...healthDeps(pool), timeoutMs: 10_000 }),
          stalledRecordings(pool, now).catch(() => null), // sem banco, o item do banco já avisa
        ]);
        // "site" da tela Saúde só diz há quanto tempo o próprio processo está no ar
        return [...site, ...inside.filter((c) => c.id !== "site"), ...(recording ? [recording] : [])];
      },
      ping: async (fail) => {
        const url = env.HEALTHCHECK_URL?.trim();
        if (!url) return;
        const res = await fetch(fail ? `${url}/fail` : url, { signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`respondeu ${res.status}`);
      },
      report: async (open, checks) => {
        const logs = await run("journalctl", ["-u", "alx-web", "-u", "alx-worker", "-u", "alx-realtime", "-u", "caddy", "--since", "1 hour ago", "-n", "150", "-o", "short-iso", "--no-pager"]);
        const machine = [
          `ligada há ${Math.round(uptime() / 3600)} h; carga ${loadavg().map((n) => n.toFixed(2)).join(" ")}`,
          `memória livre ${Math.round(freemem() / 1048576)} de ${Math.round(totalmem() / 1048576)} MB`,
          await run("df", ["-h", "/"]),
        ].join("\n");
        const text = buildReport({ now, open, checks, machine, logs, env });
        await writeFile(join(reports, `relatorio-${now.toISOString().replace(/[:.]/g, "-")}.md`), text);
        for (const old of (await readdir(reports)).sort().slice(0, -KEEP_REPORTS)) await rm(join(reports, old), { force: true });
        return text;
      },
    });
    await writeFile(`${stateFile}.novo`, JSON.stringify(next));
    await rename(`${stateFile}.novo`, stateFile); // nunca deixa a memória pela metade
  } finally {
    await pool.end().catch(() => undefined);
  }
}

main().catch((err) => {
  console.error(`vigia: ${(err as Error).message}`);
  process.exit(1);
});
