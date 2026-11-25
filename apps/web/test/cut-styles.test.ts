import { describe, expect, it } from "vitest";
import { STYLE_OPTIONS, styleProfile } from "../lib/cut-styles";

describe("estilos de corte", () => {
  it("são três: curto, padrão e longo; o padrão é o perfil que já existia (15–60 s, margens 12/8 s, intervalo 60 s)", () => {
    expect(STYLE_OPTIONS.map((s) => s.v)).toEqual(["curto", "padrao", "longo"]);
    const r = styleProfile("padrao", "9:16");
    expect(r).toEqual({ ok: true, value: { minDurationMs: 15000, maxDurationMs: 60000, padBeforeMs: 12000, padAfterMs: 8000, minGapMs: 60000, aspect: "9:16" } });
  });

  it("curto e longo mudam a duração e o ritmo; a proporção vem junto", () => {
    expect(styleProfile("curto", "9:16")).toMatchObject({ ok: true, value: { minDurationMs: 10000, maxDurationMs: 30000 } });
    expect(styleProfile("longo", "16:9")).toMatchObject({ ok: true, value: { minDurationMs: 30000, maxDurationMs: 90000, aspect: "16:9" } });
  });

  it("o ajuste fino (em segundos) troca só as margens e o intervalo", () => {
    const r = styleProfile("curto", "9:16", { padBeforeS: 5, padAfterS: 3, minGapS: 120 });
    expect(r).toEqual({ ok: true, value: { minDurationMs: 10000, maxDurationMs: 30000, padBeforeMs: 5000, padAfterMs: 3000, minGapMs: 120000, aspect: "9:16" } });
    // campos que não vieram ficam com os do estilo
    expect(styleProfile("padrao", "9:16", { padBeforeS: 0 })).toMatchObject({ ok: true, value: { padBeforeMs: 0, padAfterMs: 8000, minGapMs: 60000 } });
  });

  it("recusa estilo ou proporção desconhecidos e ajustes fora dos limites do banco", () => {
    expect(styleProfile("enorme", "9:16")).toMatchObject({ ok: false });
    expect(styleProfile("padrao", "21:9")).toMatchObject({ ok: false });
    for (const adv of [{ padBeforeS: -1 }, { padBeforeS: 21 }, { padAfterS: 21 }, { minGapS: 9 }, { minGapS: 301 }, { padBeforeS: "5" }, { padBeforeS: 1.5 }, "x"]) {
      expect(styleProfile("padrao", "9:16", adv as never), JSON.stringify(adv)).toMatchObject({ ok: false });
    }
  });
});
