import { spawn } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";

describe("encerrar o worker", () => {
  // usa o Postgres, o Redis e o S3 locais (docker compose)
  it("sai sozinho ao receber SIGTERM (senão o servidor espera 90 s e a gravação fica parada)", async () => {
    const pool = await resetTestDb();
    await migrate(pool);
    await pool.end();
    // process.emit dispara o mesmo tratador do sinal, também no Windows
    const code = 'await import("./src/main.ts"); process.emit("SIGTERM");';
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], {
      cwd: join(import.meta.dirname, ".."),
      env: {
        ...process.env,
        DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx_test",
        TWITCH_CLIENT_ID: "c", TWITCH_CLIENT_SECRET: "s", WHISPER_ENABLED: "", S3_BUCKET: "alx-test", RENDER_QUEUE: "render-test-shutdown",
      },
    });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    const exit = await new Promise<number | string>((resolve) => {
      const timer = setTimeout(() => (child.kill("SIGKILL"), resolve("não encerrou em 15 s")), 15_000);
      child.on("exit", (c) => (clearTimeout(timer), resolve(c ?? "morto")));
    });
    expect({ exit, started: output.includes("iniciados") }).toEqual({ exit: 0, started: true });
  });
});
