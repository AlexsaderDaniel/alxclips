import { describe, expect, it } from "vitest";
import { CUT_SPEC, cutProfile } from "../lib/cut-styles";

describe("perfil dos cortes", () => {
  it("é um só: de 15 s a 2 minutos, margens 12/8 s, intervalo 60 s, começando em vertical", () => {
    const esperado = { minDurationMs: 15000, maxDurationMs: 120000, padBeforeMs: 12000, padAfterMs: 8000, minGapMs: 60000, aspect: "9:16" };
    expect(CUT_SPEC).toEqual(esperado);
    expect(cutProfile()).toEqual({ ok: true, value: esperado });
    expect(cutProfile(null)).toEqual({ ok: true, value: esperado });
  });

  it("o ajuste fino (em segundos) troca só as margens e o intervalo", () => {
    expect(cutProfile({ padBeforeS: 5, padAfterS: 3, minGapS: 120 })).toMatchObject({ ok: true, value: { maxDurationMs: 120000, padBeforeMs: 5000, padAfterMs: 3000, minGapMs: 120000 } });
    // campos que não vieram ficam com os padrão
    expect(cutProfile({ padBeforeS: 0 })).toMatchObject({ ok: true, value: { padBeforeMs: 0, padAfterMs: 8000, minGapMs: 60000 } });
  });

  it("recusa ajustes fora dos limites do banco", () => {
    for (const adv of [{ padBeforeS: -1 }, { padBeforeS: 21 }, { padAfterS: 21 }, { minGapS: 9 }, { minGapS: 301 }, { padBeforeS: "5" }, { padBeforeS: 1.5 }, "x", []]) {
      expect(cutProfile(adv), JSON.stringify(adv)).toMatchObject({ ok: false });
    }
  });
});
