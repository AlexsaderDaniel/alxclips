import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { grant } from "@alx/credits";
import { MemoryS3 } from "@alx/storage";
import example from "../../project/test/fixtures/exemplo-corte.v1.json";
import { createExport, createRenderQueue, startRenderWorker } from "../src/index";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6380";
let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

describe("fila de render (BullMQ + Redis)", () => {
  it("um pedido percorre a fila e o worker deixa o export pronto", async () => {
    const name = `render-teste-${randomUUID().slice(0, 8)}`;
    const queue = createRenderQueue(REDIS_URL, name);
    const s3 = new MemoryS3();
    const userId = await seedUser(pool);
    await grant(pool, userId, 50, "admin_grant", `g:${userId}`);
    const projectId = randomUUID();
    const assetId = randomUUID();
    const key = `cuts/${userId}/${assetId}.mp4`;
    await s3.put(key, "x");
    await pool.query("INSERT INTO assets (id, user_id, kind, origin, storage_key) VALUES ($1,$2,'video','live_buffer',$3)", [assetId, userId, key]);
    const doc = structuredClone(example) as any;
    doc.id = projectId;
    doc.assets[0] = { ...doc.assets[0], id: assetId, storageKey: key };
    doc.tracks[0].clips[0].assetId = assetId;
    await pool.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'t','1.0.0',1,$3)", [projectId, userId, JSON.stringify(doc)]);

    const worker = startRenderWorker(
      { pool, s3, now: Date.now, render: async (_d, _r, out) => (await writeFile(out, "mp4"), { durationMs: 1 }) },
      REDIS_URL,
      { name },
    );
    try {
      const r = await createExport({ pool, s3, enqueue: queue.enqueue }, userId, projectId, "9:16");
      if (!r.ok) throw new Error(r.error);
      let state = "";
      for (let i = 0; i < 50 && state !== "done"; i++) {
        await new Promise((res) => setTimeout(res, 200));
        state = (await pool.query("SELECT state FROM exports WHERE id = $1", [r.exportId])).rows[0].state;
      }
      expect(state).toBe("done");
    } finally {
      await worker.close();
      await queue.close();
    }
  }, 30_000);
});
