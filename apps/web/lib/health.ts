/**
 * Saúde do sistema (admin): cada serviço é checado de verdade, com prazo, e um não derruba a resposta dos outros.
 * As sondas de fora (armazenamento, disco, memória) entram como funções para o teste.
 */
import { readdir, stat, statfs } from "node:fs/promises";
import { connect } from "node:net";
import { freemem, totalmem } from "node:os";
import { join } from "node:path";
import type { Pool } from "pg";
import { mpClient, mpFromEnv } from "@alx/billing";
import { createS3, s3ConfigFromEnv } from "@alx/storage";
import { singletonHeld } from "@alx/worker/singleton";

export type HealthState = "ok" | "warn" | "down";
export type HealthCheck = { id: string; label: string; state: HealthState; detail: string };
export type HealthDeps = {
  pool: Pool;
  redisUrl: string;
  realtimeUrl: string;
  storagePing: () => Promise<unknown>;
  disk: () => Promise<{ free: number; total: number }>;
  memory: () => { free: number; total: number };
  /** Chamada de teste ao Mercado Pago; null = pagamento desligado. */
  payments: (() => Promise<unknown>) | null;
  /** Pasta das cópias do banco; sem ela (ou se não existir) não há cópia automática para mostrar. */
  backupDir?: string;
  timeoutMs?: number;
};
type Result = { state: HealthState; detail: string };

const ok = (detail: string): Result => ({ state: "ok", detail });
const gb = (bytes: number) =>
  bytes < 1024 ** 3 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${(bytes / 1024 ** 3).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB`;
const ago = (ms: number) => (ms < 3600_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : ms < 172_800_000 ? `${Math.round(ms / 3600_000)} h` : `${Math.round(ms / 86_400_000)} dias`);

/** Um PING cru no Redis: não precisa de biblioteca. "Sem senha" na resposta também prova que está de pé. */
function redisPing(url: string, timeoutMs: number): Promise<void> {
  const u = new URL(url);
  return new Promise((res, rej) => {
    const socket = connect({ host: u.hostname, port: Number(u.port || 6379) }, () => socket.write("PING\r\n"));
    const end = (err?: Error) => (socket.destroy(), err ? rej(err) : res());
    socket.setTimeout(timeoutMs, () => end(new Error("sem resposta")));
    socket.once("data", (d) => end(/^(\+PONG|-NOAUTH)/.test(String(d)) ? undefined : new Error("resposta inesperada")));
    socket.once("error", end);
  });
}

const space = (free: number, total: number, warn: number, down: number): Result => {
  const share = total > 0 ? free / total : 0;
  return { state: share < down ? "down" : share < warn ? "warn" : "ok", detail: `${gb(free)} livres de ${gb(total)}` };
};

async function backup(dir: string | undefined): Promise<Result> {
  if (!dir) return { state: "down", detail: "Ainda não há cópia de segurança automática." };
  const files = await readdir(dir).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return null;
    throw err;
  });
  if (!files) return { state: "down", detail: "Ainda não há cópia de segurança automática." };
  // só arquivos prontos (scripts/vps/backup.sh renomeia para .dump depois de conferir); só olha a data, não lê o conteúdo
  const times = await Promise.all(files.filter((f) => f.endsWith(".dump")).map(async (f) => (await stat(join(dir, f))).mtimeMs));
  if (!times.length) return { state: "down", detail: "Nenhuma cópia pronta ainda." };
  const age = Date.now() - Math.max(...times);
  // a cópia é diária: passou de 30 h, uma falhou
  return { state: age > 30 * 3600_000 ? "warn" : "ok", detail: `Última cópia do banco há ${ago(age)}.` };
}

export function checkHealth(d: HealthDeps): Promise<HealthCheck[]> {
  const timeout = d.timeoutMs ?? 3000;
  const run = async (id: string, label: string, check: () => Promise<Result>): Promise<HealthCheck> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<Result>((res) => (timer = setTimeout(() => res({ state: "down", detail: "Não respondeu a tempo." }), timeout)));
    // o erro técnico fica no registro do servidor; a tela só diz o que parou
    const failed = (err: unknown): Result => (console.error(`saúde ${id}: ${(err as Error).message}`), { state: "down", detail: "Não está respondendo." });
    const result = await Promise.race([check().catch(failed), late]);
    clearTimeout(timer);
    return { id, label, ...result };
  };
  return Promise.all([
    run("site", "Site", async () => ok(`No ar há ${ago(process.uptime() * 1000)}.`)),
    run("worker", "Gravador das lives", async () => {
      if (!(await singletonHeld(d.pool, "worker"))) return { state: "down", detail: "O gravador não está ligado: nenhuma live está sendo gravada." };
      const n = (await d.pool.query("SELECT count(*)::int AS n FROM monitors WHERE status = 'running'")).rows[0].n as number;
      return ok(n === 1 ? "Ligado, gravando 1 live." : `Ligado, gravando ${n} lives.`);
    }),
    run("realtime", "Tempo real", async () => {
      await fetch(d.realtimeUrl, { signal: AbortSignal.timeout(timeout) }); // qualquer resposta prova que o processo está de pé
      return ok("Avisando os cortes novos na hora.");
    }),
    run("database", "Banco de dados", async () => {
      const start = Date.now();
      const size = (await d.pool.query("SELECT pg_database_size(current_database())::bigint AS s")).rows[0].s as string;
      return ok(`Respondeu em ${Date.now() - start} ms · ocupa ${gb(Number(size))}.`);
    }),
    run("queue", "Fila de exportação", async () => {
      await redisPing(d.redisUrl, timeout);
      return ok("Recebendo pedidos.");
    }),
    run("storage", "Armazenamento dos vídeos", async () => {
      await d.storagePing();
      return ok("Guardando e entregando os vídeos.");
    }),
    run("mercadopago", "Pagamentos (Mercado Pago)", async () => {
      if (!d.payments) return ok("Desligado: faltam as chaves.");
      await d.payments();
      return ok("Respondendo.");
    }),
    run("disk", "Disco do servidor", async () => {
      const { free, total } = await d.disk();
      return space(free, total, 0.15, 0.05);
    }),
    run("memory", "Memória do servidor", async () => {
      const { free, total } = d.memory();
      return space(free, total, 0.1, 0.03);
    }),
    run("backup", "Cópia de segurança", () => backup(d.backupDir)),
  ]);
}

/** As sondas reais deste servidor. */
export function healthDeps(pool: Pool): HealthDeps {
  const mp = mpFromEnv();
  return {
    pool,
    redisUrl: process.env.REDIS_URL ?? "redis://localhost:6380",
    realtimeUrl: `http://127.0.0.1:${Number(process.env.REALTIME_PORT ?? 3001)}/`,
    storagePing: () => createS3(s3ConfigFromEnv()).ping(),
    payments: mp ? () => mpClient(mp.accessToken).ping() : null,
    disk: async () => {
      const s = await statfs(process.cwd());
      return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
    },
    memory: () => ({ free: freemem(), total: totalmem() }),
    backupDir: process.env.BACKUP_DIR || "/var/backups/alxclips", // a mesma pasta do scripts/vps/backup.sh
  };
}
