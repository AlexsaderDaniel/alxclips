import { describe, expect, it } from "vitest";
import { maskBrl, parseBrl, toMinor } from "../lib/brl";

describe("valor em reais digitado no admin", () => {
  it("aceita vírgula, ponto, milhar e o R$", () => {
    const ok: [string, number][] = [["29", 29], ["29,9", 29.9], ["29,90", 29.9], ["29.90", 29.9], ["1.234", 1234], ["1.234,56", 1234.56], [" R$ 29,90 ", 29.9], ["0", 0]];
    for (const [text, value] of ok) expect(parseBrl(text), text).toBe(value);
  });

  it("recusa o que não é um valor (nada de adivinhar)", () => {
    for (const text of ["", "abc", "-5", "1,234", "29,90,1", "1e3", "12.3456"]) expect(parseBrl(text), text).toBeNaN();
  });

  it("vira centavos inteiros; inválido não é enviado", () => {
    expect(toMinor("29,90")).toBe(2990);
    expect(toMinor("19,99")).toBe(1999);
    expect(toMinor("abc")).toBeUndefined();
  });
});

describe("campo que se formata em reais enquanto a pessoa digita", () => {
  const nbsp = (s: string) => s.replace(/\s/g, " ");
  it("os números entram pelos centavos", () => {
    const typed: [string, string][] = [["2", "R$ 0,02"], ["29", "R$ 0,29"], ["2990", "R$ 29,90"], ["R$ 29,905", "R$ 299,05"], ["123456789", "R$ 1.234.567,89"]];
    for (const [text, shown] of typed) expect(nbsp(maskBrl(text)), text).toBe(shown);
  });

  it("apagar tudo esvazia, letras não entram e há um teto", () => {
    expect([maskBrl(""), maskBrl("abc"), maskBrl("R$ 0,0")]).toEqual(["", "", ""]);
    expect(nbsp(maskBrl("123412341241"))).toBe("R$ 1.234.123,41");
  });

  it("o que o campo mostra vira os centavos certos", () => {
    for (const digits of ["1", "2990", "123456789"]) expect(toMinor(maskBrl(digits))).toBe(Number(digits));
  });
});
