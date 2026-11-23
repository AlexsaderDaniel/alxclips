import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken } from "../src/secrets";

const K = "ab".repeat(32); // 32 bytes em hex
const OTHER = "cd".repeat(32);

describe("secrets", () => {
  it("decifra o que cifrou", () => {
    expect(decryptToken(encryptToken("abc", K), K)).toBe("abc");
    expect(decryptToken(encryptToken("ação 😀", K), K)).toBe("ação 😀");
  });

  it("dois blobs do mesmo texto são diferentes (iv aleatório) e não contêm o texto", () => {
    const a = encryptToken("abc-segredo", K);
    const b = encryptToken("abc-segredo", K);
    expect(a.equals(b)).toBe(false);
    expect(a.toString("utf8")).not.toContain("abc-segredo");
  });

  it("blob adulterado lança", () => {
    const blob = encryptToken("abc", K);
    blob[blob.length - 1] = (blob[blob.length - 1] as number) ^ 0xff;
    expect(() => decryptToken(blob, K)).toThrow();
  });

  it("chave de outro valor não decifra", () => {
    expect(() => decryptToken(encryptToken("abc", K), OTHER)).toThrow();
  });

  it("chave com tamanho errado lança nas duas direções", () => {
    expect(() => encryptToken("abc", "abcd")).toThrow(/32 bytes/);
    expect(() => decryptToken(Buffer.alloc(40), "abcd")).toThrow(/32 bytes/);
  });
});
