import { describe, expect, it } from "vitest";
import { parseBrl, toMinor } from "../lib/brl";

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
