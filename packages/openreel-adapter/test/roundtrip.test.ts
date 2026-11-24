import { describe, expect, it } from "vitest";
import { validateProject, type Project } from "@alx/project";
import example from "../../project/test/fixtures/exemplo-corte.v1.json";
import { fromOpenReel, toOpenReel } from "../src/index";

const base = () => structuredClone(example) as unknown as Project;
const by = { kind: "ai" as const, actor: "live-monitor@1" };

/** Projeto mais rico: dois clipes de mídia, texto e legenda com palavras. */
function rich(): Project {
  const p = base();
  p.tracks[0]!.clips.push({
    type: "media", id: "c_second", assetId: "a_live1", startMs: 37_800, inMs: 1000, outMs: 5000, speed: 2, volume: 0.5,
    fadeInMs: 200, transform: { fit: "cover", crop: { x: 0.1, y: 0, w: 0.3164, h: 1 } }, createdBy: by,
  });
  p.tracks.push({
    id: "t_text", kind: "text", name: "Texto", muted: false, locked: false,
    clips: [{ type: "text", id: "c_txt", startMs: 500, durationMs: 1500, text: "GG!", style: { fontSize: 0.06, color: "#FFFFFF", x: 0.5, y: 0.2, align: "center" }, createdBy: by }],
  });
  const cap = p.tracks[1]!.clips[0] as any;
  cap.cues = [
    { startMs: 0, endMs: 1200, text: "kkkkk", words: [{ text: "kkkkk", startMs: 0, endMs: 1200 }] },
    { startMs: 1200, endMs: 2400, text: "olha isso" },
  ];
  return p;
}

describe("ida e volta", () => {
  it("o exemplo volta idêntico", () => {
    const p = base();
    const r = fromOpenReel(toOpenReel(p), p);
    expect(r.project).toEqual(p);
    expect(r.warnings).toEqual([]);
  });

  it("um projeto com dois clipes, texto e legenda com palavras volta idêntico e válido", () => {
    const p = rich();
    expect(validateProject(p).ok).toBe(true);
    const r = fromOpenReel(toOpenReel(p), p);
    expect(r.project).toEqual(p);
    expect(validateProject(r.project).ok).toBe(true);
  });

  it("passa por JSON (como no postMessage) sem perder nada", () => {
    const p = rich();
    const o = JSON.parse(JSON.stringify(toOpenReel(p)));
    expect(fromOpenReel(o, p).project).toEqual(p);
  });
});

describe("tempo", () => {
  it("ms ↔ segundos arredonda ao milissegundo mais próximo", () => {
    const p = base();
    const o = toOpenReel(p);
    const clip = o.timeline.tracks[0]!.clips[0]!;
    expect(clip.inPoint).toBeCloseTo(3.2, 6);
    clip.inPoint = 1.2344; // 1234,4 ms
    clip.outPoint = 5.0006; // 5000,6 ms
    clip.startTime = 0.0005; // 0,5 ms
    const c = fromOpenReel(o, p).project.tracks[0]!.clips[0] as any;
    expect(c.inMs).toBe(1234);
    expect(c.outMs).toBe(5001);
    expect(c.startMs).toBe(1);
  });
});

describe("edições no editor", () => {
  it("aparar um clipe muda inMs/outMs e mantém a autoria da IA", () => {
    const p = base();
    const o = toOpenReel(p);
    o.timeline.tracks[0]!.clips[0]!.inPoint = 5;
    const c = fromOpenReel(o, p).project.tracks[0]!.clips[0] as any;
    expect(c.inMs).toBe(5000);
    expect(c.createdBy).toEqual(p.tracks[0]!.clips[0]!.createdBy);
  });

  it("mover o recorte muda transform.crop", () => {
    const p = base();
    const o = toOpenReel(p);
    o.timeline.tracks[0]!.clips[0]!.transform.crop = { x: 0.5, y: 0, width: 0.3164, height: 1 };
    const c = fromOpenReel(o, p).project.tracks[0]!.clips[0] as any;
    expect(c.transform.crop).toEqual({ x: 0.5, y: 0, w: 0.3164, h: 1 });
  });

  it("clipe novo (id desconhecido) vira autoria do usuário", () => {
    const p = base();
    const o = toOpenReel(p);
    const src = o.timeline.tracks[0]!.clips[0]!;
    o.timeline.tracks[0]!.clips.push({ ...src, id: "novo_clipe", startTime: 40, inPoint: 0, outPoint: 3, duration: 3 });
    const clips = fromOpenReel(o, p).project.tracks[0]!.clips as any[];
    const novo = clips.find((c) => c.id === "novo_clipe");
    expect(novo.createdBy).toEqual({ kind: "user", actor: "user" });
    expect(novo).toMatchObject({ type: "media", assetId: "a_live1", startMs: 40_000, inMs: 0, outMs: 3000 });
    expect(validateProject(fromOpenReel(o, p).project).ok).toBe(true);
  });

  it("clipe apagado no editor some do projeto", () => {
    const p = rich();
    const o = toOpenReel(p);
    o.timeline.tracks[0]!.clips = o.timeline.tracks[0]!.clips.filter((c) => c.id !== "c_second");
    expect(fromOpenReel(o, p).project.tracks[0]!.clips.map((c) => c.id)).toEqual(["c_main"]);
  });

  it("editar o texto da legenda atualiza a cue", () => {
    const p = rich();
    const o = toOpenReel(p);
    o.timeline.subtitles[1]!.text = "olha ISSO";
    const cap = fromOpenReel(o, p).project.tracks[1]!.clips[0] as any;
    expect(cap.cues[1].text).toBe("olha ISSO");
    expect(cap.cues[0].words).toEqual(p.tracks[1]!.clips[0] && (p.tracks[1]!.clips[0] as any).cues[0].words);
  });

  it("editar o texto sobreposto atualiza o clipe de texto e preserva o estilo", () => {
    const p = rich();
    const o = toOpenReel(p);
    o.textClips![0]!.text = "GGWP";
    const t = fromOpenReel(o, p).project.tracks[2]!.clips[0] as any;
    expect(t.text).toBe("GGWP");
    expect(t.style).toEqual({ fontSize: 0.06, color: "#FFFFFF", x: 0.5, y: 0.2, align: "center" });
  });

  it("recursos sem equivalente (efeito, keyframe, forma) são descartados com aviso", () => {
    const p = base();
    const o = toOpenReel(p);
    o.timeline.tracks[0]!.clips[0]!.effects = [{ id: "e1", type: "blur", params: {}, enabled: true }];
    o.timeline.tracks[0]!.clips[0]!.keyframes = [{ id: "k1" }] as any;
    (o as any).shapeClips = [{ id: "s1" }];
    const r = fromOpenReel(o, p);
    expect(r.warnings.length).toBe(3);
    expect(JSON.stringify(r.project)).not.toContain("blur");
    expect(validateProject(r.project).ok).toBe(true);
  });
});
