import pg from "pg";
import { listenHost, startRealtime } from "./server";

const secret = process.env.SESSION_SECRET;
if (!secret) throw new Error("SESSION_SECRET não definida (veja .env.example)");

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx", max: 5 });
const rt = await startRealtime({
  pool,
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6380",
  sessionSecret: secret,
  port: Number(process.env.REALTIME_PORT ?? 3001),
  host: listenHost(process.env),
});
console.log(`[realtime] ouvindo em ws://localhost:${rt.port}/ws`);

const stop = () => void rt.close().then(() => pool.end()).finally(() => process.exit(0));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);