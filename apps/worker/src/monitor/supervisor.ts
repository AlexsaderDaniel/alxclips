import type { Pool } from "pg";
import { priceOf, recordCost } from "@alx/costs";
import { monitorBlock, planState, type MonitorBlock } from "@alx/credits";

export type ChildHandle = { kill(): void; onExit(cb: (code: number | null) => void): void };

export type SupervisorDeps = {
  pool: Pool;
  spawn: (monitorId: string) => ChildHandle;
  now: () => number;
  maxConcurrent: number;
  /** Tamanho do bloco de contagem de minutos e custo (padrão 10 min; os testes de ponta a ponta usam 1 min). */
  bucketMs?: number;
  /** Dos canais informados, devolve os que estão ao vivo (um único Get Streams em lote). */
  liveChannels: (channelIds: string[]) => Promise<Set<string>>;
  log?: (line: string) => void;
};

const LIVE_POLL_MS = 30_000;
const LIVE_BATCH = 100;
const HEARTBEAT_STALE_MS = 45_000;
const DEFAULT_BUCKET_MS = 10 * 60_000;
const STABLE_MS = 120_000;
const MAX_CRASHES = 10;
const BACKOFF_MS = [5000, 10_000, 20_000, 40_000, 60_000];
const MAX_TRIALS_RECORDING = 3;
const BLOCK_MESSAGES: Record<MonitorBlock, string> = {
  plan_ended: "Seu teste ou assinatura terminou, então o monitor parou.",
  no_hours: "As horas do plano neste ciclo acabaram, então o monitor parou.",
  storage_full: "O armazenamento do plano encheu, então o monitor parou. Exclua cortes ou espere os prazos e retome.",
};
const QUEUE_PLAN = "Na fila: seu plano já está gravando o máximo de canais ao mesmo tempo. Começa sozinho quando abrir vaga.";
const QUEUE_TRIAL = "Na fila: há muitos testes gravando agora. Começa sozinho quando abrir vaga.";

type Slot = {
  handle: ChildHandle | null;
  startedAt: number;
  crashes: number;
  nextSpawnAt: number;
  exit?: { code: number | null; at: number };
};

type Row = { id: string; user_id: string; status: string; channel_id: string; hb: number | null; kind: string; max_recording: number | null };

const backoff = (crashes: number) => BACKOFF_MS[Math.min(crashes, BACKOFF_MS.length) - 1] ?? 60_000;

/** Mantém um processo filho por monitor: sobe, reinicia, mata e contabiliza minutos e custo. */
export class Supervisor {
  private slots = new Map<string, Slot>();
  private lastLivePoll: number | null = null;
  private prevTick: number | null = null;
  private runningPrev = new Set<string>();
  private ticking = false;

  constructor(private d: SupervisorDeps) {}

  private log(s: string) {
    this.d.log?.(s);
  }

  async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.run();
    } finally {
      this.ticking = false;
    }
  }

  shutdown(): void {
    for (const s of this.slots.values()) s.handle?.kill();
    this.slots.clear();
  }

  private async setStatus(id: string, status: string, error?: string) {
    await this.d.pool.query(
      `UPDATE monitors SET status = $2, error_message = $3,
         stopped_at = CASE WHEN $2 IN ('stopped','error') THEN COALESCE(stopped_at, to_timestamp($4::double precision/1000)) ELSE stopped_at END
       WHERE id = $1`,
      [id, status, error ?? null, this.d.now()],
    );
  }

  private async run() {
    const { pool } = this.d;
    const now = this.d.now();
    const ids = [...this.slots.keys()];
    const rows: Row[] = (
      await pool.query(
        `SELECT m.id, m.user_id, m.status, m.channel_id, p.kind, p.max_recording,
                floor(extract(epoch FROM m.last_heartbeat_at) * 1000)::bigint AS hb
         FROM monitors m JOIN users u ON u.id = m.user_id JOIN plans p ON p.id = u.plan_id
         WHERE m.status IN ('pending','waiting_live','running','paused') OR m.id = ANY($1::uuid[])
         ORDER BY m.started_at`,
        [ids],
      )
    ).rows.map((r) => ({ ...r, hb: r.hb === null ? null : Number(r.hb) }));
    const byId = new Map(rows.map((r) => [r.id, r]));
    const finished = new Set<string>(); // encerrados neste tick: não sobem de novo

    // 0. plano vencido ou sem horas: para o monitor (nos planos novos não se gasta crédito com horas)
    const blocks = new Map<string, MonitorBlock | null>();
    for (const r of rows) {
      if (r.kind === "legacy" || r.status === "stopped" || r.status === "error") continue;
      if (!blocks.has(r.user_id)) {
        const plan = await planState(pool, r.user_id, new Date(now));
        blocks.set(r.user_id, plan ? monitorBlock(plan) : null);
      }
      const block = blocks.get(r.user_id);
      if (!block) continue;
      await this.setStatus(r.id, "stopped", BLOCK_MESSAGES[block]);
      r.status = "stopped";
    }

    // 1. monitores que não devem mais ter filho (parados, com erro, pausados ou apagados)
    for (const [id, slot] of this.slots) {
      const row = byId.get(id);
      if (!row || row.status === "stopped" || row.status === "error" || row.status === "paused" || row.status === "waiting_live") {
        slot.handle?.kill();
        slot.handle = null;
        if (!row || row.status === "stopped" || row.status === "error") this.slots.delete(id);
      }
    }

    // 2. filhos que saíram
    for (const [id, slot] of [...this.slots]) {
      if (!slot.exit) continue;
      const { code, at } = slot.exit;
      slot.exit = undefined;
      slot.handle = null;
      if (code === 0) {
        // a live acabou: volta a aguardar e retoma sozinho quando o canal reabrir (só o usuário, com Parar, encerra de vez)
        await pool.query(`UPDATE monitors SET status = 'waiting_live', last_heartbeat_at = NULL WHERE id = $1 AND status IN ('pending','running')`, [id]);
        this.slots.delete(id);
        finished.add(id);
        continue;
      }
      if (at - slot.startedAt >= STABLE_MS) slot.crashes = 0;
      slot.crashes++;
      if (slot.crashes >= MAX_CRASHES) {
        await this.setStatus(id, "error", `O monitoramento falhou ${slot.crashes} vezes seguidas e foi interrompido.`);
        this.slots.delete(id);
        finished.add(id);
        continue;
      }
      slot.nextSpawnAt = at + backoff(slot.crashes);
      this.log(`monitor ${id}: filho caiu (código ${code}); reinício em ${backoff(slot.crashes) / 1000}s`);
    }

    // 3. quem espera a live: um Get Streams em lote a cada 30 s
    if (this.lastLivePoll === null || now - this.lastLivePoll >= LIVE_POLL_MS) {
      this.lastLivePoll = now;
      const waiting = rows.filter((r) => r.status === "waiting_live");
      if (waiting.length) {
        const channels = [...new Set(waiting.map((r) => r.channel_id))];
        const live = new Set<string>();
        try {
          for (let i = 0; i < channels.length; i += LIVE_BATCH) {
            for (const c of await this.d.liveChannels(channels.slice(i, i + LIVE_BATCH))) live.add(c);
          }
        } catch (err) {
          this.log(`falha ao consultar lives (ignorada): ${(err as Error).message}`);
        }
        if (live.size) {
          await pool.query(`UPDATE monitors SET status = 'pending' WHERE status = 'waiting_live' AND channel_id = ANY($1::text[])`, [[...live]]);
          for (const r of waiting) if (live.has(r.channel_id)) r.status = "pending";
        }
      }
    }

    // 4. heartbeat parado: mata e trata como queda
    for (const [id, slot] of this.slots) {
      const row = byId.get(id);
      if (slot.handle && row?.status === "running" && row.hb !== null && now - row.hb > HEARTBEAT_STALE_MS) {
        this.log(`monitor ${id}: heartbeat parado há ${Math.round((now - row.hb) / 1000)} s; reiniciando`);
        slot.handle.kill();
        slot.handle = null;
        slot.crashes++;
        slot.nextSpawnAt = now + backoff(slot.crashes);
      }
    }

    // 5. sobe filhos (respeitando maxConcurrent)
    let active = [...this.slots.values()].filter((s) => s.handle).length;
    for (const r of rows) {
      if (finished.has(r.id) || (r.status !== "pending" && r.status !== "running")) continue;
      let slot = this.slots.get(r.id);
      if (!slot) {
        slot = { handle: null, startedAt: 0, crashes: 0, nextSpawnAt: 0 };
        this.slots.set(r.id, slot);
      }
      if (slot.handle || now < slot.nextSpawnAt || active >= this.d.maxConcurrent) continue;
      const recording = rows.filter((x) => this.slots.get(x.id)?.handle);
      const queued =
        r.max_recording !== null && recording.filter((x) => x.user_id === r.user_id).length >= r.max_recording ? QUEUE_PLAN
        : r.kind === "trial" && recording.filter((x) => x.kind === "trial").length >= MAX_TRIALS_RECORDING ? QUEUE_TRIAL
        : null;
      if (queued) {
        await pool.query("UPDATE monitors SET status = 'pending', error_message = $2 WHERE id = $1", [r.id, queued]);
        continue;
      }
      const handle = this.d.spawn(r.id);
      slot.handle = handle;
      slot.startedAt = now;
      handle.onExit((code) => {
        if (slot!.handle === handle) slot!.exit = { code, at: this.d.now() };
      });
      active++;
      await pool.query(
        // a sessão começa quando o monitor passa de "pending" (live nova) a "running"; queda e reinício do filho mantêm a sessão
        `UPDATE monitors SET status = 'running', error_message = NULL, last_heartbeat_at = to_timestamp($2::double precision/1000),
           session_started_at = CASE WHEN status = 'running' AND session_started_at IS NOT NULL THEN session_started_at ELSE to_timestamp($2::double precision/1000) END
         WHERE id = $1`,
        [r.id, now],
      );
    }

    // 6. blocos de 10 min: minutos e custo (idempotente por monitor e bloco)
    const BUCKET_MS = this.d.bucketMs ?? DEFAULT_BUCKET_MS;
    const cur = Math.floor(now / BUCKET_MS);
    if (this.prevTick !== null) {
      for (let b = Math.floor(this.prevTick / BUCKET_MS); b < cur; b++) {
        for (const id of this.runningPrev) {
          const slot = this.slots.get(id);
          const row = byId.get(id);
          if (slot?.handle && row) await this.chargeBucket(id, row.user_id, b, BUCKET_MS);
        }
      }
    }
    this.prevTick = now;
    this.runningPrev = new Set([...this.slots].filter(([, s]) => s.handle).map(([id]) => id));
  }

  // shortcut: só conta o bloco inteiro de 10 min que o monitor atravessa; quem para antes da virada não gasta horas
  private async chargeBucket(monitorId: string, userId: string, bucket: number, bucketMs: number) {
    const client = await this.d.pool.connect();
    try {
      await client.query("BEGIN");
      const price = priceOf("vps", "monitor_hour");
      const r = await recordCost(client, {
        provider: "vps", service: "monitor_hour", unit: price.unit, units: bucketMs / 3_600_000, unitCostUsd: price.unitCostUsd,
        userId, monitorId, idempotencyKey: `monitor:${monitorId}:${bucket}`, occurredAt: new Date(bucket * bucketMs),
      });
      if (!r.duplicate) await client.query("UPDATE monitors SET minutes_monitored = minutes_monitored + $2 WHERE id = $1", [monitorId, bucketMs / 60_000]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}