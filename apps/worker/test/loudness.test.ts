import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loudnessPerSecond } from "../src/cutter/loudness";

const run = promisify(execFile);
let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "alx-loud-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loudnessPerSecond (volume segundo a segundo do corte)", () => {
  it("devolve um valor em dB por segundo e acompanha a diferença de volume", async () => {
    const f = join(dir, "dois-volumes.wav");
    await run("ffmpeg", [
      "-v", "error", "-nostdin",
      "-f", "lavfi", "-i", "sine=f=440:d=2,volume=0.5", "-f", "lavfi", "-i", "sine=f=440:d=2,volume=0.05",
      "-filter_complex", "[0][1]concat=n=2:v=0:a=1", "-y", f,
    ]);
    const v = await loudnessPerSecond(f);
    expect(v).toHaveLength(4);
    expect(v[0]!).toBeGreaterThan(v[3]! + 15); // o começo é 20 dB mais alto que o fim
    for (const x of v) expect(x).toBeLessThan(0);
  });

  it("silêncio total vira o piso (-90 dB), nunca -infinito", async () => {
    const f = join(dir, "silencio.wav");
    await run("ffmpeg", ["-v", "error", "-nostdin", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "2", "-y", f]);
    expect(await loudnessPerSecond(f)).toEqual([-90, -90]);
  });

  it("arquivo sem áudio ou inexistente: lista vazia (o gráfico some, nada quebra)", async () => {
    const f = join(dir, "so-video.mp4");
    await run("ffmpeg", ["-v", "error", "-nostdin", "-f", "lavfi", "-i", "color=c=black:s=64x64:d=1", "-an", "-y", f]);
    expect(await loudnessPerSecond(f)).toEqual([]);
    expect(await loudnessPerSecond(join(dir, "nao-existe.mp4"))).toEqual([]);
  });
});
