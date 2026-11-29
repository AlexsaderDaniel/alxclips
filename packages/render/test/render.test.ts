import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyFraming, type Project } from "@alx/project";
import example from "../../project/test/fixtures/exemplo-corte.v1.json";
import { AssetFileMissingError, renderProject } from "../src/render";

let dir: string;
let withAudio: string;
let videoOnly: string;
const ff = (args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const probe = (file: string) => {
  const j = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", file]).toString(),
  ) as { streams: { codec_type: string; width?: number; height?: number }[]; format: { duration: string } };
  const v = j.streams.find((s) => s.codec_type === "video");
  return { width: v?.width, height: v?.height, seconds: Number(j.format.duration), hasAudio: j.streams.some((s) => s.codec_type === "audio") };
};

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "alx-render-"));
  withAudio = join(dir, "com-audio.mp4");
  videoOnly = join(dir, "so-video.mp4");
  ff(["-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "10", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", withAudio]);
  ff(["-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30", "-t", "10", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", videoOnly]);
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function project(over: (p: any) => void = () => undefined): Project {
  const p = structuredClone(example) as any;
  p.assets[0].hasAudio = true;
  p.assets[0].durationMs = 10_000;
  p.tracks[0].clips[0].inMs = 1000;
  p.tracks[0].clips[0].outMs = 7000; // 6 s
  p.tracks[1].clips[0].durationMs = 2400;
  over(p);
  return p as Project;
}
const out = (n: string) => join(dir, n);

describe("renderProject", () => {
  it("1080x1920 e duração igual ao fim do último clipe (±40 ms), com áudio", async () => {
    const r = await renderProject(project(), () => withAudio, out("a.mp4"));
    expect(r.durationMs).toBe(6000);
    const p = probe(out("a.mp4"));
    expect([p.width, p.height]).toEqual([1080, 1920]);
    expect(Math.abs(p.seconds - 6)).toBeLessThanOrEqual(0.04);
    expect(p.hasAudio).toBe(true);
  }, 90_000);

  it("o formato do projeto manda: 1:1 a 60 fps sai em 1080x1080 e 60 quadros por segundo, na qualidade alta", async () => {
    const p = project((q) => (q.format = { aspect: "1:1", width: 1080, height: 1080, fps: 60 }));
    await renderProject(p, () => withAudio, out("f.mp4"), { quality: "alta" });
    const info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "json", out("f.mp4")]).toString()) as { streams: { width: number; height: number; r_frame_rate: string }[] };
    expect(info.streams[0]).toMatchObject({ width: 1080, height: 1080, r_frame_rate: "60/1" });
  }, 120_000);

  it("vertical com câmera: o recorte da câmera sai em cima e o da ação embaixo", async () => {
    // live de teste: metade esquerda vermelha (a "câmera"), metade direita azul (a "ação")
    const live = out("duas-cores.mp4");
    ff(["-f", "lavfi", "-i", "color=red:s=640x720:r=30", "-f", "lavfi", "-i", "color=blue:s=640x720:r=30", "-f", "lavfi", "-i", "sine=frequency=440", "-filter_complex", "[0:v][1:v]hstack[v]", "-map", "[v]", "-map", "2:a", "-t", "3", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", live]);
    const base = project((q) => {
      Object.assign(q.assets[0], { width: 1280, height: 720, durationMs: 3000 });
      q.tracks = [q.tracks[0]];
      Object.assign(q.tracks[0].clips[0], { startMs: 0, inMs: 0, outMs: 2000, speed: 1 });
    });
    const p = applyFraming(base, "9:16", { camera: { x: 0, y: 0, w: 0.4, h: 0.4 }, action: { x: 0.55, y: 0, w: 0.4, h: 1 } });
    await renderProject(p, () => live, out("cam.mp4"));
    const pixel = (y: number) => [...execFileSync("ffmpeg", ["-v", "error", "-ss", "1", "-i", out("cam.mp4"), "-frames:v", "1", "-vf", `crop=2:2:540:${y},format=rgb24`, "-f", "rawvideo", "-"])].slice(0, 3);
    const [topo, baixo] = [pixel(200), pixel(1500)];
    expect(topo[0]!).toBeGreaterThan(200);
    expect(topo[2]!).toBeLessThan(60);
    expect(baixo[2]!).toBeGreaterThan(200);
    expect(baixo[0]!).toBeLessThan(60);
  }, 120_000);

  it("velocidade 2 reduz a duração pela metade", async () => {
    await renderProject(project((p) => (p.tracks[0].clips[0].speed = 2)), () => withAudio, out("b.mp4"));
    expect(Math.abs(probe(out("b.mp4")).seconds - 3)).toBeLessThanOrEqual(0.1);
  }, 90_000);

  it("texto com aspas, dois-pontos, %, barra, quebra de linha e emoji renderiza sem erro (item 3)", async () => {
    const p = project((q) => {
      q.tracks[1].clips[0].cues[0].text = "a:b 'c' 100% \\ \n 😀";
      q.tracks.push({
        id: "t_text", kind: "text", name: "Texto", muted: false, locked: false,
        clips: [{ type: "text", id: "c_t", startMs: 0, durationMs: 2000, text: "GG: 'ez' 50%\\nok", createdBy: { kind: "user", actor: "user" } }],
      });
    });
    await expect(renderProject(p, () => withAudio, out("c.mp4"))).resolves.toBeTruthy();
    expect(probe(out("c.mp4")).width).toBe(1080);
  }, 90_000);

  it("asset sem áudio não derruba a mistura e o arquivo ainda tem trilha de áudio", async () => {
    const p = project((q) => (q.assets[0].hasAudio = false));
    await renderProject(p, () => videoOnly, out("d.mp4"));
    expect(probe(out("d.mp4")).hasAudio).toBe(true);
  }, 90_000);

  it("hasAudio errado no documento é corrigido olhando o arquivo", async () => {
    await expect(renderProject(project((q) => (q.assets[0].hasAudio = true)), () => videoOnly, out("e.mp4"))).resolves.toBeTruthy();
  }, 90_000);

  it("arquivo ausente => AssetFileMissingError", async () => {
    await expect(renderProject(project(), () => join(dir, "nao-existe.mp4"), out("f.mp4"))).rejects.toBeInstanceOf(AssetFileMissingError);
  });

  it("AbortSignal interrompe o processo", async () => {
    const ac = new AbortController();
    const p = project((q) => {
      q.tracks[0].clips[0].inMs = 0;
      q.tracks[0].clips[0].outMs = 10_000;
      q.tracks[0].clips[0].speed = 1;
    });
    const run = renderProject(p, () => withAudio, out("g.mp4"), { signal: ac.signal });
    setTimeout(() => ac.abort(), 150);
    await expect(run).rejects.toThrow(/cancel|abort/i);
  }, 60_000);

  it("reporta progresso até 100", async () => {
    const seen: number[] = [];
    await renderProject(project(), () => withAudio, out("h.mp4"), { onProgress: (x) => seen.push(x) });
    expect(seen.length).toBeGreaterThan(0);
    expect(Math.max(...seen)).toBeLessThanOrEqual(100);
    expect(existsSync(out("h.mp4"))).toBe(true);
  }, 90_000);
});
