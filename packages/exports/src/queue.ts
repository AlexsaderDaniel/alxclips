import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { runExportJob, type WorkerDeps } from "./run";

/** Nome da fila; RENDER_QUEUE no ambiente permite isolar ambientes (ex.: teste de ponta a ponta) no mesmo Redis. */
export const RENDER_QUEUE = process.env.RENDER_QUEUE ?? "render";
const ATTEMPTS = 3;

/** Fila de render (BullMQ sobre o Redis local). O id do job é o do export: enfileirar duas vezes não duplica. */
export function createRenderQueue(redisUrl: string, name = RENDER_QUEUE) {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue(name, { connection });
  return {
    enqueue: async (exportId: string): Promise<void> => {
      await queue.add("render", { exportId }, { jobId: exportId, attempts: ATTEMPTS, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: true, removeOnFail: 100 });
    },
    close: async () => {
      await queue.close();
      connection.disconnect();
    },
  };
}

/** Consome a fila: um render por vez (o render é pesado em CPU). A devolução dos créditos na última falha é feita por runExportJob. */
export function startRenderWorker(deps: WorkerDeps, redisUrl: string, o: { name?: string; concurrency?: number; log?: (l: string) => void } = {}) {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const worker = new Worker(o.name ?? RENDER_QUEUE, async (job) => runExportJob(deps, (job.data as { exportId: string }).exportId), {
    connection,
    concurrency: o.concurrency ?? 1,
  });
  worker.on("failed", (job, err) => o.log?.(`render ${job?.id} falhou (tentativa ${job?.attemptsMade}): ${err.message}`));
  worker.on("error", (err) => o.log?.(`fila de render: ${err.message}`));
  return {
    close: async () => {
      await worker.close();
      connection.disconnect();
    },
  };
}
