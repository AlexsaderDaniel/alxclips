import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadPlugins, type PluginBundle } from "../lib/editor-plugins";

const dir = new URL("../public/alx-plugins/", import.meta.url);
const read = async (p: string) => readFileSync(new URL(p, dir), "utf8");

describe("efeitos do ALXclips (plugins do editor)", () => {
  let bundles: PluginBundle[] = [];
  it("carrega todos os efeitos da lista, cada um com manifesto e shader", async () => {
    bundles = await loadPlugins(read);
    expect(bundles.map((b) => b.id)).toEqual([
      "alx-falha-digital", "alx-ruido-vhs", "alx-tremor-impacto", "alx-flash-dourado",
      "alx-corte-neon", "alx-pixels-piscando", "alx-distorcao-fluida", "alx-batida-pulsante", "alx-raios-de-luz", "alx-moldura-crt",
      "alx-sinal-ruidoso", "alx-roda-de-aura", "alx-brilho-espiral", "alx-tela-com-glitch", "alx-caleidoscopio", "alx-relampago", "alx-circulos-de-luz", "alx-redemoinho", "alx-revolta-grunge",
    ]);
    for (const b of bundles) {
      expect(Object.keys(b.files).sort(), b.id).toEqual(["plugin.json", "shader.wgsl"]);
      expect(b.version, b.id).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it("manifestos seguem as regras do SDK do editor", async () => {
    for (const b of bundles) {
      const m = JSON.parse(b.files["plugin.json"]!);
      expect(m.apiVersion, b.id).toBe(1);
      expect(m.id, b.id).toMatch(/^[a-z0-9][a-z0-9_-]{0,47}$/);
      expect(["Stylize", "Creative", "Blur", "Color", "Keying", "Distort", "Generate"], b.id).toContain(m.category);
      expect(m.name.length, b.id).toBeLessThanOrEqual(64);
      expect(m.parameters.length, b.id).toBeLessThanOrEqual(32);
      const keys = new Set<string>();
      for (const p of m.parameters) {
        expect(p.key, b.id).toMatch(/^[A-Za-z][A-Za-z0-9]{0,31}$/);
        expect(p.key, b.id).not.toMatch(/^or[A-Z]/);
        expect(keys.has(p.key), `${b.id}.${p.key} repetido`).toBe(false);
        keys.add(p.key);
        if (p.type === "float") {
          expect(p.min, `${b.id}.${p.key}`).toBeLessThan(p.max);
          expect(p.default, `${b.id}.${p.key}`).toBeGreaterThanOrEqual(p.min);
          expect(p.default, `${b.id}.${p.key}`).toBeLessThanOrEqual(p.max);
        }
        expect(p.label, `${b.id}.${p.key}`).toBeTruthy();
      }
    }
  });

  it("shaders: uma função effect, só parâmetros que existem e nada que o editor proíbe", async () => {
    for (const b of bundles) {
      const m = JSON.parse(b.files["plugin.json"]!);
      const src = b.files["shader.wgsl"]!;
      const keys = new Set<string>(m.parameters.map((p: { key: string }) => p.key));
      expect(src, b.id).toContain("fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32>");
      expect(src.length, b.id).toBeLessThan(128 * 1024);
      expect(src, b.id).not.toMatch(/@group|@binding|@vertex|@fragment|@compute|^\s*enable\b|\borVs\b|\borFs\b|\bOrParams\b|\bOrHost\b|\bOrVsOut\b/m);
      for (const [, k] of src.matchAll(/\bparams\.(\w+)/g)) expect(keys.has(k!), `${b.id}: params.${k} não está no manifesto`).toBe(true);
      for (const k of keys) expect(src, `${b.id}: ${k} nunca é usado`).toContain(`params.${k}`);
    }
  });
});
