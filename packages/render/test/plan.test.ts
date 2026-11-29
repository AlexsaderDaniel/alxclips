import { describe, expect, it } from "vitest";
import { applyFraming, type Project } from "@alx/project";
import example from "../../project/test/fixtures/exemplo-corte.v1.json";
import { buildFfmpegPlan, ProjectEmptyError } from "../src/plan";

const resolve = (id: string) => `/media/${id}.mp4`;
const doc = () => structuredClone(example) as unknown as Project;
const opts = { fontPath: "/fonts/bold.ttf", workDir: "/work" };

describe("buildFfmpegPlan", () => {
  it("o exemplo gera sempre os mesmos argumentos (snapshot)", async () => {
    const a = buildFfmpegPlan(doc(), resolve, opts);
    const b = buildFfmpegPlan(doc(), resolve, opts);
    expect(a).toEqual(b);
    await expect(JSON.stringify({ args: a.args, durationMs: a.durationMs, textFiles: a.textFiles }, null, 2)).toMatchFileSnapshot("__snapshots__/exemplo.json");
  });

  it("a qualidade escolhe o preset e o crf do x264; a equilibrada é a de sempre", () => {
    const enc = (quality?: "rapida" | "equilibrada" | "alta") => {
      const a = buildFfmpegPlan(doc(), resolve, { ...opts, quality }).args;
      return { preset: a[a.indexOf("-preset") + 1], crf: a[a.indexOf("-crf") + 1] };
    };
    expect(enc()).toEqual({ preset: "veryfast", crf: "20" });
    expect(enc("equilibrada")).toEqual({ preset: "veryfast", crf: "20" });
    expect(enc("rapida")).toEqual({ preset: "veryfast", crf: "26" });
    expect(enc("alta")).toEqual({ preset: "medium", crf: "17" });
  });

  it("o tamanho e os quadros por segundo do render vêm do formato do projeto (1:1 a 60 fps)", () => {
    const p = doc();
    p.format = { aspect: "1:1", width: 1080, height: 1080, fps: 60 } as Project["format"];
    const a = buildFfmpegPlan(p, resolve, opts).args;
    expect(a[a.indexOf("-filter_complex") + 1]).toContain("color=c=black:s=1080x1080:r=60");
    expect(a[a.indexOf("-r") + 1]).toBe("60");
  });

  it("camadas com lugar na tela: cada uma no seu tamanho e posição, e o som uma vez só", () => {
    const p = applyFraming(doc(), "9:16", { camera: { x: 0, y: 0, w: 0.25, h: 0.25 }, action: null });
    const graph = (() => { const a = buildFfmpegPlan(p, resolve, opts).args; return a[a.indexOf("-filter_complex") + 1]!; })();
    expect(graph).toContain("scale=1080:608,");
    expect(graph).toContain("scale=1080:1312,");
    expect(graph).toContain("overlay=x=0:y=608:");
    expect(graph).toContain("overlay=x=0:y=0:");
    expect(graph.match(/\]atrim=start=/g)).toHaveLength(1);
  });

  it("em 720p as duas partes se encaixam: sem linha preta entre elas nem no pé", () => {
    const p = applyFraming(doc(), "9:16", { camera: { x: 0, y: 0, w: 0.25, h: 0.25 }, action: null });
    p.format = { ...p.format, width: 720, height: 1280 };
    const a = buildFfmpegPlan(p, resolve, opts).args;
    const graph = a[a.indexOf("-filter_complex") + 1]!;
    expect(graph).toContain("scale=720:406,"); // câmera: de 0 a 406
    expect(graph).toContain("scale=720:874,"); // ação: de 406 a 1280
    expect(graph).toContain("overlay=x=0:y=406:");
  });

  it("a duração é o fim do último clipe", () => {
    expect(buildFfmpegPlan(doc(), resolve, opts).durationMs).toBe(41000 - 3200);
  });

  it("velocidade 2 reduz a duração à metade", () => {
    const p = doc();
    (p.tracks[0]!.clips[0] as any).speed = 2;
    expect(buildFfmpegPlan(p, resolve, opts).durationMs).toBe(Math.round((41000 - 3200) / 2));
  });

  it("projeto sem clipes => ProjectEmptyError", () => {
    const p = doc();
    for (const t of p.tracks) t.clips = [];
    expect(() => buildFfmpegPlan(p, resolve, opts)).toThrow(ProjectEmptyError);
  });

  it("o texto vai para arquivos, nunca dentro do comando (aspas, dois-pontos, %, barra e emoji não quebram)", () => {
    const p = doc();
    (p.tracks[1]!.clips[0] as any).cues[0].text = "a:b 'c' 100% \\ \n 😀";
    const plan = buildFfmpegPlan(p, resolve, opts);
    const filter = plan.args[plan.args.indexOf("-filter_complex") + 1]!;
    expect(filter).not.toContain("100%");
    expect(filter).not.toContain("😀");
    expect(Object.values(plan.textFiles).join("\n")).toContain("a:b 'c' 100% \\");
    expect(filter).toContain("expansion=none");
  });

  it("legendas e textos entram só no intervalo de tempo certo", () => {
    const p = doc();
    const filter = buildFfmpegPlan(p, resolve, opts).args.join(" ");
    expect(filter).toContain("between(t,0,2.4)");
  });
});

describe("mídia importada pelo usuário", () => {
  const withImage = () => {
    const p = doc();
    p.assets.push({ id: "img1", kind: "image", origin: "upload", storageKey: "uploads/u/logo.png", createdBy: { kind: "user", actor: "user" } } as any);
    p.tracks.push({ id: "t_img", kind: "video", name: "Logo", muted: false, locked: false, clips: [{ type: "media", id: "ci", assetId: "img1", startMs: 1000, inMs: 0, outMs: 3000, createdBy: { kind: "user", actor: "user" } }] } as any);
    return p;
  };

  it("imagem repete o quadro (-loop 1 antes do -i dela) e o vídeo do corte não", () => {
    const plan = buildFfmpegPlan(withImage(), resolve, opts);
    const i = plan.args.indexOf("/media/img1.mp4");
    expect(plan.args.slice(i - 5, i + 1)).toEqual(["-loop", "1", "-framerate", String((withImage() as any).format.fps), "-i", "/media/img1.mp4"]);
    const first = plan.args.indexOf("-i");
    expect(plan.args[first - 1]).not.toBe("1"); // a primeira entrada (o corte) não repete
    expect(plan.args.filter((a) => a === "-loop")).toHaveLength(1);
  });

  it("imagem não tem áudio: o filtro nunca pede [n:a] dela, mesmo sem hasAudio no asset", () => {
    const plan = buildFfmpegPlan(withImage(), resolve, opts);
    const filter = plan.args[plan.args.indexOf("-filter_complex") + 1]!;
    const idx = plan.inputs.indexOf("img1");
    expect(idx).toBeGreaterThan(-1);
    expect(filter).toContain(`[${idx}:v]`);
    expect(filter).not.toContain(`[${idx}:a]`);
  });

  it("áudio importado numa trilha de áudio entra na mistura (amix) sem pedir vídeo dele", () => {
    const p = doc();
    p.assets.push({ id: "mus", kind: "audio", origin: "upload", storageKey: "uploads/u/musica.mp3", createdBy: { kind: "user", actor: "user" } } as any);
    p.tracks.push({ id: "t_mus", kind: "audio", name: "Música", muted: false, locked: false, clips: [{ type: "media", id: "cm", assetId: "mus", startMs: 0, inMs: 0, outMs: 20000, volume: 0.4, createdBy: { kind: "user", actor: "user" } }] } as any);
    const plan = buildFfmpegPlan(p, resolve, opts);
    const filter = plan.args[plan.args.indexOf("-filter_complex") + 1]!;
    const idx = plan.inputs.indexOf("mus");
    expect(filter).toContain(`[${idx}:a]`);
    expect(filter).not.toContain(`[${idx}:v]`);
    expect(filter).toContain("volume=0.4");
    expect(plan.args.filter((a) => a === "-loop")).toHaveLength(0);
  });
});
