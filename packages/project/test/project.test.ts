import { describe, expect, it } from "vitest";
import example from "./fixtures/exemplo-corte.v1.json";
import { readProject, UnsupportedProjectVersionError, validateProject } from "../src/index";

const clone = () => structuredClone(example) as any;

describe("validateProject", () => {
  it("aceita o exemplo", () => {
    const r = validateProject(clone());
    expect(r.ok).toBe(true);
  });

  it("aceita as proporções 1:1 e 4:5 (feed) além de 9:16 e 16:9, e recusa outras", () => {
    for (const [aspect, width, height] of [["1:1", 1080, 1080], ["4:5", 1080, 1350]] as const) {
      const d = clone();
      d.format = { aspect, width, height, fps: 30 };
      expect(validateProject(d).ok, aspect).toBe(true);
    }
    const d = clone();
    d.format.aspect = "4:3";
    expect(validateProject(d).ok).toBe(false);
  });

  it("recusa clipe com outMs <= inMs (clip_range)", () => {
    const d = clone();
    d.tracks[0].clips[0].outMs = d.tracks[0].clips[0].inMs;
    const r = validateProject(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.code)).toContain("clip_range");
  });

  it("recusa dois clipes sobrepostos na mesma trilha (clip_overlap)", () => {
    const d = clone();
    d.tracks[0].clips.push({ ...d.tracks[0].clips[0], id: "c_dup", startMs: 1000 });
    const r = validateProject(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.code)).toContain("clip_overlap");
  });

  it("aceita clipes encostados (fim == início)", () => {
    const d = clone();
    d.tracks[0].clips.push({ ...d.tracks[0].clips[0], id: "c_next", startMs: 41000 - 3200 });
    expect(validateProject(d).ok).toBe(true);
  });

  it("recusa assetId inexistente (asset_missing)", () => {
    const d = clone();
    d.tracks[0].clips[0].assetId = "a_nao_existe";
    const r = validateProject(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.code)).toContain("asset_missing");
  });

  it("recusa documento fora do schema (schema)", () => {
    const d = clone();
    d.format.fps = 17;
    const r = validateProject(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.code).toBe("schema");
  });

  it("documento enorme de itens inválidos devolve poucos erros, não um por propriedade de cada item", () => {
    const d = clone();
    d.tracks[0].clips = Array.from({ length: 5000 }, () => ({}));
    const r = validateProject(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeLessThanOrEqual(10);
  });

  it("erros do documento (fora do schema) também vêm limitados", () => {
    const d = clone();
    d.tracks[0].clips = Array.from({ length: 500 }, (_, i) => ({ ...d.tracks[0].clips[0], id: `c${i}`, assetId: "a_nao_existe", startMs: i * 10000 }));
    const r = validateProject(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBe(50);
  });

  it("recusa listas acima do teto (maxItems) antes de olhar item por item", () => {
    const d = clone();
    d.tracks[0].clips = Array.from({ length: 10001 }, () => ({}));
    const r = validateProject(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.path)).toEqual(["/tracks/0/clips"]);
  });
});

describe("readProject", () => {
  it("lê o exemplo", () => {
    expect(readProject(clone()).id).toBe(example.id);
  });

  it("recusa schemaVersion de outra versão maior", () => {
    const d = clone();
    d.schemaVersion = "2.0.0";
    expect(() => readProject(d)).toThrow(UnsupportedProjectVersionError);
  });

  it("recusa minReaderVersion acima do leitor", () => {
    const d = clone();
    d.minReaderVersion = "1.1.0";
    expect(() => readProject(d)).toThrow(UnsupportedProjectVersionError);
  });

  it("preserva campos desconhecidos dentro de ext", () => {
    const d = clone();
    d.ext = { futuro: { a: 1 } };
    const p = readProject(JSON.parse(JSON.stringify(readProject(d))));
    expect((p.ext as any).futuro.a).toBe(1);
  });
});
