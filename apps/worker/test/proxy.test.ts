import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { makeProxy } from "../src/cutter/proxy";

const dir = mkdtempSync(join(tmpdir(), "alx-proxy-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const gen = (name: string, size: string) => {
  const f = join(dir, name);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=size=${size}:rate=60`, "-t", "1", "-pix_fmt", "yuv420p", f]);
  return f;
};
const dims = (f: string) =>
  execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "csv=p=0", f]).toString().trim().split(",");

describe("makeProxy (cópia da prévia: leve no tempo, sem perder nitidez)", () => {
  it("1080p60 vira 1080p30: a resolução fica (a prévia não pode ficar borrada), só os quadros caem", async () => {
    const out = join(dir, "p1.mp4");
    await makeProxy(gen("a.mp4", "1920x1080"), out);
    expect(dims(out)).toEqual(["1920", "1080", "30/1"]);
  });

  it("acima de 1080p reduz o lado menor para 1080, e vertical também", async () => {
    const wide = join(dir, "p2.mp4");
    await makeProxy(gen("b.mp4", "2560x1440"), wide);
    expect(dims(wide).slice(0, 2)).toEqual(["1920", "1080"]);
    const tall = join(dir, "p3.mp4");
    await makeProxy(gen("c.mp4", "1440x2560"), tall);
    expect(dims(tall).slice(0, 2)).toEqual(["1080", "1920"]);
  });
});
