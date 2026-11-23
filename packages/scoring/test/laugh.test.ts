import { describe, expect, it } from "vitest";
import { isLaugh } from "../src/laugh";

describe("isLaugh", () => {
  it.each(["kkk", "kkkkkkk", "rsrsrs", "hahaha", "ahahah", "KEKW", "LUL", "omegalul", "😂😂", "🤣", "olha isso kkkkk"])(
    "reconhece risada em %j",
    (text) => {
      expect(isLaugh(text)).toBe(true);
    },
  );

  it.each(["kk", "k", "Okay", "rs", "", "parabéns", "lollipop", "chapa"])("não confunde %j com risada", (text) => {
    expect(isLaugh(text)).toBe(false);
  });

  it("não lança com texto gigante nem com caracteres combinados", () => {
    expect(() => isLaugh("a".repeat(10_000))).not.toThrow();
    expect(isLaugh("a".repeat(10_000))).toBe(false);
    expect(() => isLaugh("éé")).not.toThrow();
    expect(isLaugh("k".repeat(10_000))).toBe(true);
  });

  it("é estável em chamadas seguidas (sem estado de regex)", () => {
    expect([isLaugh("kkk"), isLaugh("kkk"), isLaugh("kkk")]).toEqual([true, true, true]);
  });
});
