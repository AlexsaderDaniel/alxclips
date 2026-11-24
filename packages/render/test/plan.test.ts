import { describe, expect, it } from "vitest";
import type { Project } from "@alx/project";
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
