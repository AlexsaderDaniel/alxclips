import { describe, expect, it } from "vitest";
import { niceMax, ticksFor } from "../app/admin/financeiro/chart-scale";
import { monthShort } from "../app/admin/month";

describe("escala do gráfico de meses", () => {
  it("niceMax sobe para um número redondo (1, 2 ou 5 vezes uma potência de 10)", () => {
    expect(niceMax(196.42)).toBe(200);
    expect(niceMax(200)).toBe(200);
    expect(niceMax(201)).toBe(500);
    expect(niceMax(7.68)).toBe(10);
    expect(niceMax(1234)).toBe(2000);
    expect(niceMax(0.43)).toBe(0.5);
  });

  it("sem dados (0 ou inválido) cai numa escala padrão de 100, nunca zero nem NaN", () => {
    expect(niceMax(0)).toBe(100);
    expect(niceMax(-5)).toBe(100);
    expect(niceMax(Number.NaN)).toBe(100);
  });

  it("ticksFor devolve 0, metade e o máximo", () => {
    expect(ticksFor(200)).toEqual([0, 100, 200]);
    expect(ticksFor(5)).toEqual([0, 2.5, 5]);
  });

  it("monthShort escreve o mês curto com o ano em dois dígitos", () => {
    expect(monthShort("2026-11")).toBe("nov/26");
    expect(monthShort("2027-01")).toBe("jan/27");
  });
});
